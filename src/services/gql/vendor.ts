/**
 * Vendor Service GraphQL operations.
 * All operations go through the API Gateway. Auth: Bearer JWT required for protected ops.
 * @see docs / Vendor Service Frontend Integration Guide
 */

import { gql } from '@apollo/client';

export type {
  VendorDTO,
  VendorDashboardDTO,
  VendorEligibilityDTO,
  VendorProduct,
  VendorServicePackage,
  VendorOrder,
  ProductListPaginatedDTO,
  ServicePackageListPaginatedDTO,
  VendorOrderListPaginatedDTO,
  UploadUrlDTO,
  VendorStatus,
  VendorType,
  ServicePackageStatus,
  ProductStatus,
  ProductType,
  OrderStatus,
  CapabilityType,
  PayoutProvider,
  KycStatus,
  VendorUploadFileType,
} from './types/vendor';

// ============================================================================
// QUERIES
// ============================================================================

/** Public vendor profile. Auth: No. */
export const GET_VENDOR = gql`
  query GetVendor($vendorId: String!) {
    getVendor(vendorId: $vendorId) {
      id
      displayName
      description
      type
      status
      logoUrl
      rating
      completedOrders
      capabilities {
        type
        enabled
      }
      createdAt
      ownerTrustScore
      ownerTrustTier
    }
  }
`;

/** Vendor by userId. Auth: Yes. */
export const GET_VENDOR_BY_USER_ID = gql`
  query GetVendorByUserId($userId: String!) {
    getVendorByUserId(userId: $userId) {
      id
      displayName
      status
      ownerTrustScore
      ownerTrustTier
    }
  }
`;

/** Current user's vendor profile. Auth: Yes. Returns null if no vendor yet. */
export const GET_MY_VENDOR = gql`
  query GetMyVendor {
    getMyVendor {
      id
      userId
      displayName
      description
      type
      status
      logoUrl
      rating
      completedOrders
      capabilities { type enabled }
      payoutAccounts {
        id
        provider
        currency
        isDefault
        isVerified
        createdAt
        verifiedAt
      }
      createdAt
      updatedAt
      ownerTrustScore
      ownerTrustTier
    }
  }
`;

/** Vendor dashboard / sales analytics. Auth: Yes. vendorId optional (omit for own dashboard). */
export const GET_VENDOR_DASHBOARD = gql`
  query GetVendorDashboard($vendorId: String) {
    getVendorDashboard(vendorId: $vendorId) {
      id
      userId
      displayName
      totalSales
      totalEarnings
      averageRating
      totalRatings
      completedOrders
      status
    }
  }
`;

/**
 * The caller's order figures from marketplace-service: orders in progress and
 * completed earnings per currency (integer minor units, never summed across
 * currencies). Kept apart from GET_VENDOR_DASHBOARD so a gateway that predates
 * these fields only fails this query, never the dashboard.
 */
export const GET_VENDOR_EARNINGS = gql`
  query GetVendorEarnings {
    getVendorDashboard {
      id
      openOrders
      earningsByCurrency {
        currency
        amountMinor
      }
    }
  }
`;

/** Compliance / eligibility (canSell, canReceivePayout). Auth: Yes. */
export const GET_VENDOR_ELIGIBILITY = gql`
  query GetVendorEligibility($vendorId: String) {
    getVendorEligibility(vendorId: $vendorId) {
      vendorId
      canSell
      canReceivePayout
      isCompliant
      status
      payoutAccountCount
      verifiedPayoutAccounts
      activeSuspensionCount
    }
  }
`;

/** Paginated vendor products. Auth: Yes. Omit vendorId for authenticated vendor. */
export const LIST_VENDOR_PRODUCTS = gql`
  query ListVendorProducts(
    $vendorId: String
    $status: String
    $limit: Int
    $offset: Int
  ) {
    listVendorProducts(
      vendorId: $vendorId
      status: $status
      limit: $limit
      offset: $offset
    ) {
      totalCount
      items {
        id
        vendorId
        title
        description
        price
        currency
        inventoryCount
        productType
        status
        shippingProfileId
        downloadUrl
        images
        tags
        createdAt
        updatedAt
      }
    }
  }
`;

