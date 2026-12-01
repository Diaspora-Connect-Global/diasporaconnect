import { gql } from '@apollo/client';

/**
 * Community / association onboarding applications (contract v1, section 7).
 * Public operations: they work signed-out and use the signed-in user when there is one.
 * Every operation is sent with `context: { silentErrors: true }` — the screens show their own,
 * translated message per `extensions.code`.
 */

export type OrgKind = 'COMMUNITY' | 'ASSOCIATION';
export type OrgApplicationStatus =
  | 'EMAIL_UNVERIFIED'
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
  contactEmailMasked: string;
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
  emailVerificationRequired: boolean;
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
  contactEmail: string;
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
  contactEmailMasked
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
  query OrgApplicationStatus($reference: String!, $token: String) {
    orgApplicationStatus(reference: $reference, token: $token) {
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
      emailVerificationRequired
    }
  }
`;

export const CONFIRM_ORG_APPLICATION_EMAIL = gql`
  mutation ConfirmOrgApplicationEmail($token: String!) {
    confirmOrgApplicationEmail(token: $token) {
      ${VIEW_FIELDS}
    }
  }
`;

export const RESEND_ORG_APPLICATION_VERIFICATION = gql`
  mutation ResendOrgApplicationVerification($reference: String!, $contactEmail: String!) {
    resendOrgApplicationVerification(reference: $reference, contactEmail: $contactEmail)
  }
`;

export const UPDATE_ORG_APPLICATION = gql`
  mutation UpdateOrgApplication($reference: String!, $token: String, $input: UpdateOrgApplicationInput!) {
    updateOrgApplication(reference: $reference, token: $token, input: $input) {
      ${VIEW_FIELDS}
    }
  }
`;

export const WITHDRAW_ORG_APPLICATION = gql`
  mutation WithdrawOrgApplication($reference: String!, $token: String, $deleteData: Boolean) {
    withdrawOrgApplication(reference: $reference, token: $token, deleteData: $deleteData)
  }
`;

export const REQUEST_ORG_APPLICATION_DOCUMENT_UPLOAD = gql`
  mutation RequestOrgApplicationDocumentUpload(
    $reference: String!
    $token: String
    $docType: OrgDocumentType!
    $filename: String!
    $mime: String!
    $sizeBytes: Int!
  ) {
    requestOrgApplicationDocumentUpload(
      reference: $reference
      token: $token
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
  mutation ConfirmOrgApplicationDocument($reference: String!, $token: String, $documentRef: String!) {
    confirmOrgApplicationDocument(reference: $reference, token: $token, documentRef: $documentRef) {
      documentRef
      docType
      filename
      uploadedAt
    }
  }
`;

export const REMOVE_ORG_APPLICATION_DOCUMENT = gql`
  mutation RemoveOrgApplicationDocument($reference: String!, $token: String, $documentRef: String!) {
    removeOrgApplicationDocument(reference: $reference, token: $token, documentRef: $documentRef)
  }
`;
