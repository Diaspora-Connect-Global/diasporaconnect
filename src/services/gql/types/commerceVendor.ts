/**
 * Vendor side of flexible payments + pre-orders. Field names follow the marketplace
 * GraphQL contract (snake_case). Money is INTEGER MINOR UNITS in a Float.
 * Spec: docs/marketplace/flexible-payments-preorders.md section 11 (backend repo).
 */

export type PaymentMethod = 'PLATFORM' | 'PAYMENT_LINK' | 'PAY_ON_DELIVERY' | 'ARRANGE_WITH_VENDOR';
export type PaymentStatus = 'UNPAID' | 'PENDING' | 'PARTIALLY_PAID' | 'PAID' | 'REFUNDED';
export type PaymentLinkKind = 'PAYMENT' | 'INVOICE';
export type PaymentLinkPurpose = 'ANY' | 'FULL' | 'DEPOSIT' | 'BALANCE';
export type PaymentKind = 'FULL' | 'DEPOSIT' | 'BALANCE' | 'PARTIAL';
export type SaleStage = 'ANNOUNCED' | 'PRE_ORDER' | 'LAUNCHED';

export interface MarketplacePaymentLink {
  id: string;
  scope: 'STORE' | 'PRODUCT' | 'ORDER' | string;
  product_id?: string | null;
  order_id?: string | null;
  kind: PaymentLinkKind | string;
  purpose: PaymentLinkPurpose | string;
  label: string;
  url: string;
  host: string;
  amount_minor?: number | null;
  currency?: string | null;
  created_at: string;
}

export interface VendorPaymentSettings {
  accept_platform: boolean;
  accept_payment_link: boolean;
  accept_pay_on_delivery: boolean;
  accept_arrange_with_vendor: boolean;
  instructions?: string | null;
  pay_on_delivery_note?: string | null;
  store_links: MarketplacePaymentLink[];
  updated_at?: string | null;
}

export interface PreorderTier {
  enabled: boolean;
  price_minor: number;
  starts_at?: string | null;
  ends_at?: string | null;
  quantity_limit?: number | null;
  units_taken: number;
  units_left?: number | null;
  availability: string;
}

export interface ProductPreorder {
  product_id: string;
  stage: SaleStage | string;
  currency: string;
  expected_release_at?: string | null;
  early_access: PreorderTier;
  early_access_waitlist_only: boolean;
  deposit: PreorderTier;
  deposit_mode?: 'FIXED' | 'PERCENT' | null;
  deposit_fixed_minor?: number | null;
  deposit_percent?: number | null;
  deposit_per_unit_minor: number;
  balance_due_mode: 'FIXED_DATE' | 'DAYS_AFTER_LAUNCH' | string;
  balance_due_at?: string | null;
  balance_due_days?: number | null;
  deposit_refundable: boolean;
  cancellation_terms?: string | null;
  announced_at?: string | null;
  preorder_opened_at?: string | null;
  launched_at?: string | null;
  retail_price_minor: number;
  payment_methods: string[];
  product_links: MarketplacePaymentLink[];
  waitlist_count?: number | null;
  updated_at?: string | null;
}

export interface ProductPreorderResponse {
  success: boolean;
  message?: string | null;
  preorder?: ProductPreorder | null;
}

export interface PreorderNotificationRecord {
  kind: string;
  recipient_count: number;
  status: string;
  created_at: string;
}

export interface PreorderProductSummary {
  preorder: ProductPreorder;
  product_title: string;
  product_thumbnail_url?: string | null;
  waitlist_count: number;
  early_access_orders: number;
  early_access_units: number;
  deposit_orders: number;
  deposit_units: number;
  deposits_paid: number;
  outstanding_minor: number;
  completed_purchases: number;
  retail_orders: number;
  notifications: PreorderNotificationRecord[];
}

export interface MarketplaceOrderPayment {
  id: string;
  kind: PaymentKind | string;
  amount_minor: number;
  currency: string;
  status: 'REPORTED' | 'CONFIRMED' | 'REJECTED' | 'VOIDED' | string;
  verification?: 'PROVIDER_VERIFIED' | 'VENDOR_CONFIRMED' | string | null;
  source: 'BUYER' | 'VENDOR' | 'PROVIDER' | string;
  reference?: string | null;
  note?: string | null;
  reported_at?: string | null;
  decided_at?: string | null;
  decision_reason?: string | null;
  created_at: string;
}

export interface MarketplacePaymentTerms {
  tier_price_minor?: number | null;
  deposit_per_unit_minor?: number | null;
  deposit_refundable?: boolean | null;
  cancellation_terms?: string | null;
  balance_due_mode?: string | null;
  balance_due_days?: number | null;
  expected_release_at?: string | null;
}