/** Paginated vendor service packages. Auth: Yes. */
export const LIST_VENDOR_SERVICE_PACKAGES = gql`
  query ListVendorServicePackages(
    $vendorId: String
    $status: String
    $limit: Int
    $offset: Int
  ) {
    listVendorServicePackages(
      vendorId: $vendorId
      status: $status
      limit: $limit
      offset: $offset
    ) {
      totalCount
      items {
        id
        vendorId
        title
        description
        basePrice
        currency
        estimatedDuration
        status
        benefits
        milestones {
          id
          title
          description
          percentageOfTotal
          estimatedDays
          deliverables
          order
        }
        createdAt
        updatedAt
      }
    }
  }
`;

/** Paginated vendor orders. Auth: Yes. */
export const LIST_VENDOR_ORDERS = gql`
  query ListVendorOrders(
    $vendorId: String
    $status: String
    $paymentStatus: String
    $limit: Int
    $offset: Int
  ) {
    listVendorOrders(
      vendorId: $vendorId
      status: $status
      paymentStatus: $paymentStatus
      limit: $limit
      offset: $offset
    ) {
      totalCount
      items {
        id
        vendorId
        buyerId
        status
        totalAmount
        currency
        createdAt
        updatedAt
        paymentMethod
        paymentStatus
        pendingPaymentReports
      }
    }
  }
`;

/** Payment module: list current user's payout accounts. Auth: Yes. */
export const MY_PAYOUT_ACCOUNTS = gql`
  query MyPayoutAccounts {
    myPayoutAccounts {
      success
      payout_accounts {
        id
        provider
        account_type
        currency
        account_identifier
        is_primary
        is_verified
        account_holder_name
      }
    }
  }
`;

// ============================================================================
// MUTATIONS
// ============================================================================

/** Create vendor profile. Auth: Yes. Returns vendorId. */
export const CREATE_VENDOR = gql`
  mutation CreateVendor(
    $vendorType: String!
    $displayName: String!
    $description: String!
    $offering: VendorOffering
  ) {
    createVendor(
      vendorType: $vendorType
      displayName: $displayName
      description: $description
      offering: $offering
    )
  }
`;

/** Get signed upload URL. Auth: Yes. fileType: "logo" | "product-image" | "document". */
export const REQUEST_VENDOR_UPLOAD_URL = gql`
  mutation RequestVendorUploadUrl(
    $vendorId: String!
    $fileName: String!
    $contentType: String!
    $fileType: String!
  ) {
    requestVendorUploadUrl(
      vendorId: $vendorId
      fileName: $fileName
      contentType: $contentType
      fileType: $fileType
    ) {
      uploadUrl
      readUrl
      objectKey
    }
  }
`;

// Backward-compatible alias for older callers.
export const REQUEST_UPLOAD_URL = REQUEST_VENDOR_UPLOAD_URL;

/** Create product (status DRAFT). Auth: Yes. productType: "PHYSICAL" | "DIGITAL". Returns productId. */
export const CREATE_PRODUCT = gql`
  mutation CreateProduct(
    $vendorId: String!
    $title: String!
    $description: String!
    $price: Int!
    $currency: String!
    $inventoryCount: Int!
    $productType: String!
    $shippingProfileId: String
    $downloadUrl: String
    $images: [String!]
    $tags: [String!]
  ) {
    createProduct(
      vendorId: $vendorId
      title: $title
      description: $description
      price: $price
      currency: $currency
      inventoryCount: $inventoryCount
      productType: $productType
      shippingProfileId: $shippingProfileId
      downloadUrl: $downloadUrl
      images: $images
      tags: $tags
    )
  }
`;

