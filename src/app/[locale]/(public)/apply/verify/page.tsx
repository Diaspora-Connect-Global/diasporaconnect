import { Suspense } from 'react';
import VerifyPage from '@/components/org-apply/VerifyPage';

export default function ApplyVerifyPage() {
  return (
    <Suspense fallback={null}>
      <VerifyPage />
    </Suspense>
  );
}
