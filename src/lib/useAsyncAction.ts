'use client';

import { useCallback, useState } from 'react';

export function useAsyncAction(defaultErrorMessage = 'Action failed.') {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async <T,>(task: () => Promise<T>): Promise<T | undefined> => {
      setPending(true);
      setError(null);
      try {
        return await task();
      } catch (err) {
        setError(err instanceof Error ? err.message : defaultErrorMessage);
        return undefined;
      } finally {
        setPending(false);
      }
    },
    [defaultErrorMessage]
  );

  return { pending, error, setError, run };
}
