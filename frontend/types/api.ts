export type Role = "owner" | "admin" | "manager" | "staff" | "viewer";

export type User = {
  id: number;
  email: string;
  role: Role;
  display_name?: string;
  phone?: string;
  bio?: string;
  avatar_url?: string;
  last_login_at?: string;
  created_at?: string;
};

export type SalesPoint = {
  date: string;
  revenue_satang: number;
  orders_count: number;
  units_sold?: number;
};

export type RecentOrder = {
  id: number;
  order_no: string;
  customer_name: string;
  sale_date: string;
  total_satang: number;
  status: string;
  payment_status: string;
};

export type Overview = {
  from: string;
  to: string;
  revenue_satang: number;
  orders_count: number;
  average_order_satang: number;
  pending_shipments: number;
  sales_series: SalesPoint[];
  recent_orders: RecentOrder[];
};

export type WorkbookCellValue = string | number | boolean | null;

export type WorkbookSheetSummary = {
  id: string;
  label: string;
  rows_count: number;
};

export type WorkbookSheetsResponse = {
  sheets: WorkbookSheetSummary[];
  source_name: string;
};

export type WorkbookColumn = {
  key: string;
  label: string;
};

export type WorkbookRow = {
  row_number: number;
  values: Record<string, WorkbookCellValue>;
};

export type WorkbookSheetDetail = {
  sheet: WorkbookSheetSummary;
  columns: WorkbookColumn[];
  rows: WorkbookRow[];
  page: number;
  limit: number;
  total: number;
};

export type GenderOption = {
  id: number;
  code: string;
  label_th: string;
  sort_rank: number;
};

export type PriceGradeOption = {
  id: number;
  code: string;
  label_th: string;
  description: string | null;
  rounds_min: number | null;
  rounds_max: number | null;
  typical_discount_satang: number | null;
  min_margin_pct: number | null;
  severity: number;
};

export type UrgencyGradeOption = {
  id: number;
  code: string;
  label_th: string;
  sla_hours: number;
  severity: number;
};

export type TalkGradeOption = {
  id: number;
  code: string;
  label_th: string;
  risk_level: string;
  requires_prepayment: boolean;
  severity: number;
};

export type CustomerTypeOption = {
  id: number;
  code: string;
  label_th: string;
  is_reseller: boolean;
  is_repeat: boolean;
};

export type RelationshipTypeOption = {
  id: number;
  code: string;
  label_th: string;
};

export type DeliveryChannelOption = {
  id: number;
  code: string;
  label_th: string;
  needs_tracking: boolean;
};

export type PaymentMethodOption = {
  id: number;
  code: string;
  label_th: string;
  kind: string;
};

export type SalesSourceOption = {
  id: number;
  code: string;
  label_th: string;
};

export type DispositionTypeOption = {
  id: number;
  code: string;
  label_th: string;
  is_negative: boolean;
};

export type Dimensions = {
  genders: GenderOption[];
  price_grades: PriceGradeOption[];
  urgency_grades: UrgencyGradeOption[];
  talk_grades: TalkGradeOption[];
  customer_types: CustomerTypeOption[];
  relationship_types: RelationshipTypeOption[];
  delivery_channels: DeliveryChannelOption[];
  payment_methods: PaymentMethodOption[];
  sales_sources: SalesSourceOption[];
  disposition_types: DispositionTypeOption[];
};

export type CustomerSort =
  | "revenue"
  | "orders"
  | "recent"
  | "name"
  | "overall_grade"
  | "price_grade"
  | "talk_grade"
  | "urgency_grade";

export type CustomerListItem = {
  id: number;
  slug: string;
  name: string;
  phone: string | null;
  email?: string | null;
  gender_label: string | null;
  price_grade_code: string | null;
  price_grade_label: string | null;
  talk_grade_code: string | null;
  talk_grade_label: string | null;
  urgency_grade_code: string | null;
  urgency_grade_label: string | null;
  overall_grade?: string | null;
  overall_score?: number | null;
  overall_note?: string | null;
  customer_type_label: string | null;
  preferred_channel_label: string | null;
  orders_count: number;
  revenue_satang: number;
  last_purchase_on: string | null;
  flag: string;
  dispositions_count: number;
  created_by_ai?: boolean;
};

