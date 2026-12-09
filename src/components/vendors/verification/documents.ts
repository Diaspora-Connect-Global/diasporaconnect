import type { VendorDocumentStatus, VendorDocumentType, VendorVerificationStatus } from '@/services/gql/vendorVerification';

/** The four document types, in the order the server returns them. */
export const DOCUMENT_TYPES: readonly VendorDocumentType[] = ['GOVERNMENT_ID', 'PROOF_OF_ADDRESS', 'BUSINESS_REGISTRATION', 'TAX_ID'];

export const ALLOWED_CONTENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

/** Client-side pre-check, mirroring the server's rule ("Upload a PDF, JPG or PNG up to 10 MB."). */
export function documentFileProblem(file: { type: string; size: number }): 'type' | 'size' | null {
  if (!(ALLOWED_CONTENT_TYPES as readonly string[]).includes(file.type)) return 'type';
  if (file.size < 1 || file.size > MAX_DOCUMENT_BYTES) return 'size';
  return null;
}

/** The documents a vendor can act on: nothing sent yet, or sent and refused. */
export const canUpload = (status: VendorDocumentStatus) => status === 'NOT_SUBMITTED' || status === 'REJECTED';

export const DOC_KEY: Record<VendorDocumentType, string> = {
  GOVERNMENT_ID: 'governmentId',
  PROOF_OF_ADDRESS: 'proofOfAddress',
  BUSINESS_REGISTRATION: 'businessRegistration',
  TAX_ID: 'taxId',
};

export const DOC_STATUS_KEY: Record<VendorDocumentStatus, string> = {
  NOT_SUBMITTED: 'notSubmitted',
  IN_REVIEW: 'inReview',
  APPROVED: 'approved',
  REJECTED: 'rejected',
};

export const OVERALL_KEY: Record<VendorVerificationStatus, string> = {
  NOT_STARTED: 'notStarted',
  IN_PROGRESS: 'inProgress',
  IN_REVIEW: 'inReview',
  ACTION_NEEDED: 'actionNeeded',
  VERIFIED: 'verified',
};
