'use client';

import React from 'react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { SplitBuilderModal } from '@/components/workout/SplitBuilderModal';

export function QuickCreateSplitSheet({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const { exercises, upsertSplit, addExercises } = useAppData();
  const { setActiveSplitOverrideId } = usePreferences();

  return (
    <SplitBuilderModal
      isOpen={isOpen}
      onClose={onClose}
      editingSplit={null}
      existingSplitExercises={[]}
      exercises={exercises}
      onSaved={({ split, splitExercises }) => {
        upsertSplit(split, splitExercises);
        setActiveSplitOverrideId(split.id);
        onClose();
      }}
      onExerciseCreated={(exercise) => {
        addExercises([exercise]);
      }}
    />
  );
}
