import { gql } from '@apollo/client';

/**
 * Count-only reads for the More page's "Your stuff" rows: a page of one item, only
 * `total`, so deciding whether a row shows never downloads the list itself.
 */

/** Saved posts and saved opportunities (saved events come with USER_EVENTS). */
export const MORE_SAVED_COUNTS = gql`
  query MoreSavedCounts {
    savedPosts(limit: 1, offset: 0) {
      total
    }
    getSavedOpportunities(limit: 1, offset: 0) {
      total
    }
  }
`;

/** Paid orders the seller has not started on yet (the vendor is resolved from the session). */
export const MORE_SHOP_NEW_ORDERS = gql`
  query MoreShopNewOrders {
    listVendorOrders(status: "PAID", limit: 1, offset: 0) {
      totalCount
    }
  }
`;

/** The viewer's purchases the seller marked delivered: the buyer's turn to confirm. */
export const MORE_ORDERS_TO_CONFIRM = gql`
  query MoreOrdersToConfirm {
    myOrders(status: "DELIVERED", page: 1, limit: 1) {
      total
    }
  }
`;

export interface MoreSavedCountsData {
  savedPosts?: { total?: number | null } | null;
  getSavedOpportunities?: { total?: number | null } | null;
}

export interface MoreShopNewOrdersData {
  listVendorOrders?: { totalCount?: number | null } | null;
}

export interface MoreOrdersToConfirmData {
  myOrders?: { total?: number | null } | null;
}
