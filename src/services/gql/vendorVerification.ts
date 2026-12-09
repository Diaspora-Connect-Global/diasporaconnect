/**
 * Vendor offering, verification documents and public business details.
 * Contract: vendor offering / documents / business details (2026-12-08).
 *
 * These live in their own queries, NOT inside GET_MY_VENDOR, on purpose: a
 * gateway that predates these fields rejects the whole document, and the
 * workspace must keep working (as a vendor who offers both) until it is
 * deployed. Reads use `context: { silentErrors: true }` at the call site so a
 * missing field never toasts on every page load; mutations show the server's
 * own message.
 */

import { gql } from '@apollo/client';

export type VendorOffering = 'PRODUCTS' | 'SERVICES' | 'BOTH';
export type VendorOfferingChangeStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export type VendorDocumentType = 'GOVERNMENT_ID' | 'PROOF_OF_ADDRESS' | 'BUSINESS_REGISTRATION' | 'TAX_ID';
export type VendorDocumentStatus = 'NOT_SUBMITTED' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED';
export type VendorVerificationStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'IN_REVIEW' | 'ACTION_NEEDED' | 'VERIFIED';

export interface VendorAddress {
  line1: string | null;
  line2: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
  /** ISO 3166-1 alpha-2. */
  country: string | null;
}

export type VendorVerifiedCheck = 'ID_VERIFIED' | 'ADDRESS_VERIFIED' | 'REGISTERED_BUSINESS';

/** The account holder behind a vendor, as buyers see them. */
export interface VendorOwnerPublic {
  displayName: string;
  username: string | null;
  avatarUrl: string | null;
}

export interface VendorOfferingChangeRequest {
  id: string;
  status: VendorOfferingChangeStatus;
  fromOffering: VendorOffering;
  toOffering: VendorOffering;
  reason: string | null;
  decisionNote: string | null;
  requestedAt: string;
  decidedAt: string | null;
}

export interface MyVendorBusiness {
  id: string;
  displayName: string;
  description: string | null;
  logoUrl: string | null;
  type: string;
  offering: VendorOffering;
  businessEmail: string | null;
  businessPhone: string | null;
  website: string | null;
  address: VendorAddress | null;
  pendingOfferingChange: VendorOfferingChangeRequest | null;
}

export interface VendorDocument {
  type: VendorDocumentType;
  status: VendorDocumentStatus;
  required: boolean;
  fileName: string | null;
  uploadedAt: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  attempt: number;
}

export interface VendorVerification {
  status: VendorVerificationStatus;
  documents: VendorDocument[];
}

export interface VendorDocumentUploadTicket {
  uploadUrl: string;
  uploadToken: string;
  expiresAt: string;
  headers: Array<{ name: string; value: string }>;
}

const BUSINESS_FIELDS = `
  id
  displayName
  description
  logoUrl
  type
  offering
  businessEmail
  businessPhone
  website
  address { line1 line2 city region postalCode country }
`;

const CHANGE_REQUEST_FIELDS = `
  id
  status
  fromOffering
  toOffering
  reason
  decisionNote
  requestedAt
  decidedAt
`;

/** The caller's offering, public business details and pending offering change. Auth: Yes. */
export const GET_MY_VENDOR_BUSINESS = gql`
  query GetMyVendorBusiness {
    getMyVendor {
      ${BUSINESS_FIELDS}
      pendingOfferingChange { ${CHANGE_REQUEST_FIELDS} }
    }
  }
`;

/** The caller's verification status and all four documents. Auth: Yes. */
export const GET_MY_VENDOR_VERIFICATION = gql`
  query MyVendorVerification {
    myVendorVerification {
      status
      documents {
        type
        status
        required
        fileName
        uploadedAt
        reviewedAt
        rejectionReason
        attempt
      }
    }
  }
`;

/** Public business details of a vendor (buyer-facing). Auth: No. */
export const GET_VENDOR_PUBLIC_DETAILS = gql`
  query GetVendorPublicDetails($vendorId: String!) {
    getVendor(vendorId: $vendorId) {
      id
      displayName
      description
      logoUrl
      businessEmail
      businessPhone
      website
      address { line1 line2 city region postalCode country }
      owner { displayName username avatarUrl }
      verifiedChecks
    }
  }
`;

export const UPDATE_MY_VENDOR_PROFILE = gql`
  mutation UpdateMyVendorProfile($input: UpdateVendorProfileInput!) {
    updateMyVendorProfile(input: $input) {
      ${BUSINESS_FIELDS}
    }
  }
`;

export const REQUEST_VENDOR_OFFERING_CHANGE = gql`
  mutation RequestVendorOfferingChange($offering: VendorOffering!, $reason: String) {
    requestVendorOfferingChange(offering: $offering, reason: $reason) {
      ${CHANGE_REQUEST_FIELDS}
    }
  }
`;

export const CANCEL_VENDOR_OFFERING_CHANGE = gql`
  mutation CancelVendorOfferingChange {
    cancelVendorOfferingChange
  }
`;

export const REQUEST_VENDOR_DOCUMENT_UPLOAD = gql`
  mutation RequestVendorDocumentUpload($input: VendorDocumentUploadInput!) {
    requestVendorDocumentUpload(input: $input) {
      uploadUrl
      uploadToken
      expiresAt
      headers { name value }
    }
  }
`;

export const SUBMIT_VENDOR_DOCUMENT = gql`
  mutation SubmitVendorDocument($type: VendorDocumentType!, $uploadToken: String!) {
    submitVendorDocument(type: $type, uploadToken: $uploadToken) {
      type
      status
      required
      fileName
      uploadedAt
      reviewedAt
      rejectionReason
      attempt
    }
  }
`;