export type CustomerListResponse = {
  items: CustomerListItem[];
  page: number;
  limit: number;
  total: number;
};

export type Customer = {
  id: number;
  slug: string;
  name: string;
  phone: string | null;
  email: string | null;
  social_name: string | null;
  social_url: string | null;
  sales_channel?: string | null;
  meta: CustomerMetaValue[];
  flag: CustomerFlag;
  flag_note: string | null;
  notes: string | null;
  traits_source: string | null;
  traits_updated_at: string | null;
  gender_code: string | null;
  gender_label: string | null;
  price_grade_code: string | null;
  price_grade_label: string | null;
  urgency_grade_code: string | null;
  urgency_grade_label: string | null;
  talk_grade_code: string | null;
  talk_grade_label: string | null;
  overall_grade?: string | null;
  overall_score?: number | null;
  overall_note?: string | null;
  customer_type_code: string | null;
  customer_type_label: string | null;
  relationship_code: string | null;
  relationship_label: string | null;
  preferred_channel_code: string | null;
  preferred_channel_label: string | null;
  preferred_payment_code: string | null;
  preferred_payment_label: string | null;
  orders_count: number;
  qty_total: number;
  revenue_satang: number;
  paid_satang: number;
  cost_satang: number;
  profit_satang: number;
  average_order_satang: number;
  last_purchase_on: string | null;
  dispositions_count: number;
  chat_threads_count: number;
  created_by_ai?: boolean;
  created_at: string;
  updated_at: string;
};

export type ChatThread = {
  id: number;
  platform: string;
  display_name: string;
  external_ref: string | null;
  first_seen_on: string | null;
  last_seen_on: string | null;
  is_primary: boolean;
};

export type Disposition = {
  id: number;
  occurred_on: string | null;
  period_text: string | null;
  raw_chat_name: string;
  customer_id: number | null;
  customer_slug: string | null;
  customer_name: string | null;
  chat_thread_id: number | null;
  type_code: string;
  type_label: string;
  detail: string;
  amount_satang: number | null;
  source_label: string | null;
  linked_order_id: number | null;
};

export type CustomerDetailResponse = {
  customer: Customer;
  orders: (OrderSummary & { items?: OrderItem[] })[];
  chat_threads: ChatThread[];
  dispositions: Disposition[];
  meta?: CustomerMetaValue[];
};

export type CustomerTraitsPatch = {
  gender_code?: string | null;
  price_grade_code?: string | null;
  urgency_grade_code?: string | null;
  talk_grade_code?: string | null;
  customer_type_code?: string | null;
  relationship_code?: string | null;
  preferred_channel_code?: string | null;
  preferred_payment_code?: string | null;
};

export type CustomerMergeResponse = {
  moved_threads: number;
  moved_dispositions: number;
};

export type CustomerFlag = "" | "suspicious" | "scammer" | "verified";

export type CustomerMetaDataType =
  | "text"
  | "long_text"
  | "number"
  | "date"
  | "bool"
  | "select"
  | "url";

export type CustomerMetaField = {
  key: string;
  label_th: string;
  data_type: CustomerMetaDataType;
  options: string[];
  is_required: boolean;
  sort_rank: number;
  description: string | null;
};

export type CustomerMetaScalar = string | number | boolean;

export type CustomerMetaValue = {
  key: string;
  label_th: string;
  data_type: CustomerMetaDataType;
  value: CustomerMetaScalar | null;
};

export type CustomerMetaInput = CustomerMetaScalar | null;

export type CustomerWriteInput = {
  name?: string;
  phone?: string | null;
  email?: string | null;
  social_name?: string | null;
  social_url?: string | null;
  sales_channel?: string | null;
  notes?: string | null;
  flag?: CustomerFlag;
  meta?: Record<string, CustomerMetaInput>;
};

export type CustomerCreateInput = CustomerWriteInput & {
  name: string;
};

export type CustomerResponse = {
  customer: Customer;
};

export type CustomerMetaFieldsResponse = {
  items: CustomerMetaField[];
};

export type OrderStatus =
  | "pending"
  | "paid"
  | "shipped"
  | "refunded"
  | "cancelled";

export type PaymentStatus = "unpaid" | "partial" | "paid" | "refunded";

