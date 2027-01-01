import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from '@/context/AuthProvider';
import { rangeForPeriod, toISODate } from '@/lib/dates';
import { orderTimestamp, readHotspotOptIn, shareHotspotReport } from '@/lib/hotspots';
import { clearAllData, loadData, saveData } from '@/lib/storage';
import { emptyData } from '@/lib/seed';
import { dashDuplicateKey } from '@/lib/dashKey';
import type { AppData, DashSession, DateRange, Delivery, Goals, Period } from '@/lib/types';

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
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<AppData | null>(null);
  const [period, setPeriodState] = useState<Period>('week');
  const [range, setRangeState] = useState<DateRange>(currentWeek);
  const [anchor, setAnchor] = useState(toISODate(new Date()));

  const setRange = useCallback((next: DateRange) => {
    setRangeState(next);
    setAnchor(next.end);
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!session) {
      setData(emptyData());
      setReady(true);
      return;
    }
    setReady(false);
    loadData()
      .then((loaded) => {
        setData(loaded);
        setReady(true);
      })
      .catch(() => {
        setData(emptyData());
        setReady(true);
      });
  }, [authReady, session]);

  const persist = useCallback(async (next: AppData) => {
    setData(next);
    await saveData(next);
  }, []);

  const setPeriod = useCallback(
    (next: Period) => {
      setPeriodState(next);
      setRangeState(rangeForPeriod(anchor, next));
    },
    [anchor],
  );

  const addDeliveries = useCallback(
    async (deliveries: Delivery[]) => {
      if (!data) return;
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
      if (session && (await readHotspotOptIn(session.accountId))) {
        for (const delivery of deliveries) {
          if (!delivery.area) continue;
          await shareHotspotReport(delivery.area, orderTimestamp(delivery.date, delivery.time));
        }
      }
    },
    [data, persist, session],
  );

  const dashLogged = useCallback(
    (date: string, startTime: string, endTime: string, total: number) => {
      if (!data) return false;
      const key = dashDuplicateKey(date, startTime, endTime, total);
      return data.sessions.some((session) => {
        if (session.dashKey === key) return true;
        const sameDayTotal = session.date === date && (session.total ?? 0).toFixed(2) === total.toFixed(2);
        const missingTime = !startTime || !endTime || !session.startTime || !session.endTime;
        return sameDayTotal && missingTime;
      }) || data.deliveries.some((delivery) => delivery.dashKey === key);
    },
    [data],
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
      if (!data) return 'duplicate' as const;
      const key = dashDuplicateKey(input.date, input.startTime, input.endTime, input.total);
      if (dashLogged(input.date, input.startTime, input.endTime, input.total)) return 'duplicate' as const;
      const deliveries = input.deliveries.map((delivery) => ({ ...delivery, dashKey: key, startTime: input.startTime, endTime: input.endTime }));
      const offers = deliveries.map((delivery, index) => ({
        id: `imp-off-${Date.now()}-${index}`,
        date: delivery.date,
        merchant: delivery.merchant,
        accepted: true,
        deliveryId: delivery.id,
      }));
      const sessions = input.session ? [{ ...input.session, dashKey: key }, ...data.sessions] : data.sessions;
      await persist({
        ...data,
        deliveries: [...deliveries, ...data.deliveries],
        offers: [...offers, ...data.offers],
        sessions,
        sampleLoaded: false,
      });
      return 'saved' as const;
    },
    [data, persist, dashLogged],
  );

  const updateGoals = useCallback(
    async (goals: Goals) => {
      if (!data) return;
      await persist({ ...data, goals });
    },
    [data, persist],
  );

  const clearEarnings = useCallback(async () => {
    const empty = await clearAllData();
    setData(empty);
  }, []);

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
      importDash,
      dashLogged,
      updateGoals,
      clearEarnings,
    };
  }, [ready, data, range, period, setPeriod, addDeliveries, importDash, dashLogged, updateGoals, clearEarnings]);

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
