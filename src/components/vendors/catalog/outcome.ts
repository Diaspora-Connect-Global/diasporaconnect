import { readMutationOutcome } from '@/lib/mutationOutcome';

/**
 * Apollo mutations here resolve (errorPolicy 'all') instead of throwing. Returns null when the
 * mutation succeeded, otherwise an error object to hand to `handleVendorError`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mutationRefusal(result: any, selector: (data: any) => unknown): unknown | null {
  const outcome = readMutationOutcome(result, selector);
  if (outcome.ok) return null;
  return result?.error ?? new Error(outcome.message ?? 'Mutation refused');
}
