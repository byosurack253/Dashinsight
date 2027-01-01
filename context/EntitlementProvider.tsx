import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  EMPTY_ENTITLEMENT,
  clearDevelopmentEntitlement,
  entitlementIsActive,
  loadEntitlement,
  startDevelopmentTrial,
  unlockDevelopmentPro,
  type Entitlement,
  type StoreProductId,
} from '@/lib/billing';

interface EntitlementContextValue {
  ready: boolean;
  entitlement: Entitlement;
  isPro: boolean;
  startTrial: (productId: StoreProductId) => Promise<void>;
  unlockPro: (productId: StoreProductId) => Promise<void>;
  clearUnlock: () => Promise<void>;
}

const EntitlementContext = createContext<EntitlementContextValue | null>(null);

export function EntitlementProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [entitlement, setEntitlement] = useState<Entitlement>(EMPTY_ENTITLEMENT);

  useEffect(() => {
    let cancelled = false;
    loadEntitlement()
      .then((next) => {
        if (!cancelled) setEntitlement(next);
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const startTrial = useCallback(async (productId: StoreProductId) => {
    setEntitlement(await startDevelopmentTrial(productId));
  }, []);

  const unlockPro = useCallback(async (productId: StoreProductId) => {
    setEntitlement(await unlockDevelopmentPro(productId));
  }, []);

  const clearUnlock = useCallback(async () => {
    setEntitlement(await clearDevelopmentEntitlement());
  }, []);

  const value = useMemo(
    () => ({
      ready,
      entitlement,
      isPro: entitlementIsActive(entitlement),
      startTrial,
      unlockPro,
      clearUnlock,
    }),
    [ready, entitlement, startTrial, unlockPro, clearUnlock],
  );

  return <EntitlementContext.Provider value={value}>{children}</EntitlementContext.Provider>;
}

export function useEntitlement() {
  const value = useContext(EntitlementContext);
  if (!value) throw new Error('useEntitlement must be used inside EntitlementProvider');
  return value;
}
