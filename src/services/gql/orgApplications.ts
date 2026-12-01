import { gql } from '@apollo/client';

/**
 * Community / association onboarding applications (contract v1, section 7).
 * v2: every operation requires sign-in (the caller must be the applicant).
 * Every operation is sent with `context: { silentErrors: true }` — the screens show their own,
 * translated message per `extensions.code`.
 */

export type OrgKind = 'COMMUNITY' | 'ASSOCIATION';
export type OrgApplicationStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'CHANGES_REQUESTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'WITHDRAWN'
  | 'SPAM';
export type OrgDocumentType = 'REGISTRATION_CERTIFICATE' | 'CONSTITUTION' | 'OFFICIAL_LETTER' | 'OTHER';

export interface OrgApplicationDocument {
  documentRef: string;
  docType: OrgDocumentType;
  filename: string;
  uploadedAt: string;
}

export interface OrgCreatedEntity {
  kind: OrgKind;
  /** Routing only (/community/:id). Never rendered. */
  id: string;
  name: string;
}

export interface OrgApplicationStatusView {
  reference: string;
  kind: OrgKind;
  status: OrgApplicationStatus;
  name: string;
  country: string;
  city?: string | null;
  description: string;
  publicLink?: string | null;
  contactName: string;
  contactRole: string;
  contactPhone?: string | null;
  contactEmail: string;
  requestVerifiedBadge: boolean;
  submittedAt?: string | null;
  decidedAt?: string | null;
  decisionNote?: string | null;
  documents: OrgApplicationDocument[];
  createdEntity?: OrgCreatedEntity | null;
  verifiedBadgeGranted: boolean;
  canEdit: boolean;
  canWithdraw: boolean;
  canUploadDocuments: boolean;
}

export interface OrgApplicationSubmitResult {
  reference: string;
  status: OrgApplicationStatus;
}

export interface OrgDocumentUploadTicket {
  documentRef: string;
  uploadUrl: string;
  requiredHeaders: Array<{ name: string; value: string }>;
  expiresAt: string;
}

export interface SubmitOrgApplicationInput {
  kind: OrgKind;
  name: string;
  country: string;
  city?: string | null;
  description: string;
  publicLink?: string | null;
  contactName: string;
  contactRole: string;
  contactPhone?: string | null;
  requestVerifiedBadge?: boolean;
  privacyNoticeAccepted: boolean;
  formToken: string;
  /** Honeypot: must stay empty. */
  website?: string | null;
}

export interface UpdateOrgApplicationInput {
  name?: string;
  country?: string;
  city?: string | null;
  description?: string;
  publicLink?: string | null;
  contactName?: string;
  contactRole?: string;
  contactPhone?: string | null;
  requestVerifiedBadge?: boolean;
}

const VIEW_FIELDS = `
  reference
  kind
  status
  name
  country
  city
  description
  publicLink
  contactName
  contactRole
  contactPhone
  contactEmail
  requestVerifiedBadge
  submittedAt
  decidedAt
  decisionNote
  documents {
    documentRef
    docType
    filename
    uploadedAt
  }
  createdEntity {
    kind
    id
    name
  }
  verifiedBadgeGranted
  canEdit
  canWithdraw
  canUploadDocuments
`;

export const ORG_APPLICATION_FORM_TOKEN = gql`
  query OrgApplicationFormToken {
    orgApplicationFormToken
  }
`;

export const ORG_APPLICATION_STATUS = gql`
  query OrgApplicationStatus($reference: String!) {
    orgApplicationStatus(reference: $reference) {
      ${VIEW_FIELDS}
    }
  }
`;

export const MY_ORG_APPLICATIONS = gql`
  query MyOrgApplications {
    myOrgApplications {
      ${VIEW_FIELDS}
    }
  }
`;

export const SUBMIT_ORG_APPLICATION = gql`
  mutation SubmitOrgApplication($input: SubmitOrgApplicationInput!) {
    submitOrgApplication(input: $input) {
      reference
      status
    }
  }
`;

export const UPDATE_ORG_APPLICATION = gql`
  mutation UpdateOrgApplication($reference: String!, $input: UpdateOrgApplicationInput!) {
    updateOrgApplication(reference: $reference, input: $input) {
      ${VIEW_FIELDS}
    }
  }
`;

export const WITHDRAW_ORG_APPLICATION = gql`
  mutation WithdrawOrgApplication($reference: String!, $deleteData: Boolean) {
    withdrawOrgApplication(reference: $reference, deleteData: $deleteData)
  }
`;

export const REQUEST_ORG_APPLICATION_DOCUMENT_UPLOAD = gql`
  mutation RequestOrgApplicationDocumentUpload(
    $reference: String!
    $docType: OrgDocumentType!
    $filename: String!
    $mime: String!
    $sizeBytes: Int!
  ) {
    requestOrgApplicationDocumentUpload(
      reference: $reference
      docType: $docType
      filename: $filename
      mime: $mime
      sizeBytes: $sizeBytes
    ) {
      documentRef
      uploadUrl
      requiredHeaders {
        name
        value
      }
      expiresAt
    }
  }
`;

export const CONFIRM_ORG_APPLICATION_DOCUMENT = gql`
  mutation ConfirmOrgApplicationDocument($reference: String!, $documentRef: String!) {
    confirmOrgApplicationDocument(reference: $reference, documentRef: $documentRef) {
      documentRef
      docType
      filename
      uploadedAt
    }
  }
`;

export const REMOVE_ORG_APPLICATION_DOCUMENT = gql`
  mutation RemoveOrgApplicationDocument($reference: String!, $documentRef: String!) {
    removeOrgApplicationDocument(reference: $reference, documentRef: $documentRef)
  }
`;
