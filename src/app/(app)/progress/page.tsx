import { Suspense } from 'react';
import { ProgressView } from '@/components/progress/ProgressView';

export default function ProgressPage() {
  return (
    <Suspense fallback={null}>
      <ProgressView />
    </Suspense>
  );
}
