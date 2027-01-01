import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useAuth } from '@/context/AuthProvider';
import { rangeForPeriod, toISODate } from '@/lib/dates';
import { orderTimestamp, readHotspotOptIn, shareHotspotReport } from '@/lib/hotspots';
import { loadData, saveData } from '@/lib/storage';
import { emptyData } from '@/lib/seed';
import { alreadyLogged, prepareBatch } from '@/lib/importBatch';
import type { DashDraft } from '@/lib/parseDash';
import type { AppData, DateRange, Delivery, Goals, Period } from '@/lib/types';

interface AppContextValue {
  ready: boolean;
  data: AppData;
  range: DateRange;
  period: Period;
  setPeriod: (period: Period) => void;
  setRange: (range: DateRange) => void;
  addDeliveries: (deliveries: Delivery[]) => Promise<void>;
  importBatch: (drafts: DashDraft[]) => Promise<{ saved: number[]; notes: string[] }>;
  dashLogged: (date: string, startTime: string, endTime: string, total: number) => boolean;
  updateGoals: (goals: Goals) => Promise<void>;
  clearEarnings: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function currentWeek(): DateRange {
  return rangeForPeriod(toISODate(new Date()), 'week');
}

export function AppProvider({ children }: { children: ReactNode }) {
  const { ready: authReady, session } = useAuth();
  if (!authReady) return null;
  const accountId = session?.accountId ?? null;
  return <AccountData key={accountId ?? 'signed-out'} accountId={accountId}>{children}</AccountData>;
}

function AccountData({ accountId, children }: { accountId: string | null; children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<AppData | null>(null);
  const [period, setPeriodState] = useState<Period>('week');
  const [range, setRangeState] = useState<DateRange>(currentWeek);
  const [anchor, setAnchor] = useState(toISODate(new Date()));
  // Always the newest data, even inside a loop that runs before React re-renders.
  const dataRef = useRef<AppData | null>(null);

  const apply = useCallback((next: AppData) => {
    dataRef.current = next;
    setData(next);
  }, []);

  const [loadFailed, setLoadFailed] = useState(false);

  const setRange = useCallback((next: DateRange) => {
    setRangeState(next);
    setAnchor(next.end);
  }, []);

  const writing = useRef(false);
  useEffect(() => {
    let active = true;
    if (!accountId) {
      apply(emptyData());
      setReady(true);
    } else {
      loadData(accountId).then((loaded) => {
        if (!active) return;
        apply(loaded);
        setReady(true);
      }).catch(() => {
        if (!active) return;
        dataRef.current = null;
        setData(null);
        setLoadFailed(true);
      });
    }
    return () => {
      active = false;
      dataRef.current = null;
    };
  }, [accountId, apply]);

  const persist = useCallback(async (next: AppData) => {
    if (!accountId || !dataRef.current || writing.current) throw new Error('Storage unavailable or busy.');
    writing.current = true;
    try {
      await saveData(next, accountId);
      if (!dataRef.current) throw new Error('Account changed.');
      apply(next);
    } catch (error) {
      // A failed confirmation may follow a successful write. Reload before retrying.
      if (dataRef.current) {
        dataRef.current = null;
        setLoadFailed(true);
      }
      throw error;
    } finally {
      writing.current = false;
    }
  }, [accountId, apply]);

  const setPeriod = useCallback(
    (next: Period) => {
      setPeriodState(next);
      setRangeState(rangeForPeriod(anchor, next));
    },
    [anchor],
  );

  const addDeliveries = useCallback(
    async (deliveries: Delivery[]) => {
      const data = dataRef.current;
      if (!data) throw new Error('Earnings unavailable.');
      const offers = deliveries.map((delivery, index) => ({
        id: `imp-off-${Date.now()}-${index}`,
        date: delivery.date,
        merchant: delivery.merchant,
        accepted: true,
        deliveryId: delivery.id,
      }));
      await persist({
        ...data,
        deliveries: [...deliveries, ...data.deliveries],
        offers: [...offers, ...data.offers],
        sampleLoaded: false,
      });
      if (accountId && (await readHotspotOptIn(accountId))) {
        for (const delivery of deliveries) {
          if (!delivery.area) continue;
          await shareHotspotReport(delivery.area, orderTimestamp(delivery.date, delivery.time));
        }
      }
    },
    [persist, accountId],
  );

  const dashLogged = useCallback(
    (date: string, start: string, end: string, total: number) =>
      data ? alreadyLogged(data, date, start, end, total) : false,
    [data],
  );

  const importBatch = useCallback(async (drafts: DashDraft[]) => {
    if (!dataRef.current) throw new Error('Earnings unavailable.');
    const { next, saved, notes } = prepareBatch(dataRef.current, drafts);
    if (saved.length) await persist(next);
    return { saved, notes };
  }, [persist]);

  const updateGoals = useCallback(
    async (goals: Goals) => {
      const data = dataRef.current;
      if (!data) throw new Error('Earnings unavailable.');
      await persist({ ...data, goals });
    },
    [data, persist],
  );

  const clearEarnings = useCallback(async () => {
    await persist(emptyData());
  }, [persist]);

  const value = useMemo<AppContextValue | null>(() => {
    if (!data) return null;
    return {
      ready,
      data,
      range,
      period,
      setPeriod,
      setRange,
      addDeliveries,
      importBatch,
      dashLogged,
      updateGoals,
      clearEarnings,
    };
  }, [ready, data, range, period, setPeriod, addDeliveries, importBatch, dashLogged, updateGoals, clearEarnings]);

  if (loadFailed) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#0B0B0B' }}>
        <Text style={{ color: '#FFFFFF', fontSize: 16 }}>
          Could not load or confirm your earnings. Saving is paused. Reopen the app to check your records. Do not uninstall it or
          clear its data.
        </Text>
      </View>
    );
  }
  if (!value) return null;
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const value = useContext(AppContext);
  if (!value) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return value;
}
