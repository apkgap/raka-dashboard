export type MatrixKey = {
  key: string;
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
  | "customer_type";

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