import type { SupabaseClient } from '@supabase/supabase-js';
import type { PortableNutritionPayload } from './nutritionShare';
import { getPostureTemplate } from './posturePatterns';
import type { PortableSplitPayload } from './splitShare';
import type {
  Exercise,
  FoodItem,
  Meal,
  MealIngredient,
  MealSchedule,
  Split,
  SplitExercise,
} from '../types/database';

export const DEFAULT_SPLITS: PortableSplitPayload[] = [
  {
    schema: 'kinetic.split.v2',
    name: 'Sharms',
    accent_color: 'rose',
    recurrence_type: 'unscheduled',
    weekdays: [],
    interval_value: 2,
    anchor_date: '2026-12-04',
    short_enabled: true,
    cardio: {
      enabled: true,
      modality: 'treadmill',
      duration_minutes: 30,
      incline: 15,
      speed: 3.5,
      resistance: 5,
      include_in_short: true,
      notes: null,
    },
    exercises: [
      {
        exercise_slug: 'machine-shoulder-press',
        exercise_name: 'Machine Shoulder Press',
        primary_muscle: 'Shoulders',
        equipment: 'Machine',
        movement_pattern: 'Vertical Push',
        form_cue: 'Align handles with ear height at bottom and press smoothly without arching back.',
        sort_order: 0,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 4,
        rep_max: 8,
        weight_step_kg: 5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'alternating-supinating-dumbbell-curl',
        exercise_name: 'Alternating Supinating Dumbbell Curl',
        primary_muscle: 'Biceps',
        equipment: 'Dumbbell',
        movement_pattern: 'Elbow Flexion',
        form_cue: 'Rotate pinky outward aggressively as forearm passes parallel to maximize supination.',
        sort_order: 1,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 4,
        rep_max: 45,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'custom-single-arm-tricep-extension-mx7y7b51',
        exercise_name: 'Single arm tricep extension',
        primary_muscle: 'Triceps',
        equipment: 'Cable',
        movement_pattern: 'Custom',
        form_cue: 'Elbow near body and extend arm',
        sort_order: 2,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'machine-preacher-curl',
        exercise_name: 'Machine Preacher Curl',
        primary_muscle: 'Biceps',
        equipment: 'Machine',
        movement_pattern: 'Elbow Flexion',
        form_cue: 'Align elbows with machine cam axis for constant tension across full range.',
        sort_order: 3,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 4,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'machine-lateral-raise',
        exercise_name: 'Machine Lateral Raise',
        primary_muscle: 'Shoulders',
        equipment: 'Machine',
        movement_pattern: 'Lateral Raise',
        form_cue: 'Keep shoulders depressed away from ears and push pads out laterally.',
        sort_order: 4,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 4,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'machine-seated-triceps-dip',
        exercise_name: 'Machine Seated Triceps Dip',
        primary_muscle: 'Triceps',
        equipment: 'Machine',
        movement_pattern: 'Vertical Push',
        form_cue: 'Keep shoulders depressed down from ears and extend fully without leaning forward.',
        sort_order: 5,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 8,
        rep_max: 12,
        weight_step_kg: 5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'cable-rope-hammer-curl',
        exercise_name: 'Cable Rope Hammer Curl',
        primary_muscle: 'Biceps',
        equipment: 'Cable',
        movement_pattern: 'Elbow Flexion',
        form_cue: 'Keep elbows pinned at sides and pull rope ends up without flaring wrists.',
        sort_order: 6,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 9,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'cable-rear-delt-cross-body-pull',
        exercise_name: 'Cable Rear Delt Cross-Body Pull',
        primary_muscle: 'Shoulders',
        equipment: 'Cable',
        movement_pattern: 'Rear Delt / External Rotation',
        form_cue: 'Set pulleys at eye height, pull across and down in line with rear delt fibers.',
        sort_order: 7,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'behind-the-back-barbell-wrist-curl',
        exercise_name: 'Behind-the-Back Barbell Wrist Curl',
        primary_muscle: 'Forearms',
        equipment: 'Barbell',
        movement_pattern: 'Elbow Flexion',
        form_cue: 'Hold bar behind glutes, open fingers slightly at bottom, and curl knuckles up.',
        sort_order: 8,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 5,
        rest_seconds: 120,
        is_active: false,
        notes: null,
      },
    ],
  },
  {
    schema: 'kinetic.split.v2',
    name: 'Legs',
    accent_color: 'orange',
    recurrence_type: 'unscheduled',
    weekdays: [],
    interval_value: 2,
    anchor_date: '2026-12-04',
    short_enabled: true,
    cardio: {
      enabled: true,
      modality: 'treadmill',
      duration_minutes: 30,
      incline: 15,
      speed: 3.5,
      resistance: 5,
      include_in_short: true,
      notes: null,
    },
    exercises: [
      {
        exercise_slug: 'custom-hack-squat-mx7ymbrl',
        exercise_name: 'Hack Squat',
        primary_muscle: 'Quadriceps',
        equipment: 'Machine',
        movement_pattern: 'Squat',
        form_cue: 'Place feet low-to-mid on footplate, lock shoulders under pads and back flat against the carriage, drive knees over toes to full depth.',
        sort_order: 0,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 5,
        rest_seconds: 150,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'custom-stiff-leg-deadlift-sldl-mx7ymd96',
        exercise_name: 'Stiff-Leg Deadlift (SLDL)',
        primary_muscle: 'Hamstrings',
        equipment: 'Barbell',
        movement_pattern: 'Hip Hinge',
        form_cue: 'Keep soft unlocked knees, push hips straight back until hamstrings peak, and keep bar close.',
        sort_order: 1,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 5,
        rest_seconds: 150,
        is_active: true,
        notes: 'Includes warmup set',
      },
      {
        exercise_slug: 'custom-standing-calf-raise-mx7ymdhr',
        exercise_name: 'Standing Calf Raise',
        primary_muscle: 'Calves',
        equipment: 'Machine',
        movement_pattern: 'Ankle Plantarflexion',
        form_cue: 'Keep knees straight without hyperextending, pause at bottom stretch, and press through big toe.',
        sort_order: 2,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: false,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 5,
        rest_seconds: 90,
        is_active: false,
        notes: null,
      },
      {
        exercise_slug: 'custom-hip-adduction-machine-mx7ymds0',
        exercise_name: 'Hip Adduction Machine',
        primary_muscle: 'Adductors',
        equipment: 'Machine',
        movement_pattern: 'Hip Adduction',
        form_cue: 'Control the eccentric stretch and squeeze knees smoothly together without jerking.',
        sort_order: 3,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'custom-leg-extension-mx7yme35',
        exercise_name: 'Leg Extension',
        primary_muscle: 'Quadriceps',
        equipment: 'Machine',
        movement_pattern: 'Knee Extension',
        form_cue: 'Align knee joint with machine pivot point and squeeze quads hard at full lockout.',
        sort_order: 4,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'custom-seated-calf-raise-mx7ymeir',
        exercise_name: 'Seated Calf Raise',
        primary_muscle: 'Calves',
        equipment: 'Machine',
        movement_pattern: 'Ankle Plantarflexion',
        form_cue: 'Pause 2 seconds in the bottom stretch to eliminate Achilles bounce before driving onto big toe.',
        sort_order: 5,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: false,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 5,
        rest_seconds: 90,
        is_active: false,
        notes: null,
      },
      {
        exercise_slug: 'custom-hamstring-curl-mx7ymexv',
        exercise_name: 'Hamstring Curl',
        primary_muscle: 'Hamstrings',
        equipment: 'Machine',
        movement_pattern: 'Knee Flexion',
        form_cue: 'Lock thigh pad tight, dorsiflex ankles, and control the return to full stretch.',
        sort_order: 6,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 10,
        weight_step_kg: 5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'custom-ab-crunch-mx7ymfax',
        exercise_name: 'Ab Crunch',
        primary_muscle: 'Core',
        equipment: 'Machine',
        movement_pattern: 'Spinal Flexion',
        form_cue: 'Round thoracic spine downward toward pelvis rather than hinging at the hips.',
        sort_order: 7,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: false,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 5,
        rest_seconds: 90,
        is_active: false,
        notes: null,
      },
    ],
  },
  {
    schema: 'kinetic.split.v2',
    name: 'Shoulders/Chest/Back',
    accent_color: 'sky',
    recurrence_type: 'unscheduled',
    weekdays: [],
    interval_value: 2,
    anchor_date: '2026-12-04',
    short_enabled: true,
    cardio: {
      enabled: true,
      modality: 'treadmill',
      duration_minutes: 30,
      incline: 15,
      speed: 3.5,
      resistance: 5,
      include_in_short: true,
      notes: null,
    },
    exercises: [
      {
        exercise_slug: 'custom-barbell-bench-press-mx7yn2ev',
        exercise_name: 'Barbell Bench Press',
        primary_muscle: 'Chest',
        equipment: 'Barbell',
        movement_pattern: 'Horizontal Push',
        form_cue: 'Arch upper back slightly, tuck elbows at 45 degrees, and touch lower chest cleanly.',
        sort_order: 0,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 4,
        rep_max: 6,
        weight_step_kg: 2.5,
        rest_seconds: 150,
        is_active: false,
        notes: null,
      },
      {
        exercise_slug: 'custom-incline-chest-press-mx7yn2lg',
        exercise_name: 'Incline Chest Press',
        primary_muscle: 'Chest',
        equipment: 'Machine',
        movement_pattern: 'Incline Push',
        form_cue: 'Retract shoulder blades into pad, lower handles to upper chest, and press explosively.',
        sort_order: 1,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'custom-bodyweight-pull-up-mx7yn2s0',
        exercise_name: 'Bodyweight Pull-Up',
        primary_muscle: 'Back',
        equipment: 'Bodyweight',
        movement_pattern: 'Vertical Pull',
        form_cue: 'Initiate by depressing shoulder blades and drive elbows down toward hips.',
        sort_order: 2,
        target_sets: 2,
        short_target_sets: 1,
        include_in_short: true,
        rep_min: 6,
        rep_max: 10,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: 'Warmup',
      },
      {
        exercise_slug: 'machine-seated-triceps-dip',
        exercise_name: 'Machine Seated Triceps Dip',
        primary_muscle: 'Triceps',
        equipment: 'Machine',
        movement_pattern: 'Vertical Push',
        form_cue: 'Keep shoulders depressed down from ears and extend fully without leaning forward.',
        sort_order: 3,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 9,
        weight_step_kg: 5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'custom-lat-pulldown-mx7yn2yo',
        exercise_name: 'Lat Pulldown',
        primary_muscle: 'Back',
        equipment: 'Cable',
        movement_pattern: 'Vertical Pull',
        form_cue: 'Keep chest proud, lean back slightly, and pull bar to upper clavicle without momentum.',
        sort_order: 4,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 4,
        rep_max: 6,
        weight_step_kg: 5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'machine-shoulder-press',
        exercise_name: 'Machine Shoulder Press',
        primary_muscle: 'Shoulders',
        equipment: 'Machine',
        movement_pattern: 'Vertical Push',
        form_cue: 'Align handles with ear height at bottom and press smoothly without arching back.',
        sort_order: 5,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'custom-machine-cable-row-flared-elbows-mx7yn34o',
        exercise_name: 'Machine Cable Row (Flared Elbows)',
        primary_muscle: 'Back',
        equipment: 'Cable',
        movement_pattern: 'Horizontal Pull',
        form_cue: 'Flare elbows out around 60 to 75 degrees and retract scapulae hard to target upper back.',
        sort_order: 6,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 10,
        weight_step_kg: 5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'custom-machine-chest-fly-mx7yn3b0',
        exercise_name: 'Machine Chest Fly',
        primary_muscle: 'Chest',
        equipment: 'Machine',
        movement_pattern: 'Horizontal Adduction',
        form_cue: 'Maintain a slight soft bend in elbows and bring inner elbows together across chest.',
        sort_order: 7,
        target_sets: 2,
        short_target_sets: 1,
        include_in_short: true,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'machine-lateral-raise',
        exercise_name: 'Machine Lateral Raise',
        primary_muscle: 'Shoulders',
        equipment: 'Machine',
        movement_pattern: 'Lateral Raise',
        form_cue: 'Keep shoulders depressed away from ears and push pads out laterally.',
        sort_order: 8,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'custom-rear-delt-fly-mx7yn3ha',
        exercise_name: 'Rear Delt Fly',
        primary_muscle: 'Shoulders',
        equipment: 'Machine',
        movement_pattern: 'Rear Delt / External Rotation',
        form_cue: 'Push hands wide in an arc rather than squeezing shoulder blades together.',
        sort_order: 9,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'custom-kelso-shrug-mx7yn3na',
        exercise_name: 'Kelso Shrug',
        primary_muscle: 'Traps',
        equipment: 'Machine',
        movement_pattern: 'Scapular Retraction',
        form_cue: 'Keep arms straight on chest-supported row and retract shoulder blades purely horizontally.',
        sort_order: 10,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: false,
        rep_min: 6,
        rep_max: 10,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: false,
        notes: null,
      },
    ],
  },
  {
    schema: 'kinetic.split.v2',
    name: 'Anterior',
    accent_color: 'coral',
    recurrence_type: 'unscheduled',
    weekdays: [],
    interval_value: 2,
    anchor_date: '2026-12-04',
    short_enabled: true,
    cardio: {
      enabled: true,
      modality: 'treadmill',
      duration_minutes: 30,
      incline: 15,
      speed: 3.5,
      resistance: 5,
      include_in_short: true,
      notes: null,
    },
    exercises: [
      {
        exercise_slug: 'custom-hack-squat-mx7ymbrl',
        exercise_name: 'Hack Squat',
        primary_muscle: 'Quadriceps',
        equipment: 'Machine',
        movement_pattern: 'Squat',
        form_cue: 'Place feet low-to-mid on footplate, lock shoulders under pads and back flat against the carriage, drive knees over toes to full depth.',
        sort_order: 0,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 5,
        rest_seconds: 150,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'custom-incline-chest-press-mx7yn2lg',
        exercise_name: 'Incline Chest Press',
        primary_muscle: 'Chest',
        equipment: 'Machine',
        movement_pattern: 'Incline Push',
        form_cue: 'Retract shoulder blades into pad, lower handles to upper chest, and press explosively.',
        sort_order: 1,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'machine-shoulder-press',
        exercise_name: 'Machine Shoulder Press',
        primary_muscle: 'Shoulders',
        equipment: 'Machine',
        movement_pattern: 'Vertical Push',
        form_cue: 'Align handles with ear height at bottom and press smoothly without arching back.',
        sort_order: 2,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 4,
        rep_max: 6,
        weight_step_kg: 5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'custom-leg-extension-mx7yme35',
        exercise_name: 'Leg Extension',
        primary_muscle: 'Quadriceps',
        equipment: 'Machine',
        movement_pattern: 'Knee Extension',
        form_cue: 'Align knee joint with machine pivot point and squeeze quads hard at full lockout.',
        sort_order: 3,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'custom-machine-chest-fly-mx7yn3b0',
        exercise_name: 'Machine Chest Fly',
        primary_muscle: 'Chest',
        equipment: 'Machine',
        movement_pattern: 'Horizontal Adduction',
        form_cue: 'Maintain a slight soft bend in elbows and bring inner elbows together across chest.',
        sort_order: 4,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'machine-preacher-curl',
        exercise_name: 'Machine Preacher Curl',
        primary_muscle: 'Biceps',
        equipment: 'Machine',
        movement_pattern: 'Elbow Flexion',
        form_cue: 'Align elbows with machine cam axis for constant tension across full range.',
        sort_order: 5,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'custom-hip-adduction-machine-mx7ymds0',
        exercise_name: 'Hip Adduction Machine',
        primary_muscle: 'Adductors',
        equipment: 'Machine',
        movement_pattern: 'Hip Adduction',
        form_cue: 'Control the eccentric stretch and squeeze knees smoothly together without jerking.',
        sort_order: 6,
        target_sets: 2,
        short_target_sets: 1,
        include_in_short: true,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'machine-lateral-raise',
        exercise_name: 'Machine Lateral Raise',
        primary_muscle: 'Shoulders',
        equipment: 'Machine',
        movement_pattern: 'Lateral Raise',
        form_cue: 'Keep shoulders depressed away from ears and push pads out laterally.',
        sort_order: 7,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'cable-rope-hammer-curl',
        exercise_name: 'Cable Rope Hammer Curl',
        primary_muscle: 'Biceps',
        equipment: 'Cable',
        movement_pattern: 'Elbow Flexion',
        form_cue: 'Keep elbows pinned at sides and pull rope ends up without flaring wrists.',
        sort_order: 8,
        target_sets: 2,
        short_target_sets: 1,
        include_in_short: true,
        rep_min: 6,
        rep_max: 9,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
    ],
  },
  {
    schema: 'kinetic.split.v2',
    name: 'Posterior',
    accent_color: 'emerald',
    recurrence_type: 'unscheduled',
    weekdays: [],
    interval_value: 2,
    anchor_date: '2026-12-04',
    short_enabled: true,
    cardio: {
      enabled: true,
      modality: 'treadmill',
      duration_minutes: 30,
      incline: 15,
      speed: 3.5,
      resistance: 5,
      include_in_short: true,
      notes: null,
    },
    exercises: [
      {
        exercise_slug: 'custom-bodyweight-pull-up-mx7yn2s0',
        exercise_name: 'Bodyweight Pull-Up',
        primary_muscle: 'Back',
        equipment: 'Bodyweight',
        movement_pattern: 'Vertical Pull',
        form_cue: 'Initiate by depressing shoulder blades and drive elbows down toward hips.',
        sort_order: 0,
        target_sets: 2,
        short_target_sets: 1,
        include_in_short: true,
        rep_min: 6,
        rep_max: 10,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: 'Warmup',
      },
      {
        exercise_slug: 'custom-lat-pulldown-mx7yn2yo',
        exercise_name: 'Lat Pulldown',
        primary_muscle: 'Back',
        equipment: 'Cable',
        movement_pattern: 'Vertical Pull',
        form_cue: 'Keep chest proud, lean back slightly, and pull bar to upper clavicle without momentum.',
        sort_order: 1,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 4,
        rep_max: 6,
        weight_step_kg: 5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'machine-seated-triceps-dip',
        exercise_name: 'Machine Seated Triceps Dip',
        primary_muscle: 'Triceps',
        equipment: 'Machine',
        movement_pattern: 'Vertical Push',
        form_cue: 'Keep shoulders depressed down from ears and extend fully without leaning forward.',
        sort_order: 2,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 9,
        weight_step_kg: 5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'custom-machine-cable-row-flared-elbows-mx7yn34o',
        exercise_name: 'Machine Cable Row (Flared Elbows)',
        primary_muscle: 'Back',
        equipment: 'Cable',
        movement_pattern: 'Horizontal Pull',
        form_cue: 'Flare elbows out around 60 to 75 degrees and retract scapulae hard to target upper back.',
        sort_order: 3,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 10,
        weight_step_kg: 5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'custom-stiff-leg-deadlift-sldl-mx7ymd96',
        exercise_name: 'Stiff-Leg Deadlift (SLDL)',
        primary_muscle: 'Hamstrings',
        equipment: 'Barbell',
        movement_pattern: 'Hip Hinge',
        form_cue: 'Keep soft unlocked knees, push hips straight back until hamstrings peak, and keep bar close.',
        sort_order: 4,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 5,
        rest_seconds: 150,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'custom-hamstring-curl-mx7ymexv',
        exercise_name: 'Hamstring Curl',
        primary_muscle: 'Hamstrings',
        equipment: 'Machine',
        movement_pattern: 'Knee Flexion',
        form_cue: 'Lock thigh pad tight, dorsiflex ankles, and control the return to full stretch.',
        sort_order: 5,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 10,
        weight_step_kg: 5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'custom-kelso-shrug-mx7yn3na',
        exercise_name: 'Kelso Shrug',
        primary_muscle: 'Traps',
        equipment: 'Machine',
        movement_pattern: 'Scapular Retraction',
        form_cue: 'Keep arms straight on chest-supported row and retract shoulder blades purely horizontally.',
        sort_order: 6,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: false,
        rep_min: 6,
        rep_max: 10,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: false,
        notes: null,
      },
      {
        exercise_slug: 'custom-single-arm-tricep-extension-mx7y7b51',
        exercise_name: 'Single arm tricep extension',
        primary_muscle: 'Triceps',
        equipment: 'Cable',
        movement_pattern: 'Custom',
        form_cue: 'Elbow near body and extend arm',
        sort_order: 7,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 1.25,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'custom-rear-delt-fly-mx7yn3ha',
        exercise_name: 'Rear Delt Fly',
        primary_muscle: 'Shoulders',
        equipment: 'Machine',
        movement_pattern: 'Rear Delt / External Rotation',
        form_cue: 'Push hands wide in an arc rather than squeezing shoulder blades together.',
        sort_order: 8,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'custom-seated-calf-raise-mx7ymeir',
        exercise_name: 'Seated Calf Raise',
        primary_muscle: 'Calves',
        equipment: 'Machine',
        movement_pattern: 'Ankle Plantarflexion',
        form_cue: 'Pause 2 seconds in the bottom stretch to eliminate Achilles bounce before driving onto big toe.',
        sort_order: 9,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: false,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 5,
        rest_seconds: 90,
        is_active: false,
        notes: null,
      },
    ],
  },
  {
    schema: 'kinetic.split.v2',
    name: 'Push',
    accent_color: 'indigo',
    recurrence_type: 'unscheduled',
    weekdays: [],
    interval_value: 2,
    anchor_date: '2026-12-07',
    short_enabled: true,
    exercises: [
      {
        exercise_slug: 'custom-incline-chest-press-mx7yn2lg',
        exercise_name: 'Incline Chest Press',
        primary_muscle: 'Chest',
        equipment: 'Machine',
        movement_pattern: 'Incline Push',
        form_cue: 'Retract shoulder blades into pad, lower handles to upper chest, and press explosively.',
        sort_order: 0,
        target_sets: 2,
        short_target_sets: 1,
        include_in_short: true,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 90,
        is_active: true,
        notes: 'Warmup sets at 30 kg',
      },
      {
        exercise_slug: 'machine-seated-triceps-dip',
        exercise_name: 'Machine Seated Triceps Dip',
        primary_muscle: 'Triceps',
        equipment: 'Machine',
        movement_pattern: 'Vertical Push',
        form_cue: 'Keep shoulders depressed down from ears and extend fully without leaning forward.',
        sort_order: 1,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 5,
        rest_seconds: 120,
        is_active: true,
        notes: 'Working load ~50 kg',
      },
      {
        exercise_slug: 'machine-shoulder-press',
        exercise_name: 'Machine Shoulder Press',
        primary_muscle: 'Shoulders',
        equipment: 'Machine',
        movement_pattern: 'Vertical Push',
        form_cue: 'Align handles with ear height at bottom and press smoothly without arching back.',
        sort_order: 2,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 5,
        rest_seconds: 120,
        is_active: true,
        notes: 'Working load ~35 kg',
      },
      {
        exercise_slug: 'custom-incline-chest-press-mx7yn2lg',
        exercise_name: 'Incline Chest Press',
        primary_muscle: 'Chest',
        equipment: 'Machine',
        movement_pattern: 'Incline Push',
        form_cue: 'Retract shoulder blades into pad, lower handles to upper chest, and press explosively.',
        sort_order: 3,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 150,
        is_active: true,
        notes: 'Working load ~50 kg (dropped from 60 kg max)',
      },
      {
        exercise_slug: 'custom-single-arm-tricep-extension-mx7y7b51',
        exercise_name: 'Single arm tricep extension',
        primary_muscle: 'Triceps',
        equipment: 'Cable',
        movement_pattern: 'Custom',
        form_cue: 'Elbow near body and extend arm',
        sort_order: 4,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 1.25,
        rest_seconds: 120,
        is_active: true,
        notes: 'Working load ~12.5 kg',
      },
      {
        exercise_slug: 'machine-lateral-raise',
        exercise_name: 'Machine Lateral Raise',
        primary_muscle: 'Shoulders',
        equipment: 'Machine',
        movement_pattern: 'Lateral Raise',
        form_cue: 'Keep shoulders depressed away from ears and push pads out laterally.',
        sort_order: 5,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: 'Working load ~60-65 kg',
      },
      {
        exercise_slug: 'custom-cable-overhead-triceps-extension-mxdjf5g1',
        exercise_name: 'Cable Overhead Triceps Extension',
        primary_muscle: 'Triceps',
        equipment: 'Cable',
        movement_pattern: 'Elbow Extension',
        form_cue: 'Keep elbows pointed forward and locked in place while extending fully overhead.',
        sort_order: 6,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: 'Working load ~25 kg',
      },
      {
        exercise_slug: 'machine-lateral-raise',
        exercise_name: 'Machine Lateral Raise',
        primary_muscle: 'Shoulders',
        equipment: 'Machine',
        movement_pattern: 'Lateral Raise',
        form_cue: 'Keep shoulders depressed away from ears and push pads out laterally.',
        sort_order: 7,
        target_sets: 2,
        short_target_sets: 1,
        include_in_short: true,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: 'Working load ~60 kg',
      },
      {
        exercise_slug: 'custom-machine-chest-fly-mx7yn3b0',
        exercise_name: 'Machine Chest Fly',
        primary_muscle: 'Chest',
        equipment: 'Machine',
        movement_pattern: 'Horizontal Adduction',
        form_cue: 'Maintain a slight soft bend in elbows and bring inner elbows together across chest.',
        sort_order: 8,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: 'Working load ~85-90 kg',
      },
    ],
  },
  {
    schema: 'kinetic.split.v2',
    name: 'Pull',
    accent_color: 'cyan',
    recurrence_type: 'unscheduled',
    weekdays: [],
    interval_value: 2,
    anchor_date: '2026-12-07',
    short_enabled: true,
    exercises: [
      {
        exercise_slug: 'alternating-supinating-dumbbell-curl',
        exercise_name: 'Alternating Supinating Dumbbell Curl',
        primary_muscle: 'Biceps',
        equipment: 'Dumbbell',
        movement_pattern: 'Elbow Flexion',
        form_cue: 'Rotate pinky outward aggressively as forearm passes parallel to maximize supination.',
        sort_order: 0,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: 'Working load ~17.5 kg (scaled from 20 kg)',
      },
      {
        exercise_slug: 'lat-pulldown',
        exercise_name: 'Lat Pulldown',
        primary_muscle: 'Back',
        equipment: 'Cable',
        movement_pattern: 'Vertical Pull',
        form_cue: 'Keep chest proud, lean back slightly, and pull bar to upper clavicle without momentum.',
        sort_order: 1,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 5,
        rest_seconds: 120,
        is_active: true,
        notes: 'Working load ~85-90 kg',
      },
      {
        exercise_slug: 'machine-preacher-curl',
        exercise_name: 'Machine Preacher Curl',
        primary_muscle: 'Biceps',
        equipment: 'Machine',
        movement_pattern: 'Elbow Flexion',
        form_cue: 'Align elbows with machine cam axis for constant tension across full range.',
        sort_order: 2,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: 'Clean reps only (~12.5 kg a side)',
      },
      {
        exercise_slug: 'rear-delt-fly',
        exercise_name: 'Rear Delt Fly',
        primary_muscle: 'Shoulders',
        equipment: 'Machine',
        movement_pattern: 'Rear Delt / External Rotation',
        form_cue: 'Push hands wide in an arc rather than squeezing shoulder blades together.',
        sort_order: 3,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 5,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: 'Working load ~7.5 kg',
      },
      {
        exercise_slug: 'cable-rope-hammer-curl',
        exercise_name: 'Cable Rope Hammer Curl',
        primary_muscle: 'Biceps',
        equipment: 'Cable',
        movement_pattern: 'Elbow Flexion',
        form_cue: 'Keep elbows pinned at sides and pull rope ends up without flaring wrists.',
        sort_order: 4,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: 'Working load ~26.25-28.75 kg',
      },
      {
        exercise_slug: 'reverse-barbell-curl',
        exercise_name: 'Reverse Barbell Curl',
        primary_muscle: 'Forearms',
        equipment: 'Barbell',
        movement_pattern: 'Elbow Flexion',
        form_cue: 'Keep wrists neutral and elbows tucked while curling with an overhand pronated grip.',
        sort_order: 5,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 90,
        is_active: true,
        notes: 'Working load ~5 kg a side',
      },
      {
        exercise_slug: 'behind-the-back-barbell-wrist-curl',
        exercise_name: 'Behind-the-Back Barbell Wrist Curl',
        primary_muscle: 'Forearms',
        equipment: 'Barbell',
        movement_pattern: 'Elbow Flexion',
        form_cue: 'Hold bar behind glutes, open fingers slightly at bottom, and curl knuckles up.',
        sort_order: 6,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 5,
        rest_seconds: 90,
        is_active: true,
        notes: 'Working load ~20-25 kg',
      },
      {
        exercise_slug: 'kelso-shrug',
        exercise_name: 'Kelso Shrug',
        primary_muscle: 'Traps',
        equipment: 'Machine',
        movement_pattern: 'Scapular Retraction',
        form_cue: 'Keep arms straight on chest-supported row and retract shoulder blades purely horizontally.',
        sort_order: 7,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: false,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 120,
        is_active: false,
        notes: null,
      },
      {
        exercise_slug: 'machine-cable-row-flared-elbows',
        exercise_name: 'Machine Cable Row (Flared Elbows)',
        primary_muscle: 'Back',
        equipment: 'Cable',
        movement_pattern: 'Horizontal Pull',
        form_cue: 'Flare elbows out around 60 to 75 degrees and retract scapulae hard to target upper back.',
        sort_order: 8,
        target_sets: 2,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 5,
        rest_seconds: 120,
        is_active: true,
        notes: 'Working load ~65-70 kg',
      },
    ],
  },
];

export const DEFAULT_NUTRITION: PortableNutritionPayload = {
  schema: 'coach.nutrition.v1',
  ingredients: [
    {
      name: 'Bread',
      brand: null,
      serving_size: 5,
      serving_unit: 'slices',
      energy_kcal: 435.6,
      protein_g: 21,
      carbs_g: 65.5,
      fat_g: 7,
      micros: { fibre: 15.2 },
    },
    {
      name: 'Chicken Breast (raw)',
      brand: null,
      serving_size: 150,
      serving_unit: 'g',
      energy_kcal: 180,
      protein_g: 33.8,
      carbs_g: 0,
      fat_g: 3.9,
      micros: { fibre: 0 },
    },
    {
      name: 'Chilli Tuna',
      brand: null,
      serving_size: 185,
      serving_unit: 'g',
      energy_kcal: 290.2,
      protein_g: 39,
      carbs_g: 1.6,
      fat_g: 14.8,
      micros: { fibre: 0 },
    },
    {
      name: 'Hard Boiled Eggs',
      brand: null,
      serving_size: 2,
      serving_unit: 'large',
      energy_kcal: 143,
      protein_g: 12.5,
      carbs_g: 0.7,
      fat_g: 9.5,
      micros: { fibre: 0 },
    },
    {
      name: 'Honey (Breakfast)',
      brand: null,
      serving_size: 20,
      serving_unit: 'ml',
      energy_kcal: 61,
      protein_g: 0,
      carbs_g: 17,
      fat_g: 0,
      micros: { fibre: 0 },
    },
    {
      name: 'Honey (Pre-Workout)',
      brand: null,
      serving_size: 30,
      serving_unit: 'ml',
      energy_kcal: 91.5,
      protein_g: 0,
      carbs_g: 25.5,
      fat_g: 0,
      micros: { fibre: 0 },
    },
    {
      name: 'Lite Milk',
      brand: null,
      serving_size: 600,
      serving_unit: 'ml',
      energy_kcal: 270.6,
      protein_g: 20.4,
      carbs_g: 29.4,
      fat_g: 7.8,
      micros: { fibre: 0 },
    },
    {
      name: 'Mission Low GI Wrap',
      brand: 'Mission',
      serving_size: 1,
      serving_unit: 'wrap',
      energy_kcal: 174.7,
      protein_g: 7.3,
      carbs_g: 29.4,
      fat_g: 1.8,
      micros: { fibre: 5.1 },
    },
    {
      name: 'Olive Oil',
      brand: null,
      serving_size: 5,
      serving_unit: 'ml',
      energy_kcal: 39.7,
      protein_g: 0,
      carbs_g: 0,
      fat_g: 4.5,
      micros: { fibre: 0 },
    },
    {
      name: 'Peanut Oil',
      brand: null,
      serving_size: 5,
      serving_unit: 'ml',
      energy_kcal: 39.7,
      protein_g: 0,
      carbs_g: 0,
      fat_g: 4.5,
      micros: { fibre: 0 },
    },
    {
      name: 'Rice Cakes',
      brand: null,
      serving_size: 4,
      serving_unit: 'pieces',
      energy_kcal: 97.5,
      protein_g: 2.2,
      carbs_g: 17.1,
      fat_g: 2,
      micros: { fibre: 0.9 },
    },
    {
      name: 'Weet-Bix',
      brand: null,
      serving_size: 7,
      serving_unit: 'pieces',
      energy_kcal: 408.2,
      protein_g: 14.4,
      carbs_g: 76,
      fat_g: 1.4,
      micros: { fibre: 15 },
    },
    {
      name: 'White Rice (Cooked)',
      brand: null,
      serving_size: 150,
      serving_unit: 'g',
      energy_kcal: 195,
      protein_g: 4.1,
      carbs_g: 42,
      fat_g: 0.5,
      micros: { fibre: 0.6 },
    },
  ],
  meals: [
    {
      name: 'Breakfast',
      meal_slot: 'breakfast',
      notes: null,
      ingredients: [
        { ingredient_name: 'Weet-Bix', quantity: 1 },
        { ingredient_name: 'Lite Milk', quantity: 1 },
        { ingredient_name: 'Honey (Breakfast)', quantity: 1 },
      ],
      schedule: {
        recurrence_type: 'daily',
        weekdays: [],
        interval_value: 1,
        anchor_date: '2026-12-04',
        scheduled_time: '09:00:00',
        is_active: true,
      },
    },
    {
      name: 'Tuna Wrap',
      meal_slot: 'lunch',
      notes: null,
      ingredients: [
        { ingredient_name: 'Mission Low GI Wrap', quantity: 1 },
        { ingredient_name: 'Chilli Tuna', quantity: 1 },
      ],
      schedule: {
        recurrence_type: 'daily',
        weekdays: [],
        interval_value: 1,
        anchor_date: '2026-12-04',
        scheduled_time: '16:00:00',
        is_active: true,
      },
    },
    {
      name: 'Rice Cakes',
      meal_slot: 'pre_workout',
      notes: null,
      ingredients: [
        { ingredient_name: 'Honey (Pre-Workout)', quantity: 1 },
        { ingredient_name: 'Rice Cakes', quantity: 1 },
      ],
      schedule: {
        recurrence_type: 'daily',
        weekdays: [],
        interval_value: 1,
        anchor_date: '2026-12-04',
        scheduled_time: '17:00:00',
        is_active: true,
      },
    },
    {
      name: 'Dinner',
      meal_slot: 'dinner',
      notes: null,
      ingredients: [
        { ingredient_name: 'Chicken Breast (raw)', quantity: 1 },
        { ingredient_name: 'Olive Oil', quantity: 1 },
        { ingredient_name: 'Peanut Oil', quantity: 1 },
        { ingredient_name: 'Bread', quantity: 1 },
      ],
      schedule: {
        recurrence_type: 'daily',
        weekdays: [],
        interval_value: 1,
        anchor_date: '2026-12-04',
        scheduled_time: '22:00:00',
        is_active: true,
      },
    },
    {
      name: 'Eggs and Chicken',
      meal_slot: 'dinner',
      notes: null,
      ingredients: [
        { ingredient_name: 'Hard Boiled Eggs', quantity: 1 },
        { ingredient_name: 'Bread', quantity: 1 },
        { ingredient_name: 'Chicken Breast (raw)', quantity: 1 },
        { ingredient_name: 'Olive Oil', quantity: 1 },
        { ingredient_name: 'Peanut Oil', quantity: 1 },
      ],
      schedule: {
        recurrence_type: 'daily',
        weekdays: [],
        interval_value: 1,
        anchor_date: '2026-12-04',
        scheduled_time: '22:00:00',
        is_active: true,
      },
    },
    {
      name: 'Rice',
      meal_slot: 'lunch',
      notes: null,
      ingredients: [{ ingredient_name: 'White Rice (Cooked)', quantity: 1 }],
      schedule: {
        recurrence_type: 'daily',
        weekdays: [],
        interval_value: 2,
        anchor_date: '2026-12-04',
        scheduled_time: '12:00:00',
        is_active: true,
      },
    },
  ],
};

export const DEFAULT_SPLIT_NAMES = new Set(
  DEFAULT_SPLITS.map((s) => s.name.trim().toLowerCase())
);
export const DEFAULT_FOOD_NAMES = new Set(
  DEFAULT_NUTRITION.ingredients.map((f) => f.name.trim().toLowerCase())
);
export const DEFAULT_MEAL_NAMES = new Set(
  DEFAULT_NUTRITION.meals.map((m) => m.name.trim().toLowerCase())
);

export function hasAnyDefaultSplits(splits: Pick<Split, 'name'>[]): boolean {
  return splits.some((s) => DEFAULT_SPLIT_NAMES.has(s.name.trim().toLowerCase()));
}

export function hasAnyDefaultNutrition(
  foodItems: Pick<FoodItem, 'name'>[],
  meals: Pick<Meal, 'name'>[]
): boolean {
  return (
    meals.some((m) => DEFAULT_MEAL_NAMES.has(m.name.trim().toLowerCase())) ||
    foodItems.some((f) => DEFAULT_FOOD_NAMES.has(f.name.trim().toLowerCase()))
  );
}

export async function seedDefaultSplitsForUser(
  supabase: SupabaseClient,
  userId: string,
  existingSplits: Split[] = [],
  knownExercises: Exercise[] = []
): Promise<{
  splits: Split[];
  splitExercises: SplitExercise[];
  createdExercises: Exercise[];
}> {
  const existingNames = new Set(
    existingSplits.map((s) => s.name.trim().toLowerCase())
  );
  const missingPayloads = DEFAULT_SPLITS.filter(
    (p) => !existingNames.has(p.name.trim().toLowerCase())
  );
  if (missingPayloads.length === 0) {
    return { splits: [], splitExercises: [], createdExercises: [] };
  }

  let exercisePool = knownExercises;
  if (exercisePool.length === 0) {
    const { data } = await supabase
      .from('exercises')
      .select('*')
      .order('name', { ascending: true });
    exercisePool = (data as Exercise[]) ?? [];
  }

  const bySlug = new Map(
    exercisePool.map((e) => [e.slug.trim().toLowerCase(), e])
  );
  const byName = new Map(
    exercisePool.map((e) => [e.name.trim().toLowerCase(), e])
  );

  const missingExercisesToInsert: Array<{
    slug: string;
    name: string;
    primary_muscle: string;
    secondary_muscles: string[];
    equipment: string;
    movement_pattern: string;
    form_cue: string;
    posture_pattern: string;
    posture_frames: ReturnType<typeof getPostureTemplate>['posture_frames'];
    is_custom: boolean;
    user_id: string;
  }> = [];

  for (const splitPayload of missingPayloads) {
    for (const item of splitPayload.exercises) {
      const cleanSlug = item.exercise_slug.trim().toLowerCase();
      const cleanName = item.exercise_name.trim().toLowerCase();
      if (bySlug.has(cleanSlug) || byName.has(cleanName)) continue;
      if (
        missingExercisesToInsert.some(
          (m) =>
            m.slug.toLowerCase() === cleanSlug ||
            m.name.toLowerCase() === cleanName
        )
      ) {
        continue;
      }

      const inferred = getPostureTemplate({
        name: item.exercise_name,
        movement_pattern: item.movement_pattern,
        primary_muscle: item.primary_muscle,
        equipment: item.equipment,
      });

      const baseSlug = item.exercise_slug
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '');
      const uniqueSlug = baseSlug || `custom-${cleanName.replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;

      missingExercisesToInsert.push({
        slug: `${uniqueSlug}-${userId.slice(0, 6)}`,
        name: item.exercise_name.trim(),
        primary_muscle: item.primary_muscle || 'Full Body',
        secondary_muscles: [],
        equipment: item.equipment || 'Machine',
        movement_pattern: item.movement_pattern || 'Custom',
        form_cue:
          item.form_cue?.trim() ||
          'Control the eccentric and drive cleanly through full range.',
        posture_pattern: inferred.posture_pattern,
        posture_frames: inferred.posture_frames,
        is_custom: true,
        user_id: userId,
      });
    }
  }

  let createdExercises: Exercise[] = [];
  if (missingExercisesToInsert.length > 0) {
    const { data: exData, error: exErr } = await supabase
      .from('exercises')
      .insert(missingExercisesToInsert)
      .select('*');
    if (exErr) {
      throw new Error(exErr.message);
    }
    createdExercises = (exData as Exercise[]) ?? [];
    for (const ex of createdExercises) {
      bySlug.set(ex.slug.trim().toLowerCase(), ex);
      byName.set(ex.name.trim().toLowerCase(), ex);
    }
  }

  const baseSortOrder = existingSplits.length;
  const { data: insertedSplitsData, error: splitErr } = await supabase
    .from('splits')
    .insert(
      missingPayloads.map((p, idx) => ({
        user_id: userId,
        name: p.name,
        accent_color: p.accent_color,
        recurrence_type: p.recurrence_type,
        weekdays: p.recurrence_type === 'weekdays' ? p.weekdays : [],
        interval_value: p.interval_value,
        anchor_date: p.anchor_date,
        short_enabled: p.short_enabled,
        cardio_enabled: Boolean(p.cardio?.enabled),
        cardio_modality: p.cardio?.modality ?? 'treadmill',
        cardio_duration_minutes: p.cardio?.duration_minutes ?? 30,
        cardio_incline: p.cardio?.incline ?? 15,
        cardio_speed: p.cardio?.speed ?? 3.5,
        cardio_resistance: p.cardio?.resistance ?? 5,
        cardio_include_in_short: Boolean(p.cardio?.include_in_short),
        cardio_notes: p.cardio?.notes ?? null,
        is_active: true,
        sort_order: baseSortOrder + idx,
      }))
    )
    .select('*');

  if (splitErr) {
    throw new Error(splitErr.message);
  }

  const insertedSplits = (insertedSplitsData as Split[]) ?? [];
  const splitByName = new Map(
    insertedSplits.map((s) => [s.name.trim().toLowerCase(), s])
  );

  const splitExerciseInserts: Array<Record<string, unknown>> = [];
  for (const payload of missingPayloads) {
    const savedSplit = splitByName.get(payload.name.trim().toLowerCase());
    if (!savedSplit) continue;
    payload.exercises.forEach((exItem, idx) => {
      const matchedEx =
        bySlug.get(exItem.exercise_slug.trim().toLowerCase()) ??
        byName.get(exItem.exercise_name.trim().toLowerCase());
      if (!matchedEx) return;
      splitExerciseInserts.push({
        user_id: userId,
        split_id: savedSplit.id,
        exercise_id: matchedEx.id,
        sort_order: exItem.sort_order ?? idx,
        target_sets: exItem.target_sets,
        short_target_sets: exItem.short_target_sets,
        include_in_short: exItem.include_in_short,
        rep_min: exItem.rep_min,
        rep_max: Math.max(exItem.rep_min, exItem.rep_max),
        weight_step_kg: exItem.weight_step_kg,
        rest_seconds: exItem.rest_seconds,
        is_active: exItem.is_active,
        notes: exItem.notes,
      });
    });
  }

  let insertedSplitExercises: SplitExercise[] = [];
  if (splitExerciseInserts.length > 0) {
    const { data: seData, error: seErr } = await supabase
      .from('split_exercises')
      .insert(splitExerciseInserts)
      .select('*');
    if (seErr) {
      throw new Error(seErr.message);
    }
    insertedSplitExercises = (seData as SplitExercise[]) ?? [];
  }

  return {
    splits: insertedSplits,
    splitExercises: insertedSplitExercises,
    createdExercises,
  };
}

export async function removeDefaultSplitsForUser(
  supabase: SupabaseClient,
  userId: string,
  currentSplits: Split[]
): Promise<{ removedSplitIds: string[] }> {
  const removedSplitIds = currentSplits
    .filter((s) => DEFAULT_SPLIT_NAMES.has(s.name.trim().toLowerCase()))
    .map((s) => s.id);

  if (removedSplitIds.length > 0) {
    const { error } = await supabase
      .from('splits')
      .delete()
      .in('id', removedSplitIds)
      .eq('user_id', userId);
    if (error) {
      throw new Error(error.message);
    }
  }

  return { removedSplitIds };
}

export async function seedDefaultNutritionForUser(
  supabase: SupabaseClient,
  userId: string,
  existingFoodItems: FoodItem[] = [],
  existingMeals: Meal[] = []
): Promise<{
  createdFoodItems: FoodItem[];
  importedMeals: Array<{
    meal: Meal;
    ingredients: MealIngredient[];
    schedule: MealSchedule;
  }>;
}> {
  const foodByLowerName = new Map<string, FoodItem>(
    existingFoodItems.map((f) => [f.name.trim().toLowerCase(), f])
  );
  const mealByLowerName = new Map<string, Meal>(
    existingMeals.map((m) => [m.name.trim().toLowerCase(), m])
  );

  const missingFoods = DEFAULT_NUTRITION.ingredients.filter(
    (ing) => !foodByLowerName.has(ing.name.trim().toLowerCase())
  );

  let createdFoodItems: FoodItem[] = [];
  if (missingFoods.length > 0) {
    const { data: foodData, error: foodErr } = await supabase
      .from('food_items')
      .insert(
        missingFoods.map((ing) => ({
          user_id: userId,
          name: ing.name,
          brand: ing.brand,
          serving_size: ing.serving_size,
          serving_unit: ing.serving_unit,
          energy_kcal: ing.energy_kcal,
          protein_g: ing.protein_g,
          carbs_g: ing.carbs_g,
          fat_g: ing.fat_g,
          micros: ing.micros,
          is_archived: false,
        }))
      )
      .select('*');
    if (foodErr) {
      throw new Error(foodErr.message);
    }
    createdFoodItems = (foodData as FoodItem[]) ?? [];
    for (const f of createdFoodItems) {
      foodByLowerName.set(f.name.trim().toLowerCase(), f);
    }
  }

  const missingMeals = DEFAULT_NUTRITION.meals.filter(
    (m) => !mealByLowerName.has(m.name.trim().toLowerCase())
  );
  if (missingMeals.length === 0) {
    return { createdFoodItems, importedMeals: [] };
  }

  const { data: mealData, error: mealErr } = await supabase
    .from('meals')
    .insert(
      missingMeals.map((m) => ({
        user_id: userId,
        name: m.name,
        meal_slot: m.meal_slot,
        macro_profile_id: null,
        notes: m.notes,
        is_archived: false,
      }))
    )
    .select('*');

  if (mealErr) {
    throw new Error(mealErr.message);
  }

  const insertedMeals = (mealData as Meal[]) ?? [];
  const insertedMealByName = new Map(
    insertedMeals.map((m) => [m.name.trim().toLowerCase(), m])
  );

  const mealIngRows: Array<Record<string, unknown>> = [];
  const mealSchedRows: Array<Record<string, unknown>> = [];

  for (const mPayload of missingMeals) {
    const savedMeal = insertedMealByName.get(mPayload.name.trim().toLowerCase());
    if (!savedMeal) continue;
    mPayload.ingredients.forEach((ref, idx) => {
      const food = foodByLowerName.get(ref.ingredient_name.trim().toLowerCase());
      if (!food) return;
      mealIngRows.push({
        user_id: userId,
        meal_id: savedMeal.id,
        food_item_id: food.id,
        quantity: ref.quantity,
        sort_order: idx,
      });
    });

    mealSchedRows.push({
      user_id: userId,
      meal_id: savedMeal.id,
      recurrence_type: mPayload.schedule.recurrence_type,
      weekdays: mPayload.schedule.weekdays,
      interval_value: mPayload.schedule.interval_value,
      anchor_date: mPayload.schedule.anchor_date,
      scheduled_time: mPayload.schedule.scheduled_time,
      is_active: mPayload.schedule.is_active,
    });
  }

  const [ingRes, schedRes] = await Promise.all([
    mealIngRows.length > 0
      ? supabase.from('meal_ingredients').insert(mealIngRows).select('*')
      : Promise.resolve({ data: [] as MealIngredient[], error: null }),
    mealSchedRows.length > 0
      ? supabase.from('meal_schedules').insert(mealSchedRows).select('*')
      : Promise.resolve({ data: [] as MealSchedule[], error: null }),
  ]);

  if (ingRes.error) throw new Error(ingRes.error.message);
  if (schedRes.error) throw new Error(schedRes.error.message);

  const allIngs = (ingRes.data as MealIngredient[]) ?? [];
  const allScheds = (schedRes.data as MealSchedule[]) ?? [];

  const importedMeals = insertedMeals.map((meal) => ({
    meal,
    ingredients: allIngs.filter((i) => i.meal_id === meal.id),
    schedule:
      allScheds.find((s) => s.meal_id === meal.id) ??
      ({
        id: '',
        user_id: userId,
        meal_id: meal.id,
        recurrence_type: 'daily',
        weekdays: [],
        interval_value: 1,
        anchor_date: '2026-12-04',
        scheduled_time: '12:00:00',
        is_active: true,
        created_at: '',
        updated_at: '',
      } as MealSchedule),
  }));

  return { createdFoodItems, importedMeals };
}

export async function removeDefaultNutritionForUser(
  supabase: SupabaseClient,
  userId: string,
  currentFoodItems: FoodItem[],
  currentMeals: Meal[]
): Promise<{ removedMealIds: string[]; removedFoodIds: string[] }> {
  const removedMealIds = currentMeals
    .filter((m) => DEFAULT_MEAL_NAMES.has(m.name.trim().toLowerCase()))
    .map((m) => m.id);

  if (removedMealIds.length > 0) {
    const { error: delMealsErr } = await supabase
      .from('meals')
      .delete()
      .in('id', removedMealIds)
      .eq('user_id', userId);
    if (delMealsErr) {
      throw new Error(delMealsErr.message);
    }
  }

  const candidateFoodIds = currentFoodItems
    .filter((f) => DEFAULT_FOOD_NAMES.has(f.name.trim().toLowerCase()))
    .map((f) => f.id);

  let removedFoodIds: string[] = [];
  if (candidateFoodIds.length > 0) {
    // Keep any default food item still referenced by a user-created custom meal
    const { data: stillUsed } = await supabase
      .from('meal_ingredients')
      .select('food_item_id')
      .in('food_item_id', candidateFoodIds)
      .eq('user_id', userId);

    const inUseSet = new Set(
      ((stillUsed as Array<{ food_item_id: string }> | null) ?? []).map(
        (r) => r.food_item_id
      )
    );
    removedFoodIds = candidateFoodIds.filter((id) => !inUseSet.has(id));

    if (removedFoodIds.length > 0) {
      const { error: delFoodsErr } = await supabase
        .from('food_items')
        .delete()
        .in('id', removedFoodIds)
        .eq('user_id', userId);
      if (delFoodsErr) {
        throw new Error(delFoodsErr.message);
      }
    }
  }

  return { removedMealIds, removedFoodIds };
}
