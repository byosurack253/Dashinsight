export type DeliveryStatus = 'completed' | 'cancelled';
export type DataSource = 'sample' | 'import' | 'manual' | 'capture';
export type Period = 'day' | 'week' | 'month' | 'year';
export type MerchantSort = 'earnings' | 'deliveries' | 'tip';

export interface Delivery {
  id: string;
  merchant: string;
  date: string;
  time: string;
  basePay: number;
  tip: number;
  total: number;
  status: DeliveryStatus;
  source: DataSource;
  notes?: string;
  area?: string;
  miles?: number;
  minutes?: number;
  startTime?: string;
  endTime?: string;
  dashKey?: string;
}

export interface Offer {
  id: string;
  date: string;
  merchant: string;
  accepted: boolean;
  deliveryId?: string;
}

export interface DashSession {
  id: string;
  date: string;
  dashMinutes: number;
  activeMinutes: number;
  startTime?: string;
  endTime?: string;
  total?: number;
  basePay?: number;
  tip?: number;
  dashKey?: string;
  possibleDuplicate?: boolean;
}

export interface Goals {
  weeklyEarnings: number;
  weeklyDeliveries: number;
  dailyEarnings: number;
  costPerMile?: number;
}

export interface AppData {
  deliveries: Delivery[];
  offers: Offer[];
  sessions: DashSession[];
  goals: Goals;
  sampleLoaded: boolean;
}

export interface DateRange {
  start: string;
  end: string;
}

export interface OfferScan {
  merchant: string;
  pay: string;
  miles: string;
  minutes: string;
  pickup: string;
  dropoff: string;
  rawText: string;
  imageUri: string;
}

export type TrafficEstimate =
  | { included: true; minutes: number; delayMinutes: number }
  | { included: false; reason: string };

export interface OfferScore {
  recommendation: 'good' | 'borderline' | 'skip';
  pay: number;
  miles: number;
  minutes: number;
  offerMinutes: number;
  trafficMinutes: number;
  trafficDelayMinutes: number;
  perMile: number;
  perHour: number;
  historyPay: number;
  historyHourly: number;
  merchantAvg: number;
  trafficIncluded: boolean;
  trafficNote: string;
  reasons: string[];
}

export interface ExtractedFields {
  merchant: string;
  date: string;
  time: string;
  basePay: string;
  tip: string;
  total: string;
  dashTime: string;
  activeTime: string;
  rawText: string;
  imageUri: string;
  area?: string;
  miles?: string;
  minutes?: string;
}

export interface RangeStats {
  totalEarnings: number;
  basePay: number;
  tips: number;
  deliveries: number;
  offers: number;
  accepted: number;
  cancelled: number;
  acceptanceRate: number;
  completionRate: number;
  dashMinutes: number;
  activeMinutes: number;
  previousEarnings: number;
  earningsChangePct: number;
}
