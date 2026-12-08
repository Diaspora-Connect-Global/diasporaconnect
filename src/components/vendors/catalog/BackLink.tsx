import { ArrowLeft } from 'lucide-react';

import { VENDOR_LINK } from '@/components/vendors/shell';
import { Link } from '@/i18n/navigation';

/** "Back to ..." link above a form heading. */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className={VENDOR_LINK}>
      <ArrowLeft className="size-4" aria-hidden="true" />
      {label}
    </Link>
  );
}
