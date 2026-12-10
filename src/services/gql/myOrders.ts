import { gql } from '@apollo/client';

/**
 * Lean look-ups for the buyer's "My orders" page: an order carries only ids, so the
 * page resolves the first item's title and picture, and the seller's shop name.
 * Both resolvers are public (no FORBIDDEN path), and a failed look-up just leaves
 * the fallback text in place.
 */
export const ORDER_ITEM_PRODUCT = gql`
  query OrderItemProduct($product_id: ID!) {
    getProduct(product_id: $product_id) {
      success
      product {
        id
        title
        images
      }
    }
  }
`;

export type OrderItemProductData = {
  getProduct?: { success?: boolean | null; product?: { id: string; title?: string | null; images?: string[] | null } | null } | null;
};

export const ORDER_SELLER = gql`
  query OrderSeller($vendorId: String!) {
    getVendor(vendorId: $vendorId) {
      id
      displayName
    }
  }
`;

export type OrderSellerData = { getVendor?: { id: string; displayName?: string | null } | null };
