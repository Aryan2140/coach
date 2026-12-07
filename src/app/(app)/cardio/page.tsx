import { Suspense } from 'react';
import { CardioView } from '@/components/cardio/CardioView';

export default function CardioPage() {
  return (
    <Suspense fallback={null}>
      <CardioView />
    </Suspense>
  );
}
