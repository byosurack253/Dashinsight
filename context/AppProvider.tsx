import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { SAMPLE_WEEK, rangeForPeriod } from '@/lib/dates';
import { clearAllData, loadData, resetToSample, saveData } from '@/lib/storage';
import type { AppData, DateRange, Delivery, Goals, Period } from '@/lib/types';

interface AppContextValue {
  ready: boolean;
  data: AppData;
  range: DateRange;
  period: Period;
  setPeriod: (period: Period) => void;
  setRange: (range: DateRange) => void;
  addDeliveries: (deliveries: Delivery[]) => Promise<void>;
  updateGoals: (goals: Goals) => Promise<void>;
  restoreSample: () => Promise<void>;
  clearSample: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<AppData | null>(null);
  const [period, setPeriodState] = useState<Period>('week');
  const [range, setRangeState] = useState<DateRange>(SAMPLE_WEEK);
  const [anchor, setAnchor] = useState(SAMPLE_WEEK.end);

  const setRange = useCallback((next: DateRange) => {
    setRangeState(next);
    setAnchor(next.end);
  }, []);

  useEffect(() => {
    loadData()
      .then((loaded) => {
        setData(loaded);
        setReady(true);
      })
      .catch(() => {
        setData({
          deliveries: [],
          offers: [],
          sessions: [],
          goals: { weeklyEarnings: 1200, weeklyDeliveries: 90, dailyEarnings: 160 },
          sampleLoaded: false,
        });
        setReady(true);
      });
  }, []);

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
        sampleLoaded: data.sampleLoaded,
      });
    },
    [data, persist],
  );

  const updateGoals = useCallback(
    async (goals: Goals) => {
      if (!data) return;
      await persist({ ...data, goals });
    },
    [data, persist],
  );

  const restoreSample = useCallback(async () => {
    const seeded = await resetToSample();
    setData(seeded);
    setPeriodState('week');
    setRange(SAMPLE_WEEK);
    setAnchor(SAMPLE_WEEK.end);
  }, [setRange]);

  const clearSample = useCallback(async () => {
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
      updateGoals,
      restoreSample,
      clearSample,
    };
  }, [ready, data, range, period, setPeriod, addDeliveries, updateGoals, restoreSample, clearSample]);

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
