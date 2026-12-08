'use client';

import { useApolloClient } from '@apollo/client/react';
import type { OrgGqlClient } from '@/lib/orgApplicationClient';

/** The shared Apollo client, typed down to the two calls the org screens use. */
export function useOrgClient(): OrgGqlClient {
  return useApolloClient() as unknown as OrgGqlClient;
}
