export interface Exercise3DEntry {
  id: string;
  shares: number[];
}

function normalizeExerciseKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export const EXERCISE_3D_MAP: Record<string, Exercise3DEntry> = {
  "45 back extension hamstring bias": {
    "id": "machine-45-degree-back-extension",
    "shares": [
      1,
      0.9,
      0.8
    ]
  },
  "45 hyperextension glute bias": {
    "id": "machine-45-degree-back-extension",
    "shares": [
      1,
      0.9,
      0.8
    ]
  },
  "45 leg press": {
    "id": "machine-leg-press",
    "shares": [
      1,
      0.8,
      0.4,
      0.35
    ]
  },
  "alternating supinating dumbbell curl": {
    "id": "dumbbell-curl",
    "shares": [
      1,
      0.5
    ]
  },
  "arnold dumbbell press": {
    "id": "arnold-press",
    "shares": [
      1,
      0.7,
      0.7,
      0.3
    ]
  },
  "assisted pull up machine": {
    "id": "machine-assisted-pull-up",
    "shares": [
      1,
      0.8,
      0.7,
      0.4,
      0.5,
      0.3
    ]
  },
  "barbell bent over row": {
    "id": "barbell-bent-over-row",
    "shares": [
      1,
      0.9,
      0.6,
      0.6,
      0.5,
      0.4
    ]
  },
  "barbell flat bench press": {
    "id": "barbell-bench-press",
    "shares": [
      1,
      0.6,
      0.6
    ]
  },
  "barbell front squat": {
    "id": "front-squat",
    "shares": [
      1,
      0.8,
      0.4,
      0.4,
      0.35
    ]
  },
  "barbell hip thrust": {
    "id": "barbell-hip-thrust",
    "shares": [
      1,
      0.7,
      0.3,
      0.3
    ]
  },
  "barbell incline bench press 30": {
    "id": "barbell-incline-bench-press",
    "shares": [
      0.9,
      0.8,
      0.6
    ]
  },
  "barbell pendlay row": {
    "id": "pendlay-row",
    "shares": [
      1,
      0.9,
      0.6,
      0.6,
      0.5,
      0.4
    ]
  },
  "barbell power clean": {
    "id": "hang-power-clean",
    "shares": [
      1,
      0.9,
      0.7,
      0.8,
      0.5,
      0.5,
      0.4,
      0.6
    ]
  },
  "barbell reverse wrist curl": {
    "id": "barbell-wrist-curl",
    "shares": [
      1
    ]
  },
  "barbell romanian deadlift rdl": {
    "id": "barbell-romanian-deadlift",
    "shares": [
      1,
      0.9,
      0.65,
      0.4,
      0.35,
      0.3
    ]
  },
  "barbell shrug": {
    "id": "barbell-shrug",
    "shares": [
      1,
      0.4,
      0.3
    ]
  },
  "barbell stiff leg deadlift": {
    "id": "barbell-stiff-leg-deadlifts",
    "shares": [
      1,
      0.9,
      0.65,
      0.4,
      0.35,
      0.3
    ]
  },
  "barbell wrist curl seated": {
    "id": "barbell-wrist-curl",
    "shares": [
      1
    ]
  },
  "bayesian cable curl": {
    "id": "bayesian-curl",
    "shares": [
      1,
      0.5
    ]
  },
  "behind the back barbell wrist curl": {
    "id": "barbell-wrist-curl",
    "shares": [
      1
    ]
  },
  "belt squat": {
    "id": "belt-squat",
    "shares": [
      1,
      0.8,
      0.5,
      0.3
    ]
  },
  "bulgarian split squat glute bias": {
    "id": "bulgarian-split-squat",
    "shares": [
      1,
      0.9,
      0.45,
      0.4,
      0.3
    ]
  },
  "bulgarian split squat quad bias": {
    "id": "bulgarian-split-squat",
    "shares": [
      1,
      0.9,
      0.45,
      0.4,
      0.3
    ]
  },
  "cable face pull external rotation": {
    "id": "cable-rope-face-pulls",
    "shares": [
      1,
      0.8,
      0.7,
      0.3
    ]
  },
  "cable glute kickback": {
    "id": "cable-kickback",
    "shares": [
      1,
      0.6
    ]
  },
  "cable kneeling rope crunch": {
    "id": "kneeling-cable-crunch",
    "shares": [
      1,
      0.3
    ]
  },
  "cable lat prayer rope pullover": {
    "id": "cable-rope-pullover",
    "shares": [
      1,
      0.4,
      0.3,
      0.3,
      0.3
    ]
  },
  "cable pallof press": {
    "id": "cable-pallof-press",
    "shares": [
      1,
      0.9,
      0.3
    ]
  },
  "cable pull through": {
    "id": "cable-pull-through",
    "shares": [
      1,
      0.9,
      0.5
    ]
  },
  "cable rear delt cross body pull": {
    "id": "dumbbell-rear-delt-fly",
    "shares": [
      1,
      0.7,
      0.4,
      0.4
    ]
  },
  "cable rope hammer curl": {
    "id": "cable-rope-hammer-curl",
    "shares": [
      0.9,
      0.8
    ]
  },
  "cable rope triceps pushdown": {
    "id": "cable-rope-pushdown",
    "shares": [
      1,
      0.25
    ]
  },
  "cable seated chest press": {
    "id": "cable-chest-press",
    "shares": [
      1,
      0.6,
      0.6
    ]
  },
  "cable single arm cross body extension": {
    "id": "cross-body-cable-tricep-extension",
    "shares": [
      1
    ]
  },
  "cable single arm lateral raise": {
    "id": "cable-low-single-arm-lateral-raise",
    "shares": [
      1,
      0.4,
      0.4
    ]
  },
  "cable standing hip abduction": {
    "id": "standing-cable-hip-abduction",
    "shares": [
      1,
      0.7
    ]
  },
  "captain s chair hanging knee raise": {
    "id": "captains-chair-knee-raise",
    "shares": [
      1,
      0.8
    ]
  },
  "chest supported dumbbell rear delt fly": {
    "id": "dumbbell-rear-delt-fly",
    "shares": [
      1,
      0.7,
      0.4,
      0.4
    ]
  },
  "chest supported dumbbell row": {
    "id": "chest-supported-dumbbell-row",
    "shares": [
      1,
      0.9,
      0.6,
      0.6,
      0.5,
      0.4
    ]
  },
  "chest supported t bar row": {
    "id": "chest-supported-t-bar-row",
    "shares": [
      1,
      0.9,
      0.6,
      0.6,
      0.5,
      0.4
    ]
  },
  "close grip barbell bench press": {
    "id": "barbell-close-grip-bench-press",
    "shares": [
      1,
      0.7,
      0.5
    ]
  },
  "concentration curl": {
    "id": "dumbbell-concentration-curl",
    "shares": [
      1,
      0.5
    ]
  },
  "conventional barbell deadlift": {
    "id": "barbell-deadlift",
    "shares": [
      1,
      0.9,
      0.75,
      0.6,
      0.45,
      0.4,
      0.4
    ]
  },
  "cyclist barbell squat": {
    "id": "barbell-squat",
    "shares": [
      1,
      0.9,
      0.5,
      0.4,
      0.35
    ]
  },
  "dead bug loaded tempo": {
    "id": "dead-bug",
    "shares": [
      1,
      0.5,
      0.2
    ]
  },
  "dead hang grip endurance": {
    "id": "dead-hang",
    "shares": [
      1,
      0.4,
      0.3
    ]
  },
  "decline weighted crunch": {
    "id": "decline-crunch",
    "shares": [
      1,
      0.3
    ]
  },
  "deficit push up": {
    "id": "push-up",
    "shares": [
      1,
      0.8,
      0.7,
      0.4
    ]
  },
  "deficit reverse lunge": {
    "id": "bodyweight-deficit-reverse-lunge",
    "shares": [
      1,
      0.9,
      0.45,
      0.4,
      0.3
    ]
  },
  "diamond close grip push up": {
    "id": "close-grip-incline-push-up",
    "shares": [
      1,
      0.8,
      0.6
    ]
  },
  "donkey calf raise machine": {
    "id": "standing-calf-raise-machine",
    "shares": [
      1
    ]
  },
  "drag curl barbell smith": {
    "id": "barbell-drag-curl",
    "shares": [
      1,
      0.5
    ]
  },
  "dragon flag negative full": {
    "id": "bench-dragon-flag",
    "shares": [
      1,
      0.4,
      0.4
    ]
  },
  "dumbbell farmer s walk": {
    "id": "dumbbell-farmer-carry",
    "shares": [
      1,
      0.8,
      0.7,
      0.4,
      0.4
    ]
  },
  "dumbbell flat bench press": {
    "id": "dumbbell-bench-press",
    "shares": [
      1,
      0.6,
      0.6
    ]
  },
  "dumbbell flat fly": {
    "id": "dumbbell-chest-fly",
    "shares": [
      1,
      0.5,
      0.25
    ]
  },
  "dumbbell hammer curl": {
    "id": "dumbbell-hammer-curl",
    "shares": [
      0.9,
      0.8
    ]
  },
  "dumbbell incline fly": {
    "id": "dumbbell-incline-chest-fly",
    "shares": [
      1,
      0.5,
      0.25
    ]
  },
  "dumbbell incline press 30": {
    "id": "dumbbell-incline-bench-press",
    "shares": [
      0.9,
      0.8,
      0.6
    ]
  },
  "dumbbell kickback cable bench": {
    "id": "dumbbell-tricep-kickback",
    "shares": [
      1,
      0.3
    ]
  },
  "dumbbell lateral raise": {
    "id": "dumbbell-lateral-raise",
    "shares": [
      1,
      0.4,
      0.4
    ]
  },
  "dumbbell preacher curl": {
    "id": "dumbbell-preacher-curl",
    "shares": [
      1,
      0.5
    ]
  },
  "dumbbell pullover pec bias": {
    "id": "dumbbell-pullover",
    "shares": [
      1,
      0.8,
      0.4
    ]
  },
  "dumbbell romanian deadlift": {
    "id": "deficit-dumbbell-romanian-deadlift",
    "shares": [
      1,
      0.9,
      0.65,
      0.4,
      0.35,
      0.3
    ]
  },
  "dumbbell shrug slight lean": {
    "id": "dumbbell-shrug",
    "shares": [
      1,
      0.4,
      0.3
    ]
  },
  "dumbbell thruster": {
    "id": "dumbbell-thruster",
    "shares": [
      1,
      0.8,
      0.8,
      0.6,
      0.5,
      0.4
    ]
  },
  "ez bar curl": {
    "id": "ez-bar-preacher-curl",
    "shares": [
      1,
      0.5
    ]
  },
  "ez bar preacher curl": {
    "id": "ez-bar-preacher-curl",
    "shares": [
      1,
      0.5
    ]
  },
  "ez bar reverse curl": {
    "id": "ez-bar-reverse-preacher-curl",
    "shares": [
      1,
      0.7
    ]
  },
  "ez bar skullcrusher behind head": {
    "id": "ez-bar-skullcrusher",
    "shares": [
      1
    ]
  },
  "goblet squat heels elevated": {
    "id": "dumbbell-goblet-squat",
    "shares": [
      1,
      0.85,
      0.5,
      0.35
    ]
  },
  "good morning barbell": {
    "id": "good-mornings",
    "shares": [
      1,
      0.8,
      0.8,
      0.3
    ]
  },
  "hack squat calf raise": {
    "id": "squat-to-calf-raise",
    "shares": [
      1,
      0.9,
      0.8
    ]
  },
  "hack squat machine": {
    "id": "machine-hack-squat",
    "shares": [
      1,
      0.75,
      0.35
    ]
  },
  "hanging leg raise toes to bar": {
    "id": "hanging-leg-raise",
    "shares": [
      1,
      0.9,
      0.3
    ]
  },
  "high bar barbell back squat": {
    "id": "barbell-squat",
    "shares": [
      1,
      0.9,
      0.5,
      0.4,
      0.35
    ]
  },
  "high cable double biceps curl": {
    "id": "bayesian-curl",
    "shares": [
      1,
      0.5
    ]
  },
  "high to low cable chest fly": {
    "id": "cable-high-to-low-fly",
    "shares": [
      1,
      0.4
    ]
  },
  "incline dumbbell curl 45": {
    "id": "dumbbell-incline-curl",
    "shares": [
      1,
      0.5
    ]
  },
  "incline dumbbell skullcrusher": {
    "id": "dumbbell-skullcrusher",
    "shares": [
      1
    ]
  },
  "inverted bodyweight row": {
    "id": "inverted-row",
    "shares": [
      1,
      0.8,
      0.7,
      0.6,
      0.4
    ]
  },
  "jm press barbell smith": {
    "id": "jm-press",
    "shares": [
      1,
      0.5,
      0.4
    ]
  },
  "kas glute bridge": {
    "id": "glute-bridge",
    "shares": [
      1,
      0.7,
      0.3,
      0.3
    ]
  },
  "kettlebell swing russian": {
    "id": "kettlebell-swing",
    "shares": [
      1,
      0.95,
      0.6,
      0.5,
      0.4,
      0.4
    ]
  },
  "landmine single arm press": {
    "id": "single-arm-landmine-press",
    "shares": [
      1,
      0.7,
      0.7,
      0.5
    ]
  },
  "leaning dumbbell lateral raise": {
    "id": "dumbbell-lateral-raise",
    "shares": [
      1,
      0.4,
      0.4
    ]
  },
  "leg press calf press": {
    "id": "calf-press",
    "shares": [
      1
    ]
  },
  "low bar barbell back squat": {
    "id": "barbell-squat",
    "shares": [
      1,
      0.9,
      0.5,
      0.4,
      0.35
    ]
  },
  "low to high cable fly": {
    "id": "cable-high-to-low-fly",
    "shares": [
      1,
      0.4
    ]
  },
  "lying leg curl": {
    "id": "lying-leg-curl",
    "shares": [
      1,
      0.35,
      0.3
    ]
  },
  "machine crunch": {
    "id": "machine-crunch",
    "shares": [
      1,
      0.3
    ]
  },
  "machine hip thrust": {
    "id": "machine-hip-thrust",
    "shares": [
      1,
      0.7,
      0.3,
      0.3
    ]
  },
  "machine lateral raise": {
    "id": "machine-lateral-raise",
    "shares": [
      1,
      0.3,
      0.4
    ]
  },
  "machine preacher curl": {
    "id": "machine-preacher-curl",
    "shares": [
      1,
      0.5
    ]
  },
  "machine seated triceps dip": {
    "id": "machine-dips",
    "shares": [
      1,
      0.7,
      0.5
    ]
  },
  "machine shoulder press": {
    "id": "smith-machine-seated-overhead-press",
    "shares": [
      1,
      0.7,
      0.7,
      0.3
    ]
  },
  "meadows row": {
    "id": "meadows-row",
    "shares": [
      1,
      0.8,
      0.8,
      0.6,
      0.5
    ]
  },
  "mid height cable chest fly": {
    "id": "cable-bench-chest-fly",
    "shares": [
      1,
      0.5,
      0.25
    ]
  },
  "neutral grip lat pulldown": {
    "id": "neutral-grip-lat-pulldown",
    "shares": [
      1,
      0.7,
      0.8,
      0.4
    ]
  },
  "neutral grip pull up": {
    "id": "neutral-grip-pull-up",
    "shares": [
      1,
      0.8,
      0.8,
      0.6
    ]
  },
  "nordic hamstring curl eccentric": {
    "id": "nordic-hamstring-curl",
    "shares": [
      1,
      0.4,
      0.3,
      0.3
    ]
  },
  "overhead cable rope extension": {
    "id": "cable-rope-overhead-tricep-extension",
    "shares": [
      1
    ]
  },
  "pec deck machine fly": {
    "id": "machine-pec-fly",
    "shares": [
      1,
      0.5
    ]
  },
  "pendulum squat": {
    "id": "pendulum-squat-v-squat",
    "shares": [
      1,
      0.75,
      0.35
    ]
  },
  "plate pinch hold": {
    "id": "plate-pinch",
    "shares": [
      1,
      0.4
    ]
  },
  "plate loaded chest press machine": {
    "id": "machine-chest-press",
    "shares": [
      1,
      0.6,
      0.6
    ]
  },
  "plate loaded machine iso row": {
    "id": "machine-plate-loaded-t-bar-row",
    "shares": [
      1,
      0.9,
      0.6,
      0.6,
      0.5,
      0.4
    ]
  },
  "rack pull above knee": {
    "id": "barbell-rack-pull",
    "shares": [
      1,
      0.9,
      0.7,
      0.6,
      0.5,
      0.5
    ]
  },
  "reverse barbell lunge": {
    "id": "barbell-reverse-lunge",
    "shares": [
      1,
      0.9,
      0.45,
      0.4,
      0.3
    ]
  },
  "reverse crunch incline bench": {
    "id": "reverse-crunch",
    "shares": [
      1,
      0.4
    ]
  },
  "reverse pec deck rear delt fly": {
    "id": "reverse-pec-deck",
    "shares": [
      1,
      0.7,
      0.4
    ]
  },
  "rkc hardstyle plank": {
    "id": "rkc-plank",
    "shares": [
      1,
      0.8,
      0.6,
      0.4,
      0.4
    ]
  },
  "seated barbell overhead press": {
    "id": "barbell-overhead-press",
    "shares": [
      1,
      0.7,
      0.7,
      0.3
    ]
  },
  "seated cable row close neutral": {
    "id": "machine-seated-cable-row",
    "shares": [
      1,
      0.9,
      0.6,
      0.6,
      0.5,
      0.4
    ]
  },
  "seated cable row wide upper back": {
    "id": "wide-grip-seated-cable-row",
    "shares": [
      1,
      0.8,
      0.8,
      0.5,
      0.5
    ]
  },
  "seated calf raise machine": {
    "id": "machine-seated-calf-raise",
    "shares": [
      1
    ]
  },
  "seated converging chest press": {
    "id": "machine-chest-press",
    "shares": [
      1,
      0.6,
      0.6
    ]
  },
  "seated dumbbell lateral raise": {
    "id": "dumbbell-seated-full-lateral-raise",
    "shares": [
      1,
      0.6,
      0.7
    ]
  },
  "seated dumbbell shoulder press": {
    "id": "dumbbell-seated-overhead-press",
    "shares": [
      1,
      0.7,
      0.7,
      0.3
    ]
  },
  "seated hip abduction machine": {
    "id": "machine-hip-abduction",
    "shares": [
      1,
      0.8
    ]
  },
  "seated leg curl": {
    "id": "seated-leg-curl",
    "shares": [
      1,
      0.3
    ]
  },
  "seated leg extension": {
    "id": "machine-leg-extension",
    "shares": [
      1
    ]
  },
  "seated overhead dumbbell extension": {
    "id": "dumbbell-seated-overhead-tricep-extension",
    "shares": [
      1
    ]
  },
  "side plank hip lift": {
    "id": "elbow-side-plank",
    "shares": [
      1,
      0.9,
      0.4,
      0.5
    ]
  },
  "single arm cable lat pulldown": {
    "id": "single-arm-lat-pulldown",
    "shares": [
      1,
      0.7,
      0.6,
      0.3
    ]
  },
  "single arm dumbbell row": {
    "id": "dumbbell-single-arm-row",
    "shares": [
      1,
      0.9,
      0.6,
      0.6,
      0.5,
      0.4
    ]
  },
  "single arm overhead cable extension": {
    "id": "single-arm-overhead-cable-extension",
    "shares": [
      1
    ]
  },
  "single arm suitcase carry": {
    "id": "dumbbell-suitcase-carry",
    "shares": [
      1,
      0.9,
      0.8,
      0.5
    ]
  },
  "single leg dumbbell calf raise": {
    "id": "dumbbell-single-leg-calf-raise",
    "shares": [
      1
    ]
  },
  "single leg dumbbell hip thrust": {
    "id": "dumbbell-single-leg-hip-thrust",
    "shares": [
      1,
      0.8,
      0.4
    ]
  },
  "single leg dumbbell rdl": {
    "id": "single-leg-dumbbell-romanian-deadlift",
    "shares": [
      1,
      0.9,
      0.65,
      0.4,
      0.35,
      0.3,
      0.4
    ]
  },
  "single leg extension": {
    "id": "machine-leg-extension",
    "shares": [
      1
    ]
  },
  "sissy squat bodyweight assisted": {
    "id": "sissy-squat",
    "shares": [
      1,
      0.4,
      0.35
    ]
  },
  "sled push heavy drive": {
    "id": "sled-push-pull",
    "shares": [
      1,
      0.9,
      0.8,
      0.6,
      0.5,
      0.4
    ]
  },
  "slider hamstring curl": {
    "id": "hamstring-curl",
    "shares": [
      1,
      0.35
    ]
  },
  "smith machine bent over row": {
    "id": "smith-machine-bent-over-row",
    "shares": [
      1,
      0.9,
      0.6,
      0.6,
      0.5,
      0.4
    ]
  },
  "smith machine flat press": {
    "id": "smith-machine-bench-press",
    "shares": [
      1,
      0.6,
      0.6
    ]
  },
  "smith machine hip thrust": {
    "id": "machine-hip-thrust",
    "shares": [
      1,
      0.7,
      0.3,
      0.3
    ]
  },
  "smith machine incline press": {
    "id": "smith-machine-incline-bench-press",
    "shares": [
      0.9,
      0.8,
      0.6
    ]
  },
  "smith machine rdl": {
    "id": "smith-machine-sumo-romanian-deadlift",
    "shares": [
      1,
      0.8,
      0.8,
      0.5
    ]
  },
  "smith machine seated shoulder press": {
    "id": "smith-machine-seated-overhead-press",
    "shares": [
      1,
      0.7,
      0.7,
      0.3
    ]
  },
  "smith machine squat heels forward": {
    "id": "smith-machine-squat",
    "shares": [
      1,
      0.85,
      0.4,
      0.3
    ]
  },
  "smith machine standing calf raise": {
    "id": "standing-calf-raise-machine",
    "shares": [
      1
    ]
  },
  "spanish squat band": {
    "id": "band-squat",
    "shares": [
      1,
      0.85,
      0.5,
      0.35
    ]
  },
  "spider curl chest supported": {
    "id": "spider-curl",
    "shares": [
      1,
      0.5
    ]
  },
  "standing barbell curl": {
    "id": "barbell-curl",
    "shares": [
      1,
      0.5
    ]
  },
  "standing barbell overhead press": {
    "id": "barbell-overhead-press",
    "shares": [
      1,
      0.7,
      0.7,
      0.3
    ]
  },
  "standing machine calf raise": {
    "id": "standing-calf-raise-machine",
    "shares": [
      1
    ]
  },
  "standing single arm dumbbell press": {
    "id": "single-arm-dumbbell-overhead-press",
    "shares": [
      1,
      0.7,
      0.7,
      0.3,
      0.3
    ]
  },
  "standing single leg curl": {
    "id": "single-leg-slider-leg-curl",
    "shares": [
      1,
      0.7,
      0.3,
      0.3
    ]
  },
  "step up controlled eccentric": {
    "id": "dumbbell-step-up-low",
    "shares": [
      1,
      0.9,
      0.45,
      0.4,
      0.3
    ]
  },
  "straight arm cable lat pushdown": {
    "id": "straight-arm-lat-pulldown",
    "shares": [
      1,
      0.4,
      0.3,
      0.3,
      0.3
    ]
  },
  "straight bar cable pushdown": {
    "id": "cable-bar-pushdown",
    "shares": [
      1,
      0.25
    ]
  },
  "sumo barbell deadlift": {
    "id": "sumo-deadlift",
    "shares": [
      1,
      0.9,
      0.8,
      0.6,
      0.55,
      0.4
    ]
  },
  "sumo dumbbell squat": {
    "id": "dumbbell-sumo-squat",
    "shares": [
      1,
      0.95,
      0.85,
      0.4
    ]
  },
  "tibialis anterior raise": {
    "id": "tibialis-raise",
    "shares": [
      1
    ]
  },
  "trap bar deadlift": {
    "id": "trap-bar-deadlift",
    "shares": [
      1,
      0.95,
      0.6,
      0.5,
      0.5,
      0.4
    ]
  },
  "underhand supinated lat pulldown": {
    "id": "lat-pulldown",
    "shares": [
      1,
      0.7,
      0.6,
      0.4,
      0.4,
      0.3
    ]
  },
  "upright cable row wide grip": {
    "id": "cable-upright-row",
    "shares": [
      1,
      0.9,
      0.5,
      0.3
    ]
  },
  "walking dumbbell lunge": {
    "id": "walking-lunge",
    "shares": [
      1,
      0.9,
      0.45,
      0.4,
      0.3
    ]
  },
  "weighted back extension erectors": {
    "id": "back-extension",
    "shares": [
      1,
      0.9,
      0.8
    ]
  },
  "weighted chest dip forward lean": {
    "id": "parallel-bar-dips",
    "shares": [
      1,
      0.9,
      0.6
    ]
  },
  "weighted chin up": {
    "id": "chin-ups",
    "shares": [
      1,
      0.9,
      0.7,
      0.5,
      0.2
    ]
  },
  "weighted pull up": {
    "id": "weighted-pull-ups",
    "shares": [
      1,
      0.8,
      0.7,
      0.4,
      0.5,
      0.3
    ]
  },
  "weighted triceps dip upright": {
    "id": "parallel-bar-dips",
    "shares": [
      1,
      0.9,
      0.6
    ]
  },
  "wide grip lat pulldown": {
    "id": "wide-grip-lat-pulldown",
    "shares": [
      1,
      0.9,
      0.5,
      0.5,
      0.3
    ]
  }
};

export function lookupExercise3D(name: string | null | undefined): Exercise3DEntry | null {
  if (!name) return null;
  return EXERCISE_3D_MAP[normalizeExerciseKey(name)] ?? null;
}
