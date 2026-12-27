import type { ReportSummary } from "@/types/api";

export type MatrixKey = {  key: string;
  label: string;
};

export type MatrixCell = {
  row: string;
  col: string;
  orders_count: number;
  revenue_satang: number;
};

export type MatrixReport = {
  dimension: string;
  rows: MatrixKey[];
  cols: MatrixKey[];
  cells: MatrixCell[];
};

export type MatrixDimension =
  | "price_grade"
  | "talk_grade"
  | "urgency_grade"
  | "channel"
  | "customer_type"
  /** Added for the per-system heatmaps; the API answers 400 until it lands. */
  | "product_category"
  | "payment_method";

export type LtvBucket = {
  label: string;
  count: number;
  revenue_satang: number;
};

export type NewRepeatPoint = {
  month: string;
  new: number;
  repeat: number;
  customers: number;
};

export type CustomersAnalytics = {
  ltv_buckets: LtvBucket[];
  new_vs_repeat: NewRepeatPoint[];
  repeat_customers: number;
  one_time_customers: number;
};

export type PaymentPoint = {
  code: string;
  label: string;
  orders_count: number;
  revenue_satang: number;
};

export type PaymentMethodsResponse = {
  items: PaymentPoint[];
};

export type ProductScatterPoint = {
  product_id: number | null;
  name: string;
  category: string;
  units: number;
  revenue_satang: number;
  cost_satang: number;
  profit_satang: number;
  orders_count: number;
  margin_bp: number;
};

export type ProductScatterResponse = {
  items: ProductScatterPoint[];
};

export type DispositionPoint = {
  code: string;
  label: string;
  count: number;
};

export type ConversionReport = {
  orders: number;
  dispositions: number;
  conversion_bp: number;
  by_disposition: DispositionPoint[];
};

/** One bucket of `GET /reports/histogram`; edges are satang, from is inclusive. */
export type HistogramBinPoint = {
  from_satang: number;
  to_satang: number;
  count: number;
};

export type OrderHistogramMetric = "order_total" | "order_profit";

export type OrderHistogramReport = {
  metric: OrderHistogramMetric;
  bins: number;
  min_satang: number;
  max_satang: number;
  total: number;
  items: HistogramBinPoint[];
};

/**
 * `/reports/summary` as it exists today. The waterfall would rather split
 * shipping and fees out of profit; those fields are typed as optional so the
 * chart keeps working (and says so) until the endpoint reports them.
 */
export type ReportSummaryWithCosts = ReportSummary & {
  shipping_paid_satang?: number;
  shipping_actual_satang?: number;
  fees_satang?: number;
};


export type MembershipTierCode = "vip" | "gold" | "silver" | "member";

export type MembershipThresholds = {
  silver_baht: number;
  gold_baht: number;
  vip_baht: number;
};

export type MembershipTierSummary = {
  tier: MembershipTierCode;
  label: string;
  customers_count: number;
  orders_count: number;
  revenue_satang: number;
};

export type MembershipFreqBucket = {
  key: string;
  label: string;
  customers_count: number;
  revenue_satang: number;
};

export type MembershipMatrixCell = {
  row: string;
  col: string;
  orders_count: number;
  revenue_satang: number;
};

export type MembershipCrossSell = {
  first_category: string;
  next_category: string;
  customers_count: number;
  customer_ids: number[];
};

export type MembershipBrandRow = {
  brand: string;
  customers_count: number;
  orders_count: number;
  revenue_satang: number;
};

export type MembershipCustomerRow = {
  id: number;
  slug: string;
  name: string;
  social_name: string;
  flag: string;
  tier: MembershipTierCode;
  tier_label: string;
  score: number;
  segment: string;
  orders_count: number;
  revenue_satang: number;
  due_satang: number;
  last_order_day: string;
  days_since_last: number | null;
  price_grade: string;
  talk_grade: string;
  urgency_grade: string;
  customer_type: string;
  top_category: string;
  top_brand: string;
  near_upgrade_tier: string;
  near_upgrade_gap_satang: number;
};

export type CustomerMembershipReport = {
  thresholds: MembershipThresholds;
  total_customers: number;
  buyers_count: number;
  repeat_buyers_count: number;
  repeat_rate_percent: number;
  avg_days_between_orders: number | null;
  dormant_repeat_count: number;
  near_upgrade_count: number;
  tiers: MembershipTierSummary[];
  frequency: MembershipFreqBucket[];
  categories: string[];
  tier_categories: MembershipMatrixCell[];
  price_grade_categories: MembershipMatrixCell[];
  cross_sell: MembershipCrossSell[];
  brands: MembershipBrandRow[];
  customers: MembershipCustomerRow[];
};
