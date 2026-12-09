import { CombinedGraphQLErrors } from '@apollo/client/errors';

/** The server's own plain-language message from a failed GraphQL call, or null. */
export function serverMessage(error: unknown): string | null {
  if (!error) return null;
  if (CombinedGraphQLErrors.is(error)) {
    const m = error.errors[0]?.message?.trim();
    return m || null;
  }
  return null;
}
