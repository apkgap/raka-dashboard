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