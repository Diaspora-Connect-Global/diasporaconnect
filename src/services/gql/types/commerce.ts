/**
 * Flexible payments + pre-orders: the buyer-side wire types.
 * Contract: backend docs/marketplace/flexible-payments-preorders.md section 11.
 * Money is integer minor units (Float on the wire); enum-like values are strings.
 */
import type { MarketplaceOrderType, OrderShippingDetails } from './marketplace';

export type CommercePaymentMethod = 'PLATFORM' | 'PAYMENT_LINK' | 'PAY_ON_DELIVERY' | 'ARRANGE_WITH_VENDOR';
export type OffPlatformMethod = Exclude<CommercePaymentMethod, 'PLATFORM'>;
export type PaymentStatus = 'UNPAID' | 'PENDING' | 'PARTIALLY_PAID' | 'PAID' | 'REFUNDED';
export type FulfilmentStatus = 'NOT_STARTED' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'COMPLETED' | 'CANCELLED' | 'DISPUTED';
export type PreorderStage = 'ANNOUNCED' | 'PRE_ORDER' | 'LAUNCHED';
export type PriceTier = 'EARLY_ACCESS' | 'DEPOSIT' | 'RETAIL';
export type TierAvailability =
  | 'OPEN'
  | 'NOT_STARTED'
  | 'ENDED'
  | 'SOLD_OUT'
  | 'WAITLIST_ONLY'
  | 'STAGE_CLOSED'
  | 'DISABLED';
export type OrderPaymentKind = 'FULL' | 'DEPOSIT' | 'BALANCE' | 'PARTIAL';
export type OrderPaymentRowStatus = 'REPORTED' | 'CONFIRMED' | 'REJECTED' | 'VOIDED';

export interface MarketplacePaymentLink {
  id: string;
  scope: string;
  product_id?: string | null;
  order_id?: string | null;
  kind: string;
  purpose: string;
  label: string;
  url: string;
  /** Hostname of `url`, for display. */
  host: string;
  amount_minor?: number | null;
  currency?: string | null;
  created_at: string;
}

export interface VendorPaymentOptions {
  vendor_id: string;
  /** Accepted methods, PLATFORM first. */
  methods: string[];
  instructions?: string | null;
  pay_on_delivery_note?: string | null;
  store_links: MarketplacePaymentLink[];
}

export interface PreorderTier {
  enabled: boolean;
  price_minor: number;
  starts_at?: string | null;
  ends_at?: string | null;
  quantity_limit?: number | null;
  units_taken: number;
  /** null when unlimited. */
  units_left?: number | null;
  availability: string;
}

export interface ProductPreorder {
  product_id: string;
  stage: string;
  currency: string;
  expected_release_at?: string | null;
  early_access: PreorderTier;
  early_access_waitlist_only: boolean;
  deposit: PreorderTier;
  deposit_mode?: string | null;
  deposit_fixed_minor?: number | null;
  deposit_percent?: number | null;
  deposit_per_unit_minor: number;
  balance_due_mode: string;
  balance_due_at?: string | null;
  balance_due_days?: number | null;
  deposit_refundable: boolean;
  cancellation_terms?: string | null;
  launched_at?: string | null;
  retail_price_minor: number;
  payment_methods: string[];
  product_links: MarketplacePaymentLink[];
  viewer_on_waitlist: boolean;
  viewer_preorder_id?: string | null;
}

export interface ProductPreorderResponse {
  success: boolean;
  message?: string | null;
  preorder?: ProductPreorder | null;
}

export interface WaitlistResult {
  success: boolean;
  message?: string | null;
  on_waitlist: boolean;
}

export interface OrderPayment {
  id: string;
  kind: string;
  amount_minor: number;
  currency: string;
  status: string;
  verification?: string | null;
  source: string;
  reference?: string | null;
  note?: string | null;
  reported_at?: string | null;
  decided_at?: string | null;
  decision_reason?: string | null;
  created_at: string;
}

export interface OrderPaymentTerms {
  tier_price_minor?: number | null;
  deposit_per_unit_minor?: number | null;
  deposit_refundable?: boolean | null;
  cancellation_terms?: string | null;
  balance_due_mode?: string | null;
  balance_due_days?: number | null;
  expected_release_at?: string | null;
}

export interface OrderTracking {
  carrier?: string | null;
  tracking_code?: string | null;
  tracking_url?: string | null;
  shipped_at?: string | null;
}

/** The existing order plus the new nullable fields. Older rows simply have them null. */
export type CommerceOrder = MarketplaceOrderType & {
  order_number?: string | null;
  order_type?: string | null;
  payment_method?: string | null;
  payment_status?: string | null;
  fulfillment_status?: string | null;
  amount_paid_minor?: number | null;
  outstanding_minor?: number | null;
  order_kind?: string | null;
  price_tier?: string | null;
  preorder_product_id?: string | null;
  deposit_due_minor?: number | null;
  balance_due_at?: string | null;
  preorder_converted_at?: string | null;
  payment_terms?: OrderPaymentTerms | null;
  tracking?: OrderTracking | null;
  cancellation_reason?: string | null;
  /** getMarketplaceOrder only. */
  payments?: OrderPayment[] | null;
  payment_links?: MarketplacePaymentLink[] | null;
  payment_instructions?: string | null;
  pay_on_delivery_note?: string | null;
};

export interface CommerceOrderResponse {
  success: boolean;
  message?: string | null;
  order?: CommerceOrder | null;
}

export interface CommerceOrderListResponse {
  success: boolean;
  orders: CommerceOrder[];
  total: number;
  page: number;
  limit: number;
}

export interface ProductPreorderData {
  productPreorder: ProductPreorderResponse;
}
export interface VendorPaymentOptionsData {
  vendorPaymentOptions: VendorPaymentOptions;
}
export interface JoinWaitlistData {
  joinProductWaitlist: WaitlistResult;
}
export interface LeaveWaitlistData {
  leaveProductWaitlist: WaitlistResult;
}
export interface CreatePreOrderData {
  createPreOrder: CommerceOrderResponse;
}
export interface ReportOrderPaymentData {
  reportOrderPayment: CommerceOrderResponse;
}
export interface CommerceMyOrdersData {
  myOrders: CommerceOrderListResponse;
}
export interface CommerceGetOrderData {
  getMarketplaceOrder: CommerceOrderResponse;
}
export interface CommerceCreateOrderData {
  createProductOrder?: CommerceOrderResponse;
  createServiceOrder?: CommerceOrderResponse;
}

export interface CreatePreOrderInput {
  product_id: string;
  quantity: number;
  tier: 'EARLY_ACCESS' | 'DEPOSIT';
  payment_method: OffPlatformMethod;
  shipping_details?: OrderShippingDetails;
  notes?: string;
  idempotency_key: string;
}

export interface ReportOrderPaymentInput {
  order_id: string;
  amount_minor: number;
  kind: OrderPaymentKind;
  reference?: string;
  note?: string;
  idempotency_key: string;
}

/** Added to the existing order inputs when an off-platform method is chosen. */
export interface OrderCommerceInputFields {
  payment_method?: OffPlatformMethod;
  idempotency_key?: string;
}
