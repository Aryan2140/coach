import type { PostureFrames } from '../types/database';

export const POSTURE_FRAMES_BY_PATTERN: Record<string, PostureFrames> = {
  bench_press: {
    bench: [
      [22, 82, 98, 82],
      [32, 82, 32, 98],
      [88, 82, 88, 98],
    ],
    start: {
      bar: [32, 30, 56, 30],
      joints: {
        hip: [78, 78],
        head: [30, 72],
        knee: [96, 82],
        ankle: [96, 98],
        elbow: [44, 52],
        wrist: [44, 30],
        shoulder: [44, 76],
      },
    },
    end: {
      bar: [32, 64, 56, 64],
      joints: {
        hip: [78, 78],
        head: [30, 72],
        knee: [96, 82],
        ankle: [96, 98],
        elbow: [52, 84],
        wrist: [44, 64],
        shoulder: [44, 76],
      },
    },
  },
  bent_row: {
    floor: [[16, 104, 104, 104]],
    start: {
      bar: [30, 92, 54, 92],
      joints: {
        hip: [72, 68],
        head: [34, 48],
        knee: [66, 86],
        ankle: [68, 104],
        elbow: [42, 74],
        wrist: [42, 92],
        shoulder: [44, 56],
      },
    },
    end: {
      bar: [44, 68, 68, 68],
      joints: {
        hip: [72, 68],
        head: [34, 48],
        knee: [66, 86],
        ankle: [68, 104],
        elbow: [58, 52],
        wrist: [56, 68],
        shoulder: [44, 56],
      },
    },
  },
  bicep_curl: {
    floor: [[16, 104, 104, 104]],
    start: {
      joints: {
        hip: [60, 66],
        head: [60, 24],
        knee: [60, 86],
        ankle: [60, 104],
        elbow: [58, 54],
        wrist: [56, 70],
        shoulder: [60, 36],
      },
    },
    end: {
      joints: {
        hip: [60, 66],
        head: [60, 24],
        knee: [60, 86],
        ankle: [60, 104],
        elbow: [56, 54],
        wrist: [44, 38],
        shoulder: [60, 36],
      },
    },
  },
  calf_raise: {
    bench: [
      [44, 96, 76, 96],
      [44, 96, 44, 104],
      [76, 96, 76, 104],
    ],
    start: {
      joints: {
        hip: [60, 66],
        head: [60, 24],
        knee: [60, 82],
        ankle: [60, 98],
        elbow: [58, 52],
        wrist: [58, 66],
        shoulder: [60, 36],
      },
    },
    end: {
      joints: {
        hip: [60, 58],
        head: [60, 16],
        knee: [60, 74],
        ankle: [60, 90],
        elbow: [58, 44],
        wrist: [58, 58],
        shoulder: [60, 28],
      },
    },
  },
  chest_fly: {
    bench: [
      [22, 82, 98, 82],
      [32, 82, 32, 98],
      [88, 82, 88, 98],
    ],
    start: {
      cable: [10, 68, 18, 68],
      joints: {
        hip: [78, 78],
        head: [30, 72],
        knee: [96, 82],
        ankle: [96, 98],
        elbow: [28, 76],
        wrist: [18, 68],
        shoulder: [46, 76],
      },
    },
    end: {
      cable: [10, 68, 46, 30],
      joints: {
        hip: [78, 78],
        head: [30, 72],
        knee: [96, 82],
        ankle: [96, 98],
        elbow: [48, 48],
        wrist: [46, 30],
        shoulder: [46, 76],
      },
    },
  },
  core_crunch: {
    floor: [[16, 102, 104, 102]],
    start: {
      joints: {
        hip: [66, 98],
        head: [26, 94],
        knee: [82, 78],
        ankle: [94, 102],
        elbow: [28, 86],
        wrist: [26, 92],
        shoulder: [38, 96],
      },
    },
    end: {
      joints: {
        hip: [66, 98],
        head: [44, 72],
        knee: [82, 78],
        ankle: [94, 102],
        elbow: [54, 74],
        wrist: [48, 68],
        shoulder: [48, 82],
      },
    },
  },
  dip: {
    rack: [
      [38, 56, 38, 102],
      [82, 56, 82, 102],
      [30, 56, 48, 56],
      [72, 56, 90, 56],
    ],
    start: {
      joints: {
        hip: [58, 62],
        head: [60, 22],
        knee: [54, 84],
        ankle: [52, 98],
        elbow: [46, 46],
        wrist: [44, 56],
        shoulder: [60, 34],
      },
    },
    end: {
      joints: {
        hip: [56, 78],
        head: [62, 40],
        knee: [52, 94],
        ankle: [48, 102],
        elbow: [40, 58],
        wrist: [44, 56],
        shoulder: [60, 52],
      },
    },
  },
  face_pull: {
    floor: [[16, 104, 104, 104]],
    start: {
      cable: [84, 38, 106, 36],
      joints: {
        hip: [46, 70],
        head: [44, 28],
        knee: [48, 88],
        ankle: [44, 104],
        elbow: [64, 40],
        wrist: [84, 38],
        shoulder: [44, 40],
      },
    },
    end: {
      cable: [42, 26, 106, 36],
      joints: {
        hip: [46, 70],
        head: [44, 28],
        knee: [48, 88],
        ankle: [44, 104],
        elbow: [32, 34],
        wrist: [42, 26],
        shoulder: [42, 40],
      },
    },
  },
  hanging_leg_raise: {
    rack: [[28, 16, 92, 16]],
    start: {
      joints: {
        hip: [58, 72],
        head: [58, 36],
        knee: [58, 90],
        ankle: [58, 106],
        elbow: [58, 30],
        wrist: [58, 16],
        shoulder: [58, 46],
      },
    },
    end: {
      joints: {
        hip: [58, 72],
        head: [58, 36],
        knee: [78, 62],
        ankle: [96, 56],
        elbow: [58, 30],
        wrist: [58, 16],
        shoulder: [58, 46],
      },
    },
  },
  hack_squat: {
    floor: [[14, 106, 106, 106]],
    rack: [
      [26, 20, 70, 96],
      [26, 20, 26, 106],
      [68, 106, 98, 86],
    ],
    start: {
      sled: [34, 24, 52, 56],
      joints: {
        head: [40, 22],
        shoulder: [46, 34],
        hip: [58, 56],
        knee: [72, 74],
        ankle: [82, 96],
        elbow: [40, 40],
        wrist: [46, 30],
      },
    },
    end: {
      sled: [48, 50, 66, 82],
      joints: {
        head: [52, 48],
        shoulder: [58, 60],
        hip: [68, 80],
        knee: [90, 74],
        ankle: [82, 96],
        elbow: [52, 66],
        wrist: [58, 56],
      },
    },
  },
  hip_adduction: {
    bench: [
      [34, 76, 72, 76],
      [34, 46, 34, 76],
      [52, 76, 52, 104],
    ],
    start: {
      bar: [76, 66, 86, 66],
      joints: {
        head: [40, 36],
        shoulder: [42, 50],
        hip: [54, 74],
        knee: [80, 72],
        ankle: [82, 98],
        elbow: [46, 66],
        wrist: [54, 72],
      },
    },
    end: {
      bar: [62, 68, 72, 68],
      joints: {
        head: [40, 36],
        shoulder: [42, 50],
        hip: [54, 74],
        knee: [66, 74],
        ankle: [68, 98],
        elbow: [46, 66],
        wrist: [54, 72],
      },
    },
  },
  hip_hinge: {
    floor: [[16, 104, 104, 104]],
    start: {
      bar: [42, 68, 70, 68],
      joints: {
        hip: [60, 66],
        head: [58, 24],
        knee: [58, 86],
        ankle: [60, 104],
        elbow: [56, 52],
        wrist: [56, 68],
        shoulder: [58, 36],
      },
    },
    end: {
      bar: [28, 92, 56, 92],
      joints: {
        hip: [74, 68],
        head: [32, 54],
        knee: [64, 86],
        ankle: [64, 104],
        elbow: [42, 78],
        wrist: [42, 92],
        shoulder: [42, 60],
      },
    },
  },
  hip_thrust: {
    bench: [
      [20, 68, 44, 68],
      [24, 68, 24, 102],
      [40, 68, 40, 102],
    ],
    start: {
      bar: [54, 82, 74, 82],
      joints: {
        hip: [64, 86],
        head: [34, 52],
        knee: [82, 74],
        ankle: [88, 102],
        elbow: [52, 76],
        wrist: [62, 84],
        shoulder: [44, 64],
      },
    },
    end: {
      bar: [58, 62, 78, 62],
      joints: {
        hip: [68, 66],
        head: [34, 52],
        knee: [86, 68],
        ankle: [88, 102],
        elbow: [52, 64],
        wrist: [66, 64],
        shoulder: [44, 64],
      },
    },
  },
  incline_press: {
    bench: [
      [24, 54, 68, 84],
      [68, 84, 98, 84],
      [36, 66, 36, 98],
      [88, 84, 88, 98],
    ],
    start: {
      bar: [36, 24, 60, 24],
      joints: {
        hip: [74, 80],
        head: [30, 48],
        knee: [94, 84],
        ankle: [94, 98],
        elbow: [50, 44],
        wrist: [48, 24],
        shoulder: [42, 60],
      },
    },
    end: {
      bar: [36, 48, 60, 48],
      joints: {
        hip: [74, 80],
        head: [30, 48],
        knee: [94, 84],
        ankle: [94, 98],
        elbow: [56, 66],
        wrist: [48, 48],
        shoulder: [42, 60],
      },
    },
  },
  lat_pulldown: {
    bench: [
      [44, 84, 78, 84],
      [60, 84, 60, 104],
    ],
    start: {
      bar: [36, 18, 84, 18],
      joints: {
        hip: [60, 82],
        head: [60, 46],
        knee: [74, 84],
        ankle: [74, 102],
        elbow: [52, 36],
        wrist: [52, 18],
        shoulder: [60, 58],
      },
    },
    end: {
      bar: [36, 54, 84, 54],
      joints: {
        hip: [60, 82],
        head: [60, 46],
        knee: [74, 84],
        ankle: [74, 102],
        elbow: [44, 70],
        wrist: [48, 54],
        shoulder: [60, 58],
      },
    },
  },
  lateral_raise: {
    floor: [[16, 104, 104, 104]],
    start: {
      joints: {
        hip: [60, 68],
        head: [60, 26],
        knee: [58, 86],
        ankle: [58, 104],
        elbow: [50, 56],
        wrist: [48, 72],
        shoulder: [60, 38],
      },
    },
    end: {
      joints: {
        hip: [60, 68],
        head: [60, 26],
        knee: [58, 86],
        ankle: [58, 104],
        elbow: [36, 36],
        wrist: [20, 34],
        shoulder: [60, 38],
      },
    },
  },
  leg_curl: {
    bench: [
      [26, 74, 86, 74],
      [36, 74, 36, 102],
      [76, 74, 76, 102],
    ],
    start: {
      joints: {
        hip: [66, 70],
        head: [32, 64],
        knee: [84, 72],
        ankle: [104, 74],
        elbow: [36, 80],
        wrist: [28, 74],
        shoulder: [44, 68],
      },
    },
    end: {
      joints: {
        hip: [66, 70],
        head: [32, 64],
        knee: [84, 72],
        ankle: [74, 48],
        elbow: [36, 80],
        wrist: [28, 74],
        shoulder: [44, 68],
      },
    },
  },
  leg_extension: {
    bench: [
      [34, 74, 70, 74],
      [34, 48, 34, 74],
      [52, 74, 52, 102],
    ],
    start: {
      joints: {
        hip: [56, 72],
        head: [38, 42],
        knee: [72, 72],
        ankle: [68, 98],
        elbow: [48, 66],
        wrist: [58, 72],
        shoulder: [40, 54],
      },
    },
    end: {
      joints: {
        hip: [56, 72],
        head: [38, 42],
        knee: [72, 72],
        ankle: [98, 72],
        elbow: [48, 66],
        wrist: [58, 72],
        shoulder: [40, 54],
      },
    },
  },
  leg_press: {
    bench: [
      [26, 86, 62, 86],
      [26, 58, 44, 86],
    ],
    start: {
      sled: [94, 28, 94, 56],
      joints: {
        hip: [56, 84],
        head: [30, 54],
        knee: [78, 58],
        ankle: [92, 40],
        elbow: [46, 82],
        wrist: [56, 84],
        shoulder: [40, 68],
      },
    },
    end: {
      sled: [80, 40, 80, 68],
      joints: {
        hip: [56, 84],
        head: [30, 54],
        knee: [60, 62],
        ankle: [78, 52],
        elbow: [46, 82],
        wrist: [56, 84],
        shoulder: [40, 68],
      },
    },
  },
  lunge: {
    floor: [[16, 104, 104, 104]],
    start: {
      joints: {
        hip: [58, 64],
        head: [58, 24],
        knee: [54, 84],
        ankle: [48, 104],
        elbow: [58, 52],
        wrist: [58, 68],
        shoulder: [58, 36],
      },
    },
    end: {
      joints: {
        hip: [58, 78],
        head: [58, 42],
        knee: [38, 80],
        ankle: [38, 104],
        elbow: [58, 68],
        wrist: [58, 82],
        shoulder: [58, 54],
      },
    },
  },
  overhead_press: {
    floor: [[16, 104, 104, 104]],
    start: {
      bar: [40, 42, 80, 42],
      joints: {
        hip: [60, 72],
        head: [60, 32],
        knee: [60, 88],
        ankle: [60, 104],
        elbow: [50, 58],
        wrist: [54, 42],
        shoulder: [60, 44],
      },
    },
    end: {
      bar: [40, 14, 80, 14],
      joints: {
        hip: [60, 72],
        head: [60, 32],
        knee: [60, 88],
        ankle: [60, 104],
        elbow: [56, 28],
        wrist: [58, 14],
        shoulder: [60, 44],
      },
    },
  },
  plank_carry: {
    floor: [[16, 104, 104, 104]],
    start: {
      joints: {
        hip: [66, 86],
        head: [28, 76],
        knee: [84, 92],
        ankle: [98, 100],
        elbow: [38, 98],
        wrist: [48, 100],
        shoulder: [38, 80],
      },
    },
    end: {
      joints: {
        hip: [66, 82],
        head: [28, 74],
        knee: [84, 90],
        ankle: [98, 100],
        elbow: [38, 98],
        wrist: [48, 100],
        shoulder: [38, 78],
      },
    },
  },
  pull_up: {
    rack: [[24, 18, 96, 18]],
    start: {
      joints: {
        hip: [60, 80],
        head: [60, 42],
        knee: [58, 98],
        ankle: [56, 110],
        elbow: [52, 34],
        wrist: [52, 18],
        shoulder: [60, 54],
      },
    },
    end: {
      joints: {
        hip: [60, 56],
        head: [60, 14],
        knee: [58, 76],
        ankle: [56, 90],
        elbow: [42, 40],
        wrist: [50, 18],
        shoulder: [60, 28],
      },
    },
  },
  push_up: {
    floor: [[16, 104, 104, 104]],
    start: {
      joints: {
        head: [26, 60],
        shoulder: [38, 66],
        hip: [66, 78],
        knee: [84, 88],
        ankle: [98, 98],
        elbow: [38, 84],
        wrist: [38, 102],
      },
    },
    end: {
      joints: {
        head: [26, 84],
        shoulder: [38, 88],
        hip: [68, 92],
        knee: [84, 96],
        ankle: [98, 100],
        elbow: [48, 82],
        wrist: [38, 102],
      },
    },
  },
  rear_delt_fly: {
    bench: [
      [44, 76, 78, 76],
      [70, 46, 70, 76],
      [60, 76, 60, 102],
    ],
    start: {
      joints: {
        head: [62, 34],
        shoulder: [60, 46],
        hip: [56, 74],
        knee: [72, 78],
        ankle: [70, 102],
        elbow: [74, 48],
        wrist: [90, 48],
      },
    },
    end: {
      joints: {
        head: [62, 34],
        shoulder: [60, 46],
        hip: [56, 74],
        knee: [72, 78],
        ankle: [70, 102],
        elbow: [44, 48],
        wrist: [28, 48],
      },
    },
  },
  seated_row: {
    bench: [
      [26, 84, 94, 84],
      [94, 72, 94, 102],
    ],
    start: {
      cable: [86, 58, 106, 58],
      joints: {
        hip: [44, 82],
        head: [54, 44],
        knee: [68, 82],
        ankle: [90, 86],
        elbow: [68, 58],
        wrist: [86, 58],
        shoulder: [50, 56],
      },
    },
    end: {
      cable: [48, 64, 106, 58],
      joints: {
        hip: [44, 82],
        head: [44, 42],
        knee: [68, 82],
        ankle: [90, 86],
        elbow: [32, 64],
        wrist: [48, 64],
        shoulder: [44, 54],
      },
    },
  },
  shrug: {
    floor: [[16, 104, 104, 104]],
    start: {
      bar: [42, 72, 78, 72],
      joints: {
        head: [60, 24],
        shoulder: [60, 40],
        hip: [60, 68],
        knee: [60, 86],
        ankle: [60, 104],
        elbow: [58, 56],
        wrist: [58, 72],
      },
    },
    end: {
      bar: [42, 64, 78, 64],
      joints: {
        head: [60, 24],
        shoulder: [60, 32],
        hip: [60, 68],
        knee: [60, 86],
        ankle: [60, 104],
        elbow: [58, 48],
        wrist: [58, 64],
      },
    },
  },
  squat: {
    floor: [[16, 104, 104, 104]],
    start: {
      bar: [44, 34, 76, 34],
      joints: {
        hip: [62, 66],
        head: [60, 24],
        knee: [58, 84],
        ankle: [62, 104],
        elbow: [68, 46],
        wrist: [62, 34],
        shoulder: [60, 36],
      },
    },
    end: {
      bar: [40, 58, 72, 58],
      joints: {
        hip: [74, 82],
        head: [50, 50],
        knee: [48, 84],
        ankle: [60, 104],
        elbow: [64, 68],
        wrist: [56, 58],
        shoulder: [54, 60],
      },
    },
  },
  tricep_extension: {
    floor: [[16, 104, 104, 104]],
    start: {
      cable: [72, 42, 82, 16],
      joints: {
        hip: [54, 68],
        head: [52, 26],
        knee: [54, 86],
        ankle: [54, 104],
        elbow: [58, 52],
        wrist: [72, 42],
        shoulder: [52, 38],
      },
    },
    end: {
      cable: [66, 74, 82, 16],
      joints: {
        hip: [54, 68],
        head: [52, 26],
        knee: [54, 86],
        ankle: [54, 104],
        elbow: [58, 54],
        wrist: [66, 74],
        shoulder: [52, 38],
      },
    },
  },
};

