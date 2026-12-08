import { CURRENCIES } from '@/types/money';

/** "GHS - Ghanaian Cedi" in the viewer's language (falls back to the code). */
export function currencyOptions(locale: string): { value: string; label: string }[] {
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames(locale, { type: 'currency' });
  } catch {
    names = null;
  }
  return CURRENCIES.map((c) => {
    const name = names?.of(c.value);
    return { value: c.value, label: name && name !== c.value ? `${c.value} - ${name}` : c.value };
  });
}
