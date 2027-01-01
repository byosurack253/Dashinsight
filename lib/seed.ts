import type { AppData } from './types';

export function emptyData(): AppData {
  return {
    deliveries: [],
    offers: [],
    sessions: [],
    goals: {
      weeklyEarnings: 1200,
      weeklyDeliveries: 90,
      dailyEarnings: 160,
      costPerMile: 0.67,
    },
    sampleLoaded: false,
  };
}