/** Update product. Auth: Yes. images/tags replace existing arrays. */
export const UPDATE_PRODUCT = gql`
  mutation UpdateProduct(
    $productId: String!
    $title: String!
    $description: String!
    $price: Int!
    $inventoryCount: Int!
    $images: [String!]
    $tags: [String!]
  ) {
    updateProduct(
      productId: $productId
      title: $title
      description: $description
      price: $price
      inventoryCount: $inventoryCount
      images: $images
      tags: $tags
    )
  }
`;

/** Publish product (DRAFT → PUBLISHED). Auth: Yes. */
export const PUBLISH_PRODUCT = gql`
  mutation PublishProduct($productId: String!) {
    publishProduct(productId: $productId)
  }
`;

/** Hard delete product. Auth: Yes. */
export const DELETE_PRODUCT = gql`
  mutation DeleteProduct($productId: String!) {
    deleteProduct(productId: $productId)
  }
`;

/** Create service package (status DRAFT). Auth: Yes. estimatedDuration in days. Returns packageId. */
export const CREATE_SERVICE_PACKAGE = gql`
  mutation CreateServicePackage(
    $vendorId: String!
    $title: String!
    $description: String!
    $basePrice: Int!
    $currency: String!
    $estimatedDuration: Int!
    $benefits: [String!]
  ) {
    createServicePackage(
      vendorId: $vendorId
      title: $title
      description: $description
      basePrice: $basePrice
      currency: $currency
      estimatedDuration: $estimatedDuration
      benefits: $benefits
    )
  }
`;

/** Add milestone to service package. Auth: Yes. percentageOfTotal e.g. 50.0, order 1-based. Returns milestoneId. */
export const ADD_MILESTONE = gql`
  mutation AddMilestone(
    $packageId: String!
    $title: String!
    $description: String!
    $percentageOfTotal: Float!
    $estimatedDays: Float!
    $deliverables: [String!]!
    $order: Float!
  ) {
    addMilestone(
      packageId: $packageId
      title: $title
      description: $description
      percentageOfTotal: $percentageOfTotal
      estimatedDays: $estimatedDays
      deliverables: $deliverables
      order: $order
    )
  }
`;

/** Publish service package. Auth: Yes. */
export const PUBLISH_SERVICE_PACKAGE = gql`
  mutation PublishServicePackage($packageId: String!) {
    publishServicePackage(packageId: $packageId)
  }
`;

/** Request payout. Auth: Yes. Requires canReceivePayout from getVendorEligibility. Returns payoutId. */
export const REQUEST_PAYOUT = gql`
  mutation RequestPayout(
    $vendorId: String!
    $amount: Int!
    $currency: String!
  ) {
    requestPayout(vendorId: $vendorId, amount: $amount, currency: $currency)
  }
`;

/** Payment module: add payout account. Auth: Yes. */
export const CREATE_PAYOUT_ACCOUNT = gql`
  mutation CreatePayoutAccount($input: CreatePayoutAccountInput!) {
    createPayoutAccount(input: $input) {
      success
      message
      payout_account {
        id
        provider
        account_type
        account_identifier
        is_primary
      }
    }
  }
`;

/** Payment module: set primary payout account. Auth: Yes. */
export const SET_PRIMARY_PAYOUT_ACCOUNT = gql`
  mutation SetPrimaryPayoutAccount($payout_account_id: ID!) {
    setPrimaryPayoutAccount(payout_account_id: $payout_account_id) {
      success
      message
      payout_account {
        id
        provider
        account_type
        is_primary
      }
    }
  }
`;

/** Suspend vendor. Auth: Yes (admin). */
export const SUSPEND_VENDOR = gql`
  mutation SuspendVendor($vendorId: String!, $reason: String!) {
    suspendVendor(vendorId: $vendorId, reason: $reason)
  }
`;

/** Reinstate vendor. Auth: Yes (admin). */
export const REINSTATE_VENDOR = gql`
  mutation ReinstateVendor($vendorId: String!) {
    reinstateVendor(vendorId: $vendorId)
  }
`;