export interface MarketplaceTracking {
  carrier?: string | null;
  tracking_code?: string | null;
  tracking_url?: string | null;
  shipped_at?: string | null;
}

export interface VendorOrderItem {
  product_id: string;
  quantity: number;
  price?: number | null;
  currency?: string | null;
}

/** The order as the vendor sees it, with the payment extension (all optional on older backends). */
export interface VendorOrderDetail {
  id: string;
  buyer_id: string;
  vendor_id: string;
  status: string;
  items?: VendorOrderItem[] | null;
  total_amount?: number | null;
  currency?: string | null;
  shipping_address?: string | null;
  notes?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  order_number?: string | null;
  order_type?: string | null;
  payment_method?: PaymentMethod | string | null;
  payment_status?: PaymentStatus | string | null;
  fulfillment_status?: string | null;
  amount_paid_minor?: number | null;
  outstanding_minor?: number | null;
  order_kind?: 'STANDARD' | 'PRE_ORDER' | string | null;
  price_tier?: string | null;
  preorder_product_id?: string | null;
  deposit_due_minor?: number | null;
  balance_due_at?: string | null;
  preorder_converted_at?: string | null;
  payment_terms?: MarketplacePaymentTerms | null;
  pending_payment_reports?: number | null;
  tracking?: MarketplaceTracking | null;
  cancellation_reason?: string | null;
  payments?: MarketplaceOrderPayment[] | null;
  payment_links?: MarketplacePaymentLink[] | null;
  payment_instructions?: string | null;
  pay_on_delivery_note?: string | null;
}

export interface VendorOrderResponse {
  success: boolean;
  message?: string | null;
  order?: VendorOrderDetail | null;
}

export interface GetVendorOrderResponse {
  getMarketplaceOrder: VendorOrderResponse;
}

// ---- inputs -------------------------------------------------------------

export interface UpdateVendorPaymentSettingsInput {
  accept_platform: boolean;
  accept_payment_link: boolean;
  accept_pay_on_delivery: boolean;
  accept_arrange_with_vendor: boolean;
  instructions?: string | null;
  pay_on_delivery_note?: string | null;
}

export interface AddPaymentLinkInput {
  scope: 'STORE' | 'PRODUCT' | 'ORDER';
  product_id?: string;
  order_id?: string;
  kind: PaymentLinkKind;
  purpose?: PaymentLinkPurpose;
  label: string;
  url: string;
  amount_minor?: number;
}

export interface PreorderTierInput {
  enabled: boolean;
  price_minor?: number | null;
  starts_at?: string | null;
  ends_at?: string | null;
  quantity_limit?: number | null;
}

export interface UpsertProductPreorderInput {
  product_id: string;
  stage: 'ANNOUNCED' | 'PRE_ORDER';
  expected_release_at?: string | null;
  early_access: PreorderTierInput;
  early_access_waitlist_only?: boolean;
  deposit: PreorderTierInput;
  deposit_mode?: 'FIXED' | 'PERCENT' | null;
  deposit_fixed_minor?: number | null;
  deposit_percent?: number | null;
  balance_due_mode: 'FIXED_DATE' | 'DAYS_AFTER_LAUNCH';
  balance_due_at?: string | null;
  balance_due_days?: number | null;
  deposit_refundable: boolean;
  cancellation_terms?: string | null;
  notify_customers?: boolean;
}

export interface RecordOrderPaymentInput {
  order_id: string;
  amount_minor: number;
  kind: PaymentKind;
  reference?: string;
  note?: string;
  idempotency_key: string;
}

// ---- response wrappers ----------------------------------------------------

export interface MyVendorPaymentSettingsResponse {
  myVendorPaymentSettings: VendorPaymentSettings | null;
}
export interface UpdateMyVendorPaymentSettingsResponse {
  updateMyVendorPaymentSettings: VendorPaymentSettings;
}
export interface AddMarketplacePaymentLinkResponse {
  addMarketplacePaymentLink: MarketplacePaymentLink;
}
export interface RemoveMarketplacePaymentLinkResponse {
  removeMarketplacePaymentLink: boolean;
}
export interface ProductPreorderQueryResponse {
  productPreorder: ProductPreorderResponse;
}
export interface UpsertProductPreorderResponse {
  upsertProductPreorder: ProductPreorderResponse;
}
export interface SetProductSaleStageResponse {
  setProductSaleStage: ProductPreorderResponse;
}
export interface RemoveProductPreorderResponse {
  removeProductPreorder: boolean;
}
export interface MyPreorderDashboardResponse {
  myPreorderDashboard: PreorderProductSummary[];
}
