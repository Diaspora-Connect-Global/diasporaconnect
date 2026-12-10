import { gql } from '@apollo/client';

/**
 * Vendor side of flexible payments + pre-orders (marketplace GraphQL contract, section 11 of
 * docs/marketplace/flexible-payments-preorders.md). The gateway resolves the vendor from the
 * JWT, so no document takes a vendor id. Money is integer minor units (Float).
 */

const LINK_FIELDS = `
  id
  scope
  product_id
  order_id
  kind
  purpose
  label
  url
  host
  amount_minor
  currency
  created_at
`;

const TIER_FIELDS = `
  enabled
  price_minor
  starts_at
  ends_at
  quantity_limit
  units_taken
  units_left
  availability
`;

const PREORDER_FIELDS = `
  product_id
  stage
  currency
  expected_release_at
  early_access { ${TIER_FIELDS} }
  early_access_waitlist_only
  deposit { ${TIER_FIELDS} }
  deposit_mode
  deposit_fixed_minor
  deposit_percent
  deposit_per_unit_minor
  balance_due_mode
  balance_due_at
  balance_due_days
  deposit_refundable
  cancellation_terms
  announced_at
  preorder_opened_at
  launched_at
  retail_price_minor
  payment_methods
  product_links { ${LINK_FIELDS} }
  waitlist_count
  updated_at
`;

const SETTINGS_FIELDS = `
  accept_platform
  accept_payment_link
  accept_pay_on_delivery
  accept_arrange_with_vendor
  instructions
  pay_on_delivery_note
  store_links { ${LINK_FIELDS} }
  updated_at
`;

/** Every field of an order the vendor workspace shows, payment extension included. */
export const VENDOR_ORDER_FIELDS = `
  id
  buyer_id
  vendor_id
  status
  items { product_id quantity price currency }
  total_amount
  currency
  shipping_address
  notes
  created_at
  updated_at
  order_number
  order_type
  payment_method
  payment_status
  fulfillment_status
  amount_paid_minor
  outstanding_minor
  order_kind
  price_tier
  preorder_product_id
  deposit_due_minor
  balance_due_at
  preorder_converted_at
  payment_terms {
    tier_price_minor
    deposit_per_unit_minor
    deposit_refundable
    cancellation_terms
    balance_due_mode
    balance_due_days
    expected_release_at
  }
  pending_payment_reports
  tracking { carrier tracking_code tracking_url shipped_at }
  cancellation_reason
  payments {
    id
    kind
    amount_minor
    currency
    status
    verification
    source
    reference
    note
    reported_at
    decided_at
    decision_reason
    created_at
  }
  payment_links { ${LINK_FIELDS} }
  payment_instructions
  pay_on_delivery_note
`;

const ORDER_RESPONSE = `success message order { ${VENDOR_ORDER_FIELDS} }`;

// ---- payment settings -------------------------------------------------------

export const MY_VENDOR_PAYMENT_SETTINGS = gql`
  query MyVendorPaymentSettings {
    myVendorPaymentSettings { ${SETTINGS_FIELDS} }
  }
`;

export const UPDATE_MY_VENDOR_PAYMENT_SETTINGS = gql`
  mutation UpdateMyVendorPaymentSettings($input: UpdateVendorPaymentSettingsInput!) {
    updateMyVendorPaymentSettings(input: $input) { ${SETTINGS_FIELDS} }
  }
`;

export const ADD_MARKETPLACE_PAYMENT_LINK = gql`
  mutation AddMarketplacePaymentLink($input: AddPaymentLinkInput!) {
    addMarketplacePaymentLink(input: $input) { ${LINK_FIELDS} }
  }
`;

export const REMOVE_MARKETPLACE_PAYMENT_LINK = gql`
  mutation RemoveMarketplacePaymentLink($link_id: ID!) {
    removeMarketplacePaymentLink(link_id: $link_id)
  }
`;

// ---- pre-orders -------------------------------------------------------------

