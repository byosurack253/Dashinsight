import AsyncStorage from '@react-native-async-storage/async-storage';

export const PRO_MONTHLY_PRODUCT_ID = 'app.dashinsight.local.pro.monthly';
export const PRO_YEARLY_PRODUCT_ID = 'app.dashinsight.local.pro.yearly';

export const PRO_MONTHLY_PRICE = '$7.99';
export const PRO_YEARLY_PRICE = '$59.99';
export const PRO_TRIAL_DAYS = 7;

export const STORE_PRODUCTS = [
  {
    id: PRO_MONTHLY_PRODUCT_ID,
    title: 'DashInsight Pro Monthly',
    price: PRO_MONTHLY_PRICE,
    period: 'month',
    trialDays: PRO_TRIAL_DAYS,
  },
  {
    id: PRO_YEARLY_PRODUCT_ID,
    title: 'DashInsight Pro Yearly',
    price: PRO_YEARLY_PRICE,
    period: 'year',
    trialDays: PRO_TRIAL_DAYS,
  },
] as const;

export type StoreProductId = (typeof STORE_PRODUCTS)[number]['id'];

export type EntitlementSource = 'none' | 'development' | 'store';

export interface Entitlement {
  active: boolean;
  source: EntitlementSource;
  productId: StoreProductId | null;
  trialEndsAt: string | null;
  updatedAt: string | null;
}

const STORAGE_KEY = 'dashinsight.entitlement.v1';

export const EMPTY_ENTITLEMENT: Entitlement = {
  active: false,
  source: 'none',
  productId: null,
  trialEndsAt: null,
  updatedAt: null,
};

export function isStoreProductId(value: string): value is StoreProductId {
  return STORE_PRODUCTS.some((product) => product.id === value);
}

export function entitlementIsActive(entitlement: Entitlement, now = new Date()): boolean {
  if (!entitlement.active) return false;
  if (!entitlement.trialEndsAt) return true;
  return new Date(entitlement.trialEndsAt).getTime() > now.getTime();
}

function normalize(raw: unknown): Entitlement {
  if (!raw || typeof raw !== 'object') return EMPTY_ENTITLEMENT;
  const value = raw as Partial<Entitlement>;
  const productId = typeof value.productId === 'string' && isStoreProductId(value.productId) ? value.productId : null;
  const source = value.source === 'development' || value.source === 'store' ? value.source : 'none';
  const entitlement: Entitlement = {
    active: Boolean(value.active) && source !== 'none',
    source,
    productId,
    trialEndsAt: typeof value.trialEndsAt === 'string' ? value.trialEndsAt : null,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : null,
  };
  if (!entitlementIsActive(entitlement)) {
    return { ...EMPTY_ENTITLEMENT, updatedAt: entitlement.updatedAt };
  }
  return entitlement;
}

export async function loadEntitlement(): Promise<Entitlement> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return EMPTY_ENTITLEMENT;
  try {
    return normalize(JSON.parse(raw));
  } catch {
    return EMPTY_ENTITLEMENT;
  }
}

async function saveEntitlement(entitlement: Entitlement): Promise<Entitlement> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(entitlement));
  return entitlement;
}

export async function startDevelopmentTrial(productId: StoreProductId): Promise<Entitlement> {
  const now = new Date();
  const trialEnds = new Date(now.getTime() + PRO_TRIAL_DAYS * 24 * 60 * 60 * 1000);
  return saveEntitlement({
    active: true,
    source: 'development',
    productId,
    trialEndsAt: trialEnds.toISOString(),
    updatedAt: now.toISOString(),
  });
}

export async function unlockDevelopmentPro(productId: StoreProductId): Promise<Entitlement> {
  const now = new Date();
  return saveEntitlement({
    active: true,
    source: 'development',
    productId,
    trialEndsAt: null,
    updatedAt: now.toISOString(),
  });
}

export async function clearDevelopmentEntitlement(): Promise<Entitlement> {
  return saveEntitlement({
    ...EMPTY_ENTITLEMENT,
    updatedAt: new Date().toISOString(),
  });
}

export function storeBillingUnavailableReason(): string {
  return 'Apple and Google billing are not connected. Store accounts and subscription products are still required before a real charge can run.';
}
