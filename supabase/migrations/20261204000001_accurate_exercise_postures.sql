-- Upgrade exercise posture classifications and biomechanical SVGs
-- Adds dedicated hack_squat, shrug, rear_delt_fly, hip_adduction, and push_up diagrams,
-- and corrects misclassified seeded/custom exercises.

-- 1. Hack Squat & Pendulum Squat (excluding Hack Squat Calf Raise)
UPDATE public.exercises
SET
  posture_pattern = 'hack_squat',
  posture_frames = '{
    "floor": [[14, 106, 106, 106]],
    "rack": [[26, 20, 70, 96], [26, 20, 26, 106], [68, 106, 98, 86]],
    "start": {
      "sled": [34, 24, 52, 56],
      "joints": {
        "head": [40, 22],
        "shoulder": [46, 34],
        "hip": [58, 56],
        "knee": [72, 74],
        "ankle": [82, 96],
        "elbow": [40, 40],
        "wrist": [46, 30]
      }
    },
    "end": {
      "sled": [48, 50, 66, 82],
      "joints": {
        "head": [52, 48],
        "shoulder": [58, 60],
        "hip": [68, 80],
        "knee": [90, 74],
        "ankle": [82, 96],
        "elbow": [52, 66],
        "wrist": [58, 56]
      }
    }
  }'::jsonb,
  form_cue = CASE
    WHEN slug LIKE 'custom-hack-squat%'
      THEN 'Place feet low-to-mid on footplate, lock shoulders under pads and back flat against the carriage, drive knees over toes to full depth.'
    ELSE form_cue
  END
WHERE (LOWER(name) LIKE '%hack squat%' OR LOWER(name) LIKE '%pendulum squat%')
  AND LOWER(name) NOT LIKE '%calf%';

-- 2. Shrug & Kelso Shrug
UPDATE public.exercises
SET
  posture_pattern = 'shrug',
  posture_frames = '{
    "floor": [[16, 104, 104, 104]],
    "start": {
      "bar": [42, 72, 78, 72],
      "joints": {
        "head": [60, 24],
        "shoulder": [60, 40],
        "hip": [60, 68],
        "knee": [60, 86],
        "ankle": [60, 104],
        "elbow": [58, 56],
        "wrist": [58, 72]
      }
    },
    "end": {
      "bar": [42, 64, 78, 64],
      "joints": {
        "head": [60, 24],
        "shoulder": [60, 32],
        "hip": [60, 68],
        "knee": [60, 86],
        "ankle": [60, 104],
        "elbow": [58, 48],
        "wrist": [58, 64]
      }
    }
  }'::jsonb
WHERE LOWER(name) LIKE '%shrug%';

-- 3. Rear Delt Fly & Reverse Pec Deck
UPDATE public.exercises
SET
  posture_pattern = 'rear_delt_fly',
  posture_frames = '{
    "bench": [[44, 76, 78, 76], [70, 46, 70, 76], [60, 76, 60, 102]],
    "start": {
      "joints": {
        "head": [62, 34],
        "shoulder": [60, 46],
        "hip": [56, 74],
        "knee": [72, 78],
        "ankle": [70, 102],
        "elbow": [74, 48],
        "wrist": [90, 48]
      }
    },
    "end": {
      "joints": {
        "head": [62, 34],
        "shoulder": [60, 46],
        "hip": [56, 74],
        "knee": [72, 78],
        "ankle": [70, 102],
        "elbow": [44, 48],
        "wrist": [28, 48]
      }
    }
  }'::jsonb
WHERE LOWER(name) LIKE '%rear delt%'
   OR LOWER(name) LIKE '%reverse pec deck%';

-- 4. Hip Adduction & Hip Abduction
UPDATE public.exercises
SET
  posture_pattern = 'hip_adduction',
  posture_frames = '{
    "bench": [[34, 76, 72, 76], [34, 46, 34, 76], [52, 76, 52, 104]],
    "start": {
      "bar": [76, 66, 86, 66],
      "joints": {
        "head": [40, 36],
        "shoulder": [42, 50],
        "hip": [54, 74],
        "knee": [80, 72],
        "ankle": [82, 98],
        "elbow": [46, 66],
        "wrist": [54, 72]
      }
    },
    "end": {
      "bar": [62, 68, 72, 68],
      "joints": {
        "head": [40, 36],
        "shoulder": [42, 50],
        "hip": [54, 74],
        "knee": [66, 74],
        "ankle": [68, 98],
        "elbow": [46, 66],
        "wrist": [54, 72]
      }
    }
  }'::jsonb
WHERE LOWER(name) LIKE '%adduction%'
   OR LOWER(name) LIKE '%abduction%';

-- 5. Push-Ups
UPDATE public.exercises
SET
  posture_pattern = 'push_up',
  posture_frames = '{
    "floor": [[16, 104, 104, 104]],
    "start": {
      "joints": {
        "head": [26, 60],
        "shoulder": [38, 66],
        "hip": [66, 78],
        "knee": [84, 88],
        "ankle": [98, 98],
        "elbow": [38, 84],
        "wrist": [38, 102]
      }
    },
    "end": {
      "joints": {
        "head": [26, 84],
        "shoulder": [38, 88],
        "hip": [68, 92],
        "knee": [84, 96],
        "ankle": [98, 100],
        "elbow": [48, 82],
        "wrist": [38, 102]
      }
    }
  }'::jsonb
WHERE LOWER(name) ~ 'push-?up';

-- 6. Sumo & Trap Bar Deadlifts -> hip_hinge
UPDATE public.exercises
SET
  posture_pattern = 'hip_hinge',
  posture_frames = COALESCE(
    (SELECT posture_frames FROM public.exercises WHERE slug = 'conventional-barbell-deadlift' LIMIT 1),
    posture_frames
  )
WHERE slug IN ('sumo-barbell-deadlift', 'trap-bar-deadlift');

-- 7. Behind-the-Back Barbell Wrist Curl -> bicep_curl
UPDATE public.exercises
SET
  posture_pattern = 'bicep_curl',
  posture_frames = COALESCE(
    (SELECT posture_frames FROM public.exercises WHERE slug = 'standing-barbell-curl' LIMIT 1),
    posture_frames
  )
WHERE slug = 'behind-the-back-barbell-wrist-curl';