export type OrderSummary = {
  id: number;
  order_no: string;
  sale_day: string;
  customer_id: number;
  customer_slug: string;
  customer_name: string;
  chat_name: string | null;
  price_grade_code: string | null;
  talk_grade_code: string | null;
  urgency_grade_code: string | null;
  overall_grade?: string | null;
  overall_score?: number | null;
  overall_note?: string | null;
  delivery_channel_label: string | null;
  payment_method_label: string | null;
  source_label: string | null;
  qty_total: number;
  revenue_satang: number;
  paid_satang: number;
  cost_satang: number;
  profit_satang: number;
  status: OrderStatus;
  payment_status: PaymentStatus;
  is_personal?: boolean;
  created_by_ai?: boolean;
};

export type OrderListResponse = {
  items: OrderSummary[];
  page: number;
  limit: number;
  total: number;
};

export type Order360 = OrderSummary & {
  preferred_channel_code: string | null;
  preferred_channel_label: string | null;
  sale_date?: string;
  delivery_channel_code?: string | null;
  payment_method_code?: string | null;
  shipping_address?: string | null;
  is_installment?: boolean;
  installment_interval_value?: number | null;
  installment_interval_unit?: "day" | "week" | "month" | null;
  installment_count?: number | null;
  installment_due_date?: string | null;
  tracking_no: string | null;
  settlement_note: string | null;
  notes: string | null;
  external_ref: string | null;
  items_subtotal_satang: number;
  shipping_paid_satang: number;
  shipping_actual_satang: number;
  fees_satang: number;
  due_total_satang: number;
  legacy_profit_satang: number | null;
  list_price_total_satang: number | null;
  list_profit_satang: number | null;
  source_sheet: string | null;
  source_row: number | null;
};

export type OrderItem = {
  id: number;
  product_id: number | null;
  product_slug: string | null;
  name: string;
  sku: string | null;
  qty: number;
  unit_price_satang: number;
  unit_cost_satang: number;
  line_price_satang: number;
  line_cost_satang: number;
  cost_source: string;
  notes: string | null;
};

export type OrderPayment = {
  id: number;
  direction: "in" | "out";
  amount_satang: number;
  method: string;
  payment_method_code: string | null;
  payment_method_label: string | null;
  paid_at: string | null;
  reference: string | null;
  note: string | null;
};

export type OrderDetailResponse = {
  order: Order360;
  items: OrderItem[];
  payments: OrderPayment[];
};

export type CreateOrderLineInput = {
  product_id: number;
  qty: number;
  /** Omit to let the server fall back to products.price_satang. */
  unit_price_satang?: number;
  /** Omit to let the server freeze products.cost_satang as the line cost. */
  unit_cost_satang?: number;
  notes?: string | null;
};

export type CreateOrderPaymentInput = {
  amount_satang: number;
  reference?: string | null;
};

export type CreateOrderInput = {
  customer_id: number;
  sale_date: string;
  items: CreateOrderLineInput[];
  discount_satang: number;
  shipping_paid_satang: number;
  shipping_actual_satang: number;
  fees_satang: number;
  notes?: string | null;
  chat_thread_id?: number | null;
  delivery_channel_code?: string | null;
  payment_method_code?: string | null;
  payment?: CreateOrderPaymentInput | null;
};

/**
 * The server owns every total. `order` is the same payload GET /orders/{id}
 * answers with, `summary` flags an order priced under cost, and
 * `stock_deducted` is false while POS orders do not touch stock_movements.
 */
export type CreateOrderSummary = {
  below_cost: boolean;
};

export type CreateOrderResponse = {
  order: OrderDetailResponse;
  summary?: CreateOrderSummary;
  stock_deducted: boolean;
};

export type PaymentDirection = "in" | "out";

export type PaymentListItem = {
  id: number;
  order_id: number | null;
  order_no: string | null;
  customer_id: number | null;
  customer_slug: string | null;
  customer_name: string | null;
  direction: PaymentDirection;
  amount_satang: number;
  method: string;
  payment_method_code: string | null;
  payment_method_label: string | null;
  paid_at: string | null;
  reference: string | null;
  note: string | null;
};

export type PaymentListResponse = {
  items: PaymentListItem[];
  page: number;
  limit: number;
  total: number;
};

export type PaymentMethodTotal = {
  code: string;
  label: string;
  count: number;
  amount_satang: number;
};

