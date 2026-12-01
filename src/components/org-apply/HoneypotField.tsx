import { HONEYPOT_INPUT_PROPS, HONEYPOT_WRAPPER_STYLE } from '@/lib/orgApplication';

/**
 * Anti-bot trap (contract section 5). A real person never sees or reaches it: parked off-screen, out of
 * the tab order, hidden from assistive tech and excluded from autofill. A non-empty value tells the
 * server to drop the application quietly. The attributes live in lib/orgApplication.ts (unit-tested).
 */
export function HoneypotField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div aria-hidden="true" style={HONEYPOT_WRAPPER_STYLE}>
      <input {...HONEYPOT_INPUT_PROPS} id="org-apply-website" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
