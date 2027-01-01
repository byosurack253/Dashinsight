import { authHeaders, authUrl, readServerToken } from './authApi';
import { TRAFFIC_UNSET } from './scoreOffer';
import type { TrafficEstimate } from './types';

const TRAFFIC_FAILED =
  'Traffic was not included. Pickup or dropoff could not be routed with live traffic.';

export async function estimateOfferTraffic(pickup: string, dropoff: string): Promise<TrafficEstimate> {
  const { entitlementIsActive, loadEntitlement } = await import('./billing');
  if (!entitlementIsActive(await loadEntitlement())) {
    return {
      included: false,
      reason: 'Traffic was not included. TomTom traffic is a DashInsight Pro feature.',
    };
  }
  if (!(await readServerToken())) {
    return {
      included: false,
      reason: 'Traffic was not included. Sign in with the DashInsight server before requesting traffic.',
    };
  }
  try {
    const response = await fetch(authUrl('/offer-traffic'), {
      method: 'POST',
      headers: await authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ pickup, dropoff }),
    });
    if (!response.ok) {
      return { included: false, reason: TRAFFIC_FAILED };
    }
    const body = (await response.json()) as Partial<TrafficEstimate> & {
      included?: boolean;
      minutes?: number;
      delayMinutes?: number;
      reason?: string;
    };
    if (body.included === true && typeof body.minutes === 'number' && body.minutes > 0) {
      return {
        included: true,
        minutes: body.minutes,
        delayMinutes: typeof body.delayMinutes === 'number' ? Math.max(0, body.delayMinutes) : 0,
      };
    }
    if (body.included === false && typeof body.reason === 'string' && body.reason.trim()) {
      return { included: false, reason: body.reason };
    }
    return { included: false, reason: TRAFFIC_UNSET };
  } catch {
    return { included: false, reason: TRAFFIC_FAILED };
  }
}