export type PaymentsSummary = {
  in_satang: number;
  out_satang: number;
  net_satang: number;
  by_method: PaymentMethodTotal[];
};

/** One month of the payments ledger (`GET /payments/series`). */
export type PaymentSeriesPoint = {
  month: string;
  in_satang: number;
  out_satang: number;
  /** Number of payment rows behind the amounts, not the number of orders. */
  count: number;
};

export type PaymentSeriesResponse = {
  items: PaymentSeriesPoint[];
};

/**
 * Bank details the POS shows at checkout (`GET /settings/payment`). Every field
 * is always present; an unconfigured value is "" and the client hides it rather
 * than showing a placeholder.
 */
export type PaymentSettings = {
  promptpay_id: string;
  promptpay_name: string;
  bank_name: string;
  bank_account: string;
  bank_owner: string;
  note: string;
};

/**
 * PATCH /api/v1/settings/payment. Every key is optional; an explicit `null`
 * clears that key so the environment fallback can apply again.
 */
export type PaymentSettingsUpdate = {
  promptpay_id?: string | null;
  promptpay_name?: string | null;
  bank_name?: string | null;
  bank_account?: string | null;
  bank_owner?: string | null;
  note?: string | null;
};

/** EMVCo payload that the POS renders into the PromptPay QR (`qrcode`). */
export type PromptPayQrResponse = {
  payload: string;
  amount_satang: number;
};

export type DispositionListResponse = {
  items: Disposition[];
  page: number;
  limit: number;
  total: number;
};

export type ReportSummary = {
  orders_count: number;
  qty_total: number;
  revenue_satang: number;
  paid_satang: number;
  cost_satang: number;
  profit_satang: number;
  legacy_profit_satang: number | null;
  margin_bp: number;
  legacy_margin_bp: number;
  customers_count: number;
};

export type MonthlyReportRow = {
  month: string;
  orders_count: number;
  qty_total: number;
  revenue_satang: number;
  paid_satang: number;
  cost_satang: number;
  profit_satang: number;
  margin_bp: number;
  legacy_margin_bp: number;
};

export type MonthlyReportResponse = {
  items: MonthlyReportRow[];
};

export type ProductReportRow = {
  category: string;
  brand: string;
  orders_count: number;
  qty_total: number;
  revenue_satang: number;
  cost_satang: number;
  profit_satang: number;
  legacy_profit_satang: number;
};

export type ProductReportResponse = {
  items: ProductReportRow[];
};

export type ChannelReportRow = {
  channel_code: string;
  channel_label: string;
  orders_count: number;
  revenue_satang: number;
};

export type ChannelReportResponse = {
  items: ChannelReportRow[];
};

export type GradeDimension = "price" | "urgency" | "talk";

export type GradeReportRow = {
  dimension: GradeDimension;
  grade_code: string;
  grade_label: string;
  customers_count: number;
  revenue_satang: number;
};

export type GradeReportResponse = {
  items: GradeReportRow[];
};

export type TopCustomerReportRow = {
  id: number;
  slug: string;
  name: string;
  orders_count: number;
  revenue_satang: number;
  price_grade_code: string | null;
  talk_grade_code: string | null;
  last_purchase_on: string | null;
};

export type ActivityDayPoint = {
  day: string;
  orders_count: number;
  revenue_satang: number;
  profit_satang?: number;
};

export type WeekdayHourPoint = {
  weekday: number;
  hour: number;
  orders_count: number;
  revenue_satang: number;
};

export type ActivityReport = {
  by_day: ActivityDayPoint[];
  by_weekday_hour: WeekdayHourPoint[];
  has_time_data: boolean;
};

export type TopCustomerReportResponse = {
  items: TopCustomerReportRow[];
};

/**
 * One group of `GET /reports/customer-mix`. `customers` counts people (not
 * orders) and the unknown group is always present as `code: "unknown"`.
 */
export type CustomerMixGroup = {
  code: string;
  label: string;
  customers: number;
  revenue_satang: number;
};

export type CustomerMix = {
  total_customers: number;
  with_orders: number;
  by_gender: CustomerMixGroup[];
  by_type: CustomerMixGroup[];
  by_relationship: CustomerMixGroup[];
  by_channel: CustomerMixGroup[];
  by_price_grade: CustomerMixGroup[];
};

