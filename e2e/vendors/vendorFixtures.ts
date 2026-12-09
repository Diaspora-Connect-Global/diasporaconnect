/** In-memory GraphQL answers for the vendor workspace specs (offering, verification, business details). */
import type { Browser } from '@playwright/test';
import { open } from '../redesign/fixtures';
import type { Overrides } from '../support/eventFixtures';

export const VENDOR_ID = 'vendor-e2e-1';

export function myVendor(over: Record<string, unknown> = {}) {
    return {
        __typename: 'Vendor',
        id: VENDOR_ID,
        userId: '00000000-0000-4000-8000-0000000000a1',
        displayName: 'Ama Crafts',
        description: 'Handmade goods',
        type: 'BUSINESS',
        status: 'ACTIVE',
        logoUrl: null,
        rating: null,
        completedOrders: 0,
        capabilities: [],
        payoutAccounts: [],
        createdAt: '2026-11-01T10:00:00.000Z',
        updatedAt: '2026-11-01T10:00:00.000Z',
        ownerTrustScore: null,
        ownerTrustTier: null,
        ...over,
    };
}

export function business(over: Record<string, unknown> = {}) {
    return {
        __typename: 'Vendor',
        id: VENDOR_ID,
        displayName: 'Ama Crafts',
        description: 'Handmade goods',
        logoUrl: null,
        type: 'BUSINESS',
        offering: 'BOTH',
        businessEmail: null,
        businessPhone: null,
        website: null,
        address: null,
        pendingOfferingChange: null,
        ...over,
    };
}

export function doc(type: string, status = 'NOT_SUBMITTED', over: Record<string, unknown> = {}) {
    return {
        __typename: 'VendorDocument',
        type,
        status,
        required: true,
        fileName: null,
        uploadedAt: null,
        reviewedAt: null,
        rejectionReason: null,
        attempt: 0,
        ...over,
    };
}

export const DOC_TYPES = ['GOVERNMENT_ID', 'PROOF_OF_ADDRESS', 'BUSINESS_REGISTRATION', 'TAX_ID'];

export function verification(status: string, docs: Array<Record<string, unknown>>) {
    return { myVendorVerification: { __typename: 'VendorVerification', status, documents: docs } };
}

export function workspace(offering = 'BOTH', more: Overrides = {}): Overrides {
    return {
        GetMyVendor: { getMyVendor: myVendor() },
        GetMyVendorBusiness: { getMyVendor: business({ offering }) },
        ...more,
    };
}

export const openVendor = (browser: Browser, path: string, over: Overrides = {}, viewport?: { width: number; height: number }) => open(browser, path, over, viewport);