export const PRODUCT_PREORDER = gql`
  query ProductPreorder($product_id: ID!) {
    productPreorder(product_id: $product_id) {
      success
      message
      preorder { ${PREORDER_FIELDS} }
    }
  }
`;

export const UPSERT_PRODUCT_PREORDER = gql`
  mutation UpsertProductPreorder($input: UpsertProductPreorderInput!) {
    upsertProductPreorder(input: $input) {
      success
      message
      preorder { ${PREORDER_FIELDS} }
    }
  }
`;

export const SET_PRODUCT_SALE_STAGE = gql`
  mutation SetProductSaleStage($product_id: ID!, $stage: String!) {
    setProductSaleStage(product_id: $product_id, stage: $stage) {
      success
      message
      preorder { ${PREORDER_FIELDS} }
    }
  }
`;

export const REMOVE_PRODUCT_PREORDER = gql`
  mutation RemoveProductPreorder($product_id: ID!) {
    removeProductPreorder(product_id: $product_id)
  }
`;

/** One query for the whole dashboard: counts only, never who is on a waitlist. */
export const MY_PREORDER_DASHBOARD = gql`
  query MyPreorderDashboard {
    myPreorderDashboard {
      preorder { ${PREORDER_FIELDS} }
      product_title
      product_thumbnail_url
      waitlist_count
      early_access_orders
      early_access_units
      deposit_orders
      deposit_units
      deposits_paid
      outstanding_minor
      completed_purchases
      retail_orders
      notifications { kind recipient_count status created_at }
    }
  }
`;

// ---- order detail and payment actions ----------------------------------------------

export const GET_VENDOR_ORDER = gql`
  query GetVendorOrder($order_id: ID!) {
    getMarketplaceOrder(order_id: $order_id) { ${ORDER_RESPONSE} }
  }
`;

export const RECORD_ORDER_PAYMENT = gql`
  mutation RecordOrderPayment($input: RecordOrderPaymentInput!) {
    recordOrderPayment(input: $input) { ${ORDER_RESPONSE} }
  }
`;

export const CONFIRM_ORDER_PAYMENT = gql`
  mutation ConfirmOrderPayment($order_id: ID!, $payment_id: ID!) {
    confirmOrderPayment(order_id: $order_id, payment_id: $payment_id) { ${ORDER_RESPONSE} }
  }
`;

export const REJECT_ORDER_PAYMENT = gql`
  mutation RejectOrderPayment($order_id: ID!, $payment_id: ID!, $reason: String!) {
    rejectOrderPayment(order_id: $order_id, payment_id: $payment_id, reason: $reason) { ${ORDER_RESPONSE} }
  }
`;

export const VOID_ORDER_PAYMENT = gql`
  mutation VoidOrderPayment($order_id: ID!, $payment_id: ID!, $reason: String!) {
    voidOrderPayment(order_id: $order_id, payment_id: $payment_id, reason: $reason) { ${ORDER_RESPONSE} }
  }
`;

export const MARK_ORDER_REFUNDED = gql`
  mutation MarkOrderRefunded($order_id: ID!, $note: String) {
    markOrderRefunded(order_id: $order_id, note: $note) { ${ORDER_RESPONSE} }
  }
`;

export const MARK_ORDER_PROCESSING = gql`
  mutation MarkOrderProcessing($order_id: ID!) {
    markOrderProcessing(order_id: $order_id) { ${ORDER_RESPONSE} }
  }
`;

export const MARK_ORDER_SHIPPED = gql`
  mutation MarkOrderShipped($order_id: ID!, $carrier: String, $tracking_code: String, $tracking_url: String) {
    markOrderShipped(order_id: $order_id, carrier: $carrier, tracking_code: $tracking_code, tracking_url: $tracking_url) { ${ORDER_RESPONSE} }
  }
`;

/** Attach a payment/invoice link to one order (AddPaymentLinkInput with scope ORDER). */
export const ADD_ORDER_PAYMENT_LINK = ADD_MARKETPLACE_PAYMENT_LINK;
