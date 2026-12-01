import { Suspense } from 'react';
import StatusPage from '@/components/org-apply/StatusPage';

export default function ApplyStatusPage() {
  return (
    <Suspense fallback={null}>
      <StatusPage />
    </Suspense>
  );
}
