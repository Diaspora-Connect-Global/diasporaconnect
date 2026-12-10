/**
 * Client-side mirror of the server's payment-link rule (spec 9.4): https only, at most 2,048
 * characters, no credentials in the URL, no whitespace or control characters. The server is
 * still the authority; this only saves a round trip and explains the refusal.
 */
export const PAYMENT_LINK_MAX_URL = 2048;
export const PAYMENT_LINK_MAX_LABEL = 80;
export const PAYMENT_LINK_MAX_COUNT = 10;

export type PaymentUrlProblem = 'empty' | 'tooLong' | 'format' | 'notHttps' | 'credentials';

export function checkPaymentUrl(raw: string): PaymentUrlProblem | null {
  const url = raw.trim();
  if (!url) return 'empty';
  if (url.length > PAYMENT_LINK_MAX_URL) return 'tooLong';
  if (/[\s\u0000-\u001f\u007f]/.test(url)) return 'format';
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return 'format';
  }
  if (parsed.protocol !== 'https:') return 'notHttps';
  if (parsed.username || parsed.password) return 'credentials';
  if (!parsed.hostname.includes('.')) return 'format';
  return null;
}
