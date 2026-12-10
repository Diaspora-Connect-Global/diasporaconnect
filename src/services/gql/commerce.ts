/**
 * Flexible payments + pre-orders, buyer side. Contract: backend
 * docs/marketplace/flexible-payments-preorders.md section 11. These fields are not on the
 * live API until the backend ships; this web change is released together with it.
 */
import { gql } from '@apollo/client';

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

/** The order fields every buyer list/detail row reads. No ids beyond the order's own. */
const ORDER_LIST_FIELDS = `
  id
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
  tracking { carrier tracking_code tracking_url shipped_at }
  cancellation_reason
`;

const ORDER_DETAIL_FIELDS = `
  ${ORDER_LIST_FIELDS}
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

export const PRODUCT_PREORDER = gql`
  query ProductPreorder($product_id: ID!) {
    productPreorder(product_id: $product_id) {
      success
      message
      preorder {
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
        launched_at
        retail_price_minor
        payment_methods
        product_links { ${LINK_FIELDS} }
        viewer_on_waitlist
        viewer_preorder_id
      }
    }
  }
`;

export const VENDOR_PAYMENT_OPTIONS = gql`
  query VendorPaymentOptions($vendor_id: ID!) {
    vendorPaymentOptions(vendor_id: $vendor_id) {
      vendor_id
      methods
      instructions
      pay_on_delivery_note
      store_links { ${LINK_FIELDS} }
    }
  }
`;

export const JOIN_PRODUCT_WAITLIST = gql`
  mutation JoinProductWaitlist($product_id: ID!) {
    joinProductWaitlist(product_id: $product_id) {
      success
      message
      on_waitlist
    }
  }
`;

export const LEAVE_PRODUCT_WAITLIST = gql`
  mutation LeaveProductWaitlist($product_id: ID!) {
    leaveProductWaitlist(product_id: $product_id) {
      success
      message
      on_waitlist
    }
  }
`;

export const CREATE_PRE_ORDER = gql`
  mutation CreatePreOrder($input: CreatePreOrderInput!) {
    createPreOrder(input: $input) {
      success
      message
      order { ${ORDER_DETAIL_FIELDS} }
    }
  }
`;

export const REPORT_ORDER_PAYMENT = gql`
  mutation ReportOrderPayment($input: ReportOrderPaymentInput!) {
    reportOrderPayment(input: $input) {
      success
      message
      order { ${ORDER_DETAIL_FIELDS} }
    }
  }
`;

/** The buyer's orders with the payment fields; adds the payment_status filter. */
export const MY_ORDERS_COMMERCE = gql`
  query MyOrdersCommerce($status: String, $payment_status: String, $page: Float = 1, $limit: Float = 20) {
    myOrders(status: $status, payment_status: $payment_status, page: $page, limit: $limit) {
      success
      orders { ${ORDER_LIST_FIELDS} }
      total
      page
      limit
    }
  }
`;

export const GET_ORDER_COMMERCE = gql`
  query GetOrderCommerce($order_id: ID!) {
    getMarketplaceOrder(order_id: $order_id) {
      success
      message
      order { ${ORDER_DETAIL_FIELDS} }
    }
  }
`;

/** Same mutations as the platform flow, with the new inputs; only the answer differs. */
const PLACED_ORDER_FIELDS = `
  id
  order_number
  payment_method
  payment_status
  total_amount
  currency
  status
`;

export const CREATE_PRODUCT_ORDER_COMMERCE = gql`
  mutation CreateProductOrderCommerce($input: CreateProductOrderInput!) {
    createProductOrder(input: $input) {
      success
      message
      order { ${PLACED_ORDER_FIELDS} }
    }
  }
`;

export const CREATE_SERVICE_ORDER_COMMERCE = gql`
  mutation CreateServiceOrderCommerce($input: CreateServiceOrderInput!) {
    createServiceOrder(input: $input) {
      success
      message
      order { ${PLACED_ORDER_FIELDS} }
    }
  }
`;
