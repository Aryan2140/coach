'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface UndoToastState {
  logId: string;
  mealName: string;
}

export function useUndoToast(durationMs = 4000) {
  const [undoState, setUndoState] = useState<UndoToastState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const clearUndo = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setUndoState(null);
  }, []);

  const showUndo = useCallback(
    (logId: string, mealName: string) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      setUndoState({ logId, mealName });
      timerRef.current = setTimeout(() => {
        setUndoState(null);
        timerRef.current = null;
      }, durationMs);
    },
    [durationMs]
  );

  return { undoState, showUndo, clearUndo };
}
