import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StorageGate, emptyRecoveryData } from '@/components/StorageGate';
import { useAuth } from '@/context/AuthProvider';
import { rangeForPeriod, toISODate } from '@/lib/dates';
import { orderTimestamp, readHotspotOptIn, shareHotspotReport } from '@/lib/hotspots';
import { dashDuplicateKey, findDashDuplicate } from '@/lib/dashKey';
import { reduceImportBatch, type ImportBatchResult } from '@/lib/importBatch';
import { emptyData } from '@/lib/seed';
import {
  createAccountData,
  exportAccountData,
  loadAccountData,
  migrateAccountData,
  recoverAccountData,
  restoreAccountData,
  updateAccountData,
  type Read,
} from '@/lib/storage';
import { parseAndValidate } from '@/lib/storageSchema';
import { createSessionGuard } from '@/lib/storageSession';
import type { AppData, DashSession, DateRange, Delivery, Goals, Period } from '@/lib/types';
import type { DashDraft } from '@/lib/parseDash';

interface AppContextValue {
  ready: boolean;
  data: AppData;
  range: DateRange;
  period: Period;
  setPeriod: (period: Period) => void;
  setRange: (range: DateRange) => void;
  addDeliveries: (deliveries: Delivery[]) => Promise<void>;
  importDash: (input: {
    deliveries: Delivery[];
    session?: DashSession;
    date: string;
    startTime: string;
    endTime: string;
    total: number;
  }) => Promise<'saved' | 'duplicate'>;
  importBatch: (drafts: DashDraft[]) => Promise<ImportBatchResult>;
  dashLogged: (date: string, startTime: string, endTime: string, total: number) => boolean;
  dashMatch: (date: string, startTime: string, endTime: string, total: number) => 'exact' | 'possible' | 'none';
  restoreDump: (dump: Record<string, string>) => Promise<void>;
  updateGoals: (goals: Goals) => Promise<void>;
  clearEarnings: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function currentWeek(): DateRange {
  return rangeForPeriod(toISODate(new Date()), 'week');
}

export function AppProvider({ children }: { children: ReactNode }) {
  const { ready: authReady, session } = useAuth();
  const guardRef = useRef(createSessionGuard());
  const writableRef = useRef(false);
  const writingRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<AppData | null>(null);
  const [read, setRead] = useState<Read | { status: 'loading' }>({ status: 'loading' });
  const [period, setPeriodState] = useState<Period>('week');
  const [range, setRangeState] = useState<DateRange>(currentWeek);
  const [anchor, setAnchor] = useState(toISODate(new Date()));

  const setRange = useCallback((next: DateRange) => {
    setRangeState(next);
    setAnchor(next.end);
  }, []);

  const applyRead = useCallback((loaded: Read) => {
    setRead(loaded);
    if (loaded.status === 'ok') {
      writableRef.current = true;
      setData(loaded.data);
      setReady(true);
      return;
    }
    writableRef.current = false;
    setData(null);
    setReady(loaded.status !== 'missing');
  }, []);

  const loadCaptured = useCallback(async () => {
    const captured = guardRef.current.capture();
    const accountId = captured.accountId;
    if (!accountId) return;
    setRead({ status: 'loading' });
    setReady(false);
    writableRef.current = false;
    let loaded: Read;
    try {
      loaded = await loadAccountData(accountId);
    } catch (error) {
      loaded = { status: 'unavailable', error };
    }
    if (!guardRef.current.isCurrent(captured)) return;
    if (loaded.status === 'missing') {
      try {
        await createAccountData(accountId, () => guardRef.current.isCurrent(captured));
        loaded = await loadAccountData(accountId);
      } catch (error) {
        if (!guardRef.current.isCurrent(captured)) return;
        loaded = await loadAccountData(accountId);
        if (loaded.status === 'missing') loaded = { status: 'unavailable', error };
      }
      if (!guardRef.current.isCurrent(captured)) return;
    }
    applyRead(loaded);
  }, [applyRead]);

  useEffect(() => {
    if (!authReady) return;
    const accountId = session?.accountId ?? null;
    guardRef.current.transition(accountId);
    writableRef.current = false;
    writingRef.current = false;
    if (!accountId) {
      setData(emptyData());
      setRead({ status: 'missing' });
      setReady(true);
      return;
    }
    void loadCaptured();
    return () => {
      guardRef.current.unmount();
      writableRef.current = false;
      writingRef.current = false;
    };
  }, [authReady, session, loadCaptured]);

  const persist = useCallback(async (apply: (latest: AppData) => AppData) => {
    const captured = guardRef.current.capture();
    const accountId = captured.accountId;
    if (!accountId || !writableRef.current || !guardRef.current.isCurrent(captured)) {
      throw new Error('Read only');
    }
    if (writingRef.current) throw new Error('Storage busy');
    writingRef.current = true;
    try {
      const encoded = await updateAccountData(accountId, () => guardRef.current.isCurrent(captured) && writableRef.current, apply);
      if (!guardRef.current.isCurrent(captured)) return;
      const parsed = parseAndValidate(encoded);
      if (parsed.status !== 'ok') throw new Error('Commit unconfirmed');
      setData(parsed.data);
      setRead(parsed);
    } catch (error) {
      writableRef.current = false;
      if (!guardRef.current.isCurrent(captured)) throw error;
      await loadCaptured();
      throw error;
    } finally {
      writingRef.current = false;
    }
  }, [loadCaptured]);

  const setPeriod = useCallback(
    (next: Period) => {
      setPeriodState(next);
      setRangeState(rangeForPeriod(anchor, next));
    },
    [anchor],
  );

  const addDeliveries = useCallback(
    async (deliveries: Delivery[]) => {
      await persist((latest) => ({
        ...latest,
        deliveries: [...deliveries, ...latest.deliveries],
        sampleLoaded: false,
      }));
      if (session && (await readHotspotOptIn(session.accountId))) {
        for (const delivery of deliveries) {
          if (!delivery.area) continue;
          await shareHotspotReport(delivery.area, orderTimestamp(delivery.date, delivery.time));
        }
      }
    },
    [persist, session],
  );

  const dashMatch = useCallback(
    (date: string, startTime: string, endTime: string, total: number) => {
      if (!data) return 'none' as const;
      return findDashDuplicate(data, date, startTime, endTime, total);
    },
    [data],
  );

  const dashLogged = useCallback(
    (date: string, startTime: string, endTime: string, total: number) => dashMatch(date, startTime, endTime, total) === 'exact',
    [dashMatch],
  );

  const importDash = useCallback(
    async (input: {
      deliveries: Delivery[];
      session?: DashSession;
      date: string;
      startTime: string;
      endTime: string;
      total: number;
    }) => {
      let result: 'saved' | 'duplicate' = 'saved';
      await persist((latest) => {
        const key = dashDuplicateKey(input.date, input.startTime, input.endTime, input.total);
        const match = findDashDuplicate(latest, input.date, input.startTime, input.endTime, input.total);
        if (match === 'exact') {
          result = 'duplicate';
          return latest;
        }
        const deliveries = input.deliveries.map((delivery) => ({
          ...delivery,
          dashKey: key,
          startTime: input.startTime,
          endTime: input.endTime,
        }));
        const sessions = input.session
          ? [{ ...input.session, dashKey: key, ...(match === 'possible' ? { possibleDuplicate: true } : {}) }, ...latest.sessions]
          : latest.sessions;
        return {
          ...latest,
          deliveries: [...deliveries, ...latest.deliveries],
          sessions,
          sampleLoaded: false,
        };
      });
      return result;
    },
    [persist],
  );

  const importBatch = useCallback(
    async (drafts: DashDraft[]) => {
      const captured = guardRef.current.capture();
      const accountId = captured.accountId;
      if (!accountId || !writableRef.current || !guardRef.current.isCurrent(captured)) {
        throw new Error('Read only');
      }
      const loaded = await loadAccountData(accountId);
      if (!guardRef.current.isCurrent(captured)) throw new Error('Stale session');
      if (loaded.status !== 'ok') throw new Error('Read only');
      const preview = reduceImportBatch(loaded.data, drafts);
      if (!preview.saved) return preview;
      let report: ImportBatchResult | null = null;
      await persist((latest) => {
        report = reduceImportBatch(latest, drafts);
        return report.saved ? report.next : latest;
      });
      if (!report) throw new Error('Import did not commit');
      return report;
    },
    [persist],
  );

  const updateGoals = useCallback(
    async (goals: Goals) => {
      await persist((latest) => ({ ...latest, goals }));
    },
    [persist],
  );

  const clearEarnings = useCallback(async () => {
    await persist(() => emptyData());
  }, [persist]);

  const restoreDump = useCallback(
    async (dump: Record<string, string>) => {
      const captured = guardRef.current.capture();
      const accountId = captured.accountId;
      if (!accountId || !guardRef.current.isCurrent(captured)) throw new Error('Read only');
      if (writingRef.current) throw new Error('Storage busy');
      writingRef.current = true;
      try {
        await restoreAccountData(accountId, dump, () => guardRef.current.isCurrent(captured));
        if (!guardRef.current.isCurrent(captured)) return;
        await loadCaptured();
      } finally {
        writingRef.current = false;
      }
    },
    [loadCaptured],
  );

  const retry = useCallback(() => {
    guardRef.current.retry();
    void loadCaptured();
  }, [loadCaptured]);

  const value = useMemo<AppContextValue | null>(() => {
    if (!data || read.status !== 'ok') return null;
    return {
      ready,
      data,
      range,
      period,
      setPeriod,
      setRange,
      addDeliveries,
      importDash,
      importBatch,
      dashLogged,
      dashMatch,
      restoreDump,
      updateGoals,
      clearEarnings,
    };
  }, [ready, data, read.status, range, period, setPeriod, addDeliveries, importDash, importBatch, dashLogged, dashMatch, restoreDump, updateGoals, clearEarnings]);

  if (!authReady) return null;
  if (!session) {
    if (!value) {
      return (
        <AppContext.Provider
          value={{
            ready: true,
            data: emptyData(),
            range,
            period,
            setPeriod,
            setRange,
            addDeliveries: async () => undefined,
            importDash: async () => 'duplicate',
            importBatch: async () => ({
              next: emptyData(),
              saved: 0,
              savedIndexes: [],
              duplicates: 0,
              skipped: 0,
              ambiguous: 0,
              possibleDuplicates: 0,
              notes: [],
            }),
            dashLogged: () => false,
            dashMatch: () => 'none',
            restoreDump: async () => undefined,
            updateGoals: async () => undefined,
            clearEarnings: async () => undefined,
          }}
        >
          {children}
        </AppContext.Provider>
      );
    }
  }

  if (!session) return null;

  if (!value) {
    return (
      <StorageGate
        read={read}
        accountId={session.accountId}
        onRetry={retry}
        onMigrate={async () => {
          const captured = guardRef.current.capture();
          if (read.status !== 'legacy' || !captured.accountId) return;
          await migrateAccountData(captured.accountId, () => guardRef.current.isCurrent(captured), read.raw);
          if (!guardRef.current.isCurrent(captured)) return;
          await loadCaptured();
        }}
        onRecover={async () => {
          const captured = guardRef.current.capture();
          if (read.status !== 'corrupt' || !captured.accountId) return;
          await recoverAccountData(
            captured.accountId,
            () => guardRef.current.isCurrent(captured),
            read.raw,
            emptyRecoveryData(),
          );
          if (!guardRef.current.isCurrent(captured)) return;
          await loadCaptured();
        }}
        onExport={async () => exportAccountData(session.accountId)}
      />
    );
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const value = useContext(AppContext);
  if (!value) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return value;
}
