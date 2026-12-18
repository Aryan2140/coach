export type {
  CalculateTargetOptions,
  CoachAdvicePart,
  DailyPriorityGoal,
  ExerciseProgressionConfig,
  ExerciseSessionHistory,
  LoggedSetInput,
  NextSessionTarget,
  ProgressionAction,
  SetProgressionTarget,
  SplitExerciseEvaluationInput,
  SplitProgressionEvaluation,
  SplitProgressionInput,
} from "./progression/types";
export {
  alignWorkingSetsToSlots,
  didSessionImprove,
  didSetImprove,
} from "./progression/setAlignment";
export { calculateNextSessionTarget } from "./progression/exerciseTarget";
export { evaluateSplitProgression } from "./progression/splitEvaluator";
export {
  buildCoachAdviceSentence,
  generateDailyPriorityGoal,
} from "./progression/coachingCopy";