export function inferPosturePattern(input: {
  name: string;
  primary_muscle?: string;
  movement_pattern?: string;
  equipment?: string;
}): string {
  const name = input.name.toLowerCase();
  const muscle = (input.primary_muscle ?? '').toLowerCase();
  const pattern = (input.movement_pattern ?? '').toLowerCase();

  if (/(calf|calves|tibialis)/.test(name)) return 'calf_raise';
  if (/(hack\s*squat|pendulum\s*squat)/.test(name)) return 'hack_squat';
  if (/leg\s*press/.test(name)) return 'leg_press';
  if (/(lunge|split\s*squat|step-?up)/.test(name)) return 'lunge';
  if (/squat/.test(name)) return 'squat';
  if (/(leg\s*curl|hamstring\s*curl|nordic)/.test(name)) return 'leg_curl';
  if (/(adduction|abduction)/.test(name)) return 'hip_adduction';
  if (/leg\s*extension/.test(name)) return 'leg_extension';
  if (/shrug/.test(name)) return 'shrug';
  if (/(hip\s*thrust|glute\s*bridge)/.test(name)) return 'hip_thrust';
  if (/wrist\s*curl/.test(name)) return 'bicep_curl';
  if (
    /(deadlift|rdl|sldl|good\s*morning|back\s*extension|hyperextension|pull-through|swing|rack\s*pull)/.test(
      name
    )
  ) {
    return 'hip_hinge';
  }
  if (/(incline.*press|chest\s*press)/.test(name)) return 'incline_press';
  if (/bench\s*press/.test(name)) return 'bench_press';
  if (/(rear\s*delt|reverse\s*pec\s*deck)/.test(name)) return 'rear_delt_fly';
  if (/(face\s*pull|pallof|woodchopper)/.test(name)) return 'face_pull';
  if (/(fly|pec\s*deck)/.test(name)) return 'chest_fly';
  if (/(pull-?up|chin-?up|dead\s*hang)/.test(name)) return 'pull_up';
  if (/(pulldown|lat\s*prayer|pullover)/.test(name)) return 'lat_pulldown';
  if (/(cable\s*row|seated\s*row|iso\s*row|inverted.*row)/.test(name)) return 'seated_row';
  if (/(upright.*row|lateral\s*raise)/.test(name)) return 'lateral_raise';
  if (/\brow\b/.test(name)) return 'bent_row';
  if (/\bdip\b/.test(name)) return 'dip';
  if (/(tricep|pushdown|skullcrusher|kickback|jm\s*press)/.test(name)) return 'tricep_extension';
  if (/(shoulder\s*press|overhead\s*press|arnold|landmine.*press)/.test(name)) {
    return 'overhead_press';
  }
  if (/(hanging.*raise|knee\s*raise|toes\s*to\s*bar)/.test(name)) return 'hanging_leg_raise';
  if (/(crunch|dead\s*bug|dragon\s*flag)/.test(name)) return 'core_crunch';
  if (/push-?up/.test(name)) return 'push_up';
  if (/(plank|rollout|\bwalk\b|carry|pinch|sled)/.test(name)) return 'plank_carry';
  if (/curl/.test(name)) return 'bicep_curl';

  // Fallback by movement pattern
  if (/squat/.test(pattern)) return 'squat';
  if (/hinge/.test(pattern)) return 'hip_hinge';
  if (/lunge/.test(pattern)) return 'lunge';
  if (/incline/.test(pattern)) return 'incline_press';
  if (/horizontal\s*push/.test(pattern)) return 'bench_press';
  if (/vertical\s*push/.test(pattern)) return 'overhead_press';
  if (/vertical\s*pull/.test(pattern)) return 'lat_pulldown';
  if (/horizontal\s*pull/.test(pattern)) return 'seated_row';
  if (/flexion/.test(pattern) && muscle.includes('hamstring')) return 'leg_curl';
  if (/extension/.test(pattern) && muscle.includes('tricep')) return 'tricep_extension';
  if (/extension/.test(pattern) && muscle.includes('quad')) return 'leg_extension';

  // Fallback by primary muscle
  if (muscle.includes('quad')) return 'squat';
  if (muscle.includes('hamstring')) return 'hip_hinge';
  if (muscle.includes('glute')) return 'hip_thrust';
  if (muscle.includes('adductor')) return 'hip_adduction';
  if (muscle.includes('chest') || muscle.includes('pec')) return 'bench_press';
  if (muscle.includes('back') || muscle.includes('lat')) return 'seated_row';
  if (muscle.includes('trap')) return 'shrug';
  if (muscle.includes('shoulder') || muscle.includes('delt')) return 'overhead_press';
  if (muscle.includes('tricep')) return 'tricep_extension';
  if (muscle.includes('calv') || muscle.includes('calf')) return 'calf_raise';
  if (muscle.includes('core') || muscle.includes('ab')) return 'core_crunch';
  if (muscle.includes('full')) return 'squat';
  if (muscle.includes('bicep') || muscle.includes('forearm')) return 'bicep_curl';

  return 'squat';
}

export function getPostureTemplate(input: {
  name: string;
  primary_muscle?: string;
  movement_pattern?: string;
  equipment?: string;
}): { posture_pattern: string; posture_frames: PostureFrames } {
  const posture_pattern = inferPosturePattern(input);
  const posture_frames =
    POSTURE_FRAMES_BY_PATTERN[posture_pattern] ?? POSTURE_FRAMES_BY_PATTERN.squat;
  return { posture_pattern, posture_frames };
}
