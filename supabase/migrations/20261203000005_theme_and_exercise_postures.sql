-- Add theme preference column and fix misplaced exercise posture diagrams

alter table public.user_preferences
  add column if not exists theme text not null default 'carbon'
  check (theme in ('carbon', 'iron', 'chalk', 'terminal', 'editorial'));

with canonical_slugs(pattern, template_slug) as (
  values
    ('bench_press', 'barbell-flat-bench-press'),
    ('bent_row', 'barbell-bent-over-row'),
    ('bicep_curl', 'standing-barbell-curl'),
    ('calf_raise', 'standing-machine-calf-raise'),
    ('chest_fly', 'pec-deck-machine-fly'),
    ('core_crunch', 'machine-crunch'),
    ('dip', 'machine-seated-triceps-dip'),
    ('face_pull', 'cable-face-pull-external-rotation'),
    ('hanging_leg_raise', 'captains-chair-hanging-knee-raise'),
    ('hip_hinge', 'barbell-romanian-deadlift-rdl'),
    ('hip_thrust', 'barbell-hip-thrust'),
    ('incline_press', 'barbell-incline-bench-press-30'),
    ('lat_pulldown', 'wide-grip-lat-pulldown'),
    ('lateral_raise', 'dumbbell-lateral-raise'),
    ('leg_curl', 'lying-leg-curl'),
    ('leg_extension', 'seated-leg-extension'),
    ('leg_press', '45-leg-press'),
    ('lunge', 'walking-dumbbell-lunge'),
    ('overhead_press', 'seated-dumbbell-shoulder-press'),
    ('plank_carry', 'rkc-hardstyle-plank'),
    ('pull_up', 'weighted-pull-up'),
    ('seated_row', 'seated-cable-row-close-neutral'),
    ('squat', 'high-bar-barbell-back-squat'),
    ('tricep_extension', 'straight-bar-cable-pushdown')
),
templates as (
  select cs.pattern, e.posture_frames
  from canonical_slugs cs
  join public.exercises e on e.slug = cs.template_slug
),
slug_fixes(slug_pattern, target_pattern) as (
  values
    -- Custom exercises created earlier with default bicep_curl posture
    ('custom-hack-squat-%', 'leg_press'),
    ('custom-ab-crunch-%', 'core_crunch'),
    ('custom-barbell-bench-press-%', 'bench_press'),
    ('custom-bodyweight-pull-up-%', 'pull_up'),
    ('custom-hamstring-curl-%', 'leg_curl'),
    ('custom-hip-adduction-machine-%', 'leg_extension'),
    ('custom-incline-chest-press-%', 'incline_press'),
    ('custom-kelso-shrug-%', 'hip_hinge'),
    ('custom-lat-pulldown-%', 'lat_pulldown'),
    ('custom-leg-extension-%', 'leg_extension'),
    ('custom-machine-cable-row-flared-elbows-%', 'seated_row'),
    ('custom-machine-chest-fly-%', 'chest_fly'),
    ('custom-rear-delt-fly-%', 'face_pull'),
    ('custom-seated-calf-raise-%', 'calf_raise'),
    ('custom-standing-calf-raise-%', 'calf_raise'),
    ('custom-single-arm-tricep-extension-%', 'tricep_extension'),
    ('custom-stiff-leg-deadlift-sldl-%', 'hip_hinge'),
    -- Misclassified seeded exercises
    ('seated-leg-curl', 'leg_curl'),
    ('nordic-hamstring-curl-eccentric', 'leg_curl'),
    ('slider-hamstring-curl', 'leg_curl'),
    ('sissy-squat-bodyweight-assisted', 'squat'),
    ('donkey-calf-raise-machine', 'calf_raise'),
    ('spider-curl-chest-supported', 'bicep_curl'),
    ('incline-dumbbell-curl-45', 'bicep_curl'),
    ('high-cable-double-biceps-curl', 'bicep_curl'),
    ('reverse-crunch-incline-bench', 'core_crunch'),
    ('dragon-flag-negative-full', 'core_crunch'),
    ('overhead-cable-rope-extension', 'tricep_extension'),
    ('seated-overhead-dumbbell-extension', 'tricep_extension'),
    ('single-arm-overhead-cable-extension', 'tricep_extension'),
    ('ez-bar-skullcrusher-behind-head', 'tricep_extension'),
    ('incline-dumbbell-skullcrusher', 'tricep_extension'),
    ('dumbbell-kickback-cable-bench', 'tricep_extension'),
    ('jm-press-barbell-smith', 'tricep_extension'),
    ('cable-lat-prayer-rope-pullover', 'lat_pulldown'),
    ('straight-arm-cable-lat-pushdown', 'lat_pulldown'),
    ('inverted-bodyweight-row', 'seated_row'),
    ('upright-cable-row-wide-grip', 'lateral_raise'),
    ('cable-standing-hip-abduction', 'leg_extension')
)
update public.exercises e
set
  posture_pattern = sf.target_pattern,
  posture_frames = t.posture_frames
from slug_fixes sf
join templates t on t.pattern = sf.target_pattern
where e.slug like sf.slug_pattern;