export type WorkbookReconciliationItem = {
  sheet_name: string;
  metric: string;
  excel_value: number | null;
  db_value: number | null;
  matches: boolean;
};

export type WorkbookReconciliation = {
  import_id: number;
  source_name: string;
  created_at: string | null;
  all_match: boolean;
  items: WorkbookReconciliationItem[];
};

export type DataQualityItem = {
  issue: string;
  entity_id: string | null;
  reference: string | null;
  detail: string | null;
  /** The order this row sits on, when the rule has one. */
  order_id: string | null;
};

export type DataQualityResponse = {
  items: DataQualityItem[];
  counts: Record<string, number>;
};

export type ProductStatus = "active" | "archived";

export type ProductSort =
  | "name"
  | "brand"
  | "price"
  | "cost"
  | "stock"
  | "sold"
  | "revenue"
  | "status";

export type ProductStockFilter = "low" | "out";

export type ProductListItem = {
  id: number;
  slug: string;
  name: string;
  sku: string | null;
  brand: string | null;
  model: string | null;
  category: string | null;
  type: string;
  status: ProductStatus;
  price_satang: number;
  cost_satang: number;
  cost_source: "unknown" | "sale_lines" | "workbook" | "manual";
  image_path: string | null;
  stock_qty: number;
  stock_tracked: boolean;
  low_stock_threshold: number;
  allow_oversell: boolean;
  margin_bp: number;
  units_sold: number;
  revenue_satang: number;
  last_sold_on: string | null;
};

export type ProductListResponse = {
  items: ProductListItem[];
  page: number;
  limit: number;
  total: number;
};

export type ProductFacetValue = {
  value: string;
  count: number;
};

export type ProductFacets = {
  categories: ProductFacetValue[];
  brands: ProductFacetValue[];
  statuses: ProductFacetValue[];
};

/** One bar of the fixed price histogram of `GET /reports/product-mix`. */
export type ProductPriceBucket = {
  label: string;
  count: number;
};

/**
 * The catalog as it stands today. `by_category` carries the category *codes*
 * (`mouse`, `keyboard`, ...) — the screen turns them into Thai with
 * `productCategoryLabel`, never by showing the code.
 */
export type ProductMix = {
  total_products: number;
  active: number;
  archived: number;
  with_image: number;
  with_spec: number;
  cost_unknown: number;
  stock_untracked: number;
  by_category: ProductFacetValue[];
  price_buckets: ProductPriceBucket[];
};

export type Product = ProductListItem & {
  regular_price_satang: number;
  sale_price_satang: number | null;
  image_url: string | null;
  source_url: string | null;
  catalog_colors: string[];
  created_at: string;
  updated_at: string;
};

export type ProductVariant = {
  id: number;
  sku: string | null;
  attributes: Record<string, string>;
  price_satang: number;
  cost_satang: number;
  stock_qty: number;
};

export type StockMovement = {
  id: number;
  type: string;
  qty_delta: number;
  stock_after: number;
  reason: string | null;
  created_at: string;
  order_id: number | null;
};

export type ProductOrderLine = {
  order_id: number;
  order_no: string;
  sale_day: string;
  qty: number;
  line_price_satang: number;
  line_cost_satang: number;
};

export type ProductDetailResponse = {
  product: Product;
  variants: ProductVariant[];
  movements: StockMovement[];
  orders: ProductOrderLine[];
};

export type ProductResponse = {
  product: Product;
};

export type ProductWriteInput = {
  name?: string;
  sku?: string | null;
  brand?: string | null;
  model?: string | null;
  category?: string | null;
  price_satang?: number;
  cost_satang?: number;
  regular_price_satang?: number;
  low_stock_threshold?: number;
  allow_oversell?: boolean;
  status?: ProductStatus;
};

export type ProductCreateInput = ProductWriteInput & {
  name: string;
};

export type StockAdjustInput = {
  qty_delta: number;
  reason?: string;
};

export type StockAdjustResponse = {
  product: Product;
  movement: StockMovement;
};

export type ApiEnvelope<T> = {
  data: T;
};

export type ApiErrorBody = {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
};

export type OrderStatusPoint = {
  status: string;
  orders_count: number;
  revenue_satang: number;
};

export type OrderStatusReport = {
  total: number;
  items: OrderStatusPoint[];
};
