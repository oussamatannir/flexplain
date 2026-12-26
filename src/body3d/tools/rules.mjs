// What each movement has to show to be the exercise it is called, in the usual coaching form. Each rule gives
// [what, passed, value]. `t` holds the helpers from check.mjs.
const cm = (m) => `${(m * 100).toFixed(1)} cm`, deg = (d) => `${d.toFixed(0)} deg`, DEG = 180 / Math.PI;
const within = (what, v, low, high, unit = deg) => [what, v >= low && v <= high, `${unit(v)} (${unit(low)} to ${unit(high)})`];
const holds = (what, ok, value) => [what, ok, value];

// ---- shared measures
const flatBack = (t, most = 10) => within('back bend against its rest shape', t.highest((q) => Math.abs(t.spineBend(q))), 0, most);
/** The rig's own elbow angle: 0 is as straight as this body gets. */
const elbow = (t, q, s = '_r') => q.angles['forearm' + s].flexion;
const knee = (t, q, s = '_r') => t.bend(t.at(q, 'thigh' + s), t.at(q, 'shin' + s), t.at(q, 'foot' + s));
/** Bend at the hip in the line from shoulder over hip to ankle: 0 is one straight line. */
const line = (t, q) => t.bend(t.middle(q, 'upper_arm'), t.middle(q, 'thigh'), t.middle(q, 'foot'));
const straightArms = (t, q, most = 20) => within('elbow bend with straight arms', elbow(t, q), 0, most);
/** Upper arm away from the trunk, seen across it. */
const flare = (t, q) => {
  const down = t.middle(q, 'thigh').sub(t.middle(q, 'upper_arm')), arm = t.at(q, 'forearm_r').clone().sub(t.at(q, 'upper_arm_r'));
  return down.angleTo(arm) * DEG;
};
const plumb = (t, q) => { const f = t.at(q, 'forearm_r').clone().sub(t.palm(q, '_r')); return Math.acos(Math.min(1, Math.abs(f.y) / f.length())) * DEG; };
const square = (t, q) => t.middle(q, 'upper_arm').sub(t.middle(q, 'thigh')).angleTo(t.at(q, 'forearm_r').clone().sub(t.at(q, 'hand_r'))) * DEG;
const path = (t, k = 0) => { const z = t.all((q) => q.props[k].position.z); return Math.max(...z) - Math.min(...z); };
const lowestSkin = (t, q, main) => Math.min(...t.skin(q).filter((v) => main.test(v.main)).map((v) => v.p.y));

const squat = (low, high) => (t) => {
  const thigh = (q) => t.above(t.at(q, 'shin_l'), t.at(q, 'thigh_l')), bottom = t.pick((q) => -thigh(q));
  const k = t.at(bottom, 'shin_l'), toe = t.at(bottom, 'toes_l'), foot = t.at(bottom, 'foot_l'), hip = t.at(bottom, 'thigh_l');
  const track = Math.atan2(toe.x - foot.x, toe.z - foot.z) - Math.atan2(k.x - hip.x, k.z - hip.z);
  return [
    within('thigh at the bottom, above level', thigh(bottom), -25, 0),
    within('back above level at the bottom', t.trunk(bottom), low, high),
    within('knee direction against toe direction', track * DEG, -15, 15),
    within('knee bend standing', knee(t, t.poses[0]), 0, 25), flatBack(t),
  ];
};
const pushUp = (chest) => (t) => {
  const low = t.pick((q) => -t.middle(q, 'upper_arm').y), high = t.pick((q) => t.middle(q, 'upper_arm').y);
  return [
    within('body line, furthest from straight', t.highest((q) => line(t, q)), 0, 10), straightArms(t, high),
    within('chest above the surface at the lowest point', Math.min(...t.skin(low).filter((v) => /^spine/.test(v.main) && v.p.z > t.palm(low, '_r').z - 0.06).map((v) => v.p.y)) - chest, 0, 0.06, cm),
    within('upper arm against the trunk at the bottom', flare(t, low), 30, 70),
    within('forearm against the trunk at the bottom', square(t, low), 65, 115), flatBack(t),
  ];
};
const benchPress = (incline, touch) => (t) => {
  const top = t.pick((q) => q.props[0].position.y), low = t.pick((q) => -q.props[0].position.y);
  const chest = Math.max(...t.skin(low).filter((v) => /^spine|pelvis/.test(v.main) && Math.abs(v.p.z - low.props[0].position.z) < 0.03).map((v) => v.p.y));
  return [
    within('back above level', t.lowest(t.trunk), incline - 5, incline + 6), straightArms(t, top),
    within(touch ? 'bar above the chest at the bottom' : 'dumbbells above the chest at the bottom', low.props[0].position.y - chest, touch ? 0.01 : -0.08, touch ? 0.04 : 0.05, cm),
    within('upper arm against the trunk at the bottom', flare(t, low), 40, 78), within('forearm off plumb at the bottom', plumb(t, low), 0, 15),
    within('hands over the shoulders at the top, ahead', t.palm(top, '_r').z - t.at(top, 'upper_arm_r').z, -0.08, 0.1, cm),
  ];
};
const pullUp = (t) => {
  const top = t.pick((q) => t.at(q, 'head').y), hang = t.pick((q) => -t.at(q, 'head').y), bar = t.movement.props[0].y;
  const chin = lowestSkin(t, top, /^head/);
  return [
    straightArms(t, hang, 20), within('chin above the bar at the top', chin - bar, 0, 0.12, cm),
    within('feet above the floor', t.lowest((q) => lowestSkin(t, q, /^(foot|toes)/)), 0.02, 2, cm),
  ];
};
const press = (t) => {
  const top = t.pick((q) => t.palm(q, '_r').y), low = t.pick((q) => -t.palm(q, '_r').y), ankle = (q) => (t.at(q, 'foot_l').z + t.at(q, 'toes_l').z) / 2;
  return [
    straightArms(t, top, 20), within('hands above the shoulders at the bottom', t.palm(low, '_r').y - t.at(low, 'upper_arm_r').y, -0.02, 0.1, cm),
    within('lean back, most', t.highest((q) => 90 - t.trunk(q)), 0, 12), within('knee bend', t.highest((q) => knee(t, q)), 0, 12),
    within('load over the middle of the foot at the top', t.palm(top, '_r').z - ankle(top), -0.07, 0.05, cm), flatBack(t),
  ];
};

export const RULES = {
  squat: squat(42, 65),
  'goblet-squat': (t) => [...squat(48, 70)(t), within('dumbbell from the chest', Math.min(...[0, 60].map((i) => { const q = t.poses[i], p = q.props[0].position; return Math.min(...t.skin(q).filter((v) => /^spine/.test(v.main)).map((v) => v.p.distanceTo(p))); })), 0.05, 0.14, cm)],
  'back-squat': (t) => {
    const mid = (q) => (t.at(q, 'foot_l').z + t.at(q, 'toes_l').z) / 2, off = t.all((q) => q.props[0].position.z - mid(q));
    return [...squat(45, 60)(t), holds('bar over the middle of the foot', Math.max(...off.map(Math.abs)) <= .05, `${cm(Math.min(...off))} to ${cm(Math.max(...off))}`)];
  },
  'one-arm-row': (t) => {
    const past = (q) => { const hip = t.at(q, 'thigh_r'), a = t.at(q, 'upper_arm_r').clone().sub(hip).setX(0).normalize(), e = t.at(q, 'forearm_r').clone().sub(hip); return a.z * e.y - a.y * e.z; };
    return [
      within('back above level, least', t.lowest(t.trunk), 30, 45), within('back above level, most', t.highest(t.trunk), 30, 45), flatBack(t),
      holds('elbow past the line of the trunk at the top', t.highest(past) > 0, cm(t.highest(past))),
      holds('arm hangs at the bottom', past(t.poses[0]) < -.15, cm(past(t.poses[0]))),
    ];
  },
  'push-up': pushUp(0), 'hands-raised-push-up': pushUp(0.43),
  'pike-push-up': (t) => {
    const low = t.pick((q) => -t.middle(q, 'upper_arm').y), head = t.skin(low).filter((v) => v.main === 'head').reduce((a, b) => (b.p.y < a.p.y ? b : a)).p, hands = t.palm(low, '_r');
    return [
      within('bend at the hips, least', t.lowest((q) => line(t, q)), 70, 120), straightArms(t, t.poses[0]),
      within('head above the floor at the lowest point', head.y, -0.01, 0.06, cm), within('head ahead of the hands', head.z - hands.z, 0, 0.2, cm),
      within('knee bend, most', t.highest((q) => knee(t, q)), 0, 35),
    ];
  },
  plank: (t) => [within('body line, furthest from straight', t.highest((q) => line(t, q)), 0, 10), within('elbow under the shoulder, ahead', t.at(t.poses[0], 'forearm_r').z - t.at(t.poses[0], 'upper_arm_r').z, -0.05, 0.05, cm), flatBack(t)],
  'glute-bridge': (t) => {
    const top = t.pick((q) => q.hips.y), start = t.poses[0];
    return [
      within('shoulder, hip and knee at the top, from straight', t.bend(t.middle(top, 'upper_arm'), t.middle(top, 'thigh'), t.middle(top, 'shin')), 0, 10),
      within('knee bend at the top', knee(t, top), 75, 105), within('hips rise', top.hips.y - start.hips.y, 0.15, 0.3, cm),
      within('shoulder blades above the floor', t.highest((q) => lowestSkin(t, q, /^scapula|^spine_05/)), -0.02, 0.035, cm),
    ];
  },
  crunch: (t) => {
    const top = t.pick((q) => t.at(q, 'neck_01').y), start = t.poses[0], low = (q) => lowestSkin(t, q, /^(pelvis|spine_01|spine_02)/);
    return [
      within('shoulder blades leave the floor', lowestSkin(t, top, /^scapula/), 0.03, 0.2, cm), within('lower back stays down', low(top), -0.015, 0.02, cm),
      within('trunk curl', t.spineBend(top) - t.spineBend(start), 25, 60),
      within('hips stay', top.hips.distanceTo(start.hips), 0, 0.02, cm),
    ];
  },
  'lying-leg-raise': (t) => {
    const leg = (q) => t.above(t.middle(q, 'thigh'), t.middle(q, 'foot'));
    return [within('legs above level at the top', t.highest(leg), 80, 95), within('legs above level at the bottom', t.lowest(leg), 5, 20), within('knee bend', t.highest((q) => knee(t, q)), 0, 15),
      within('lower back above the floor, most', t.highest((q) => lowestSkin(t, q, /^(pelvis|spine_01|spine_02)/)), -0.015, 0.02, cm)];
  },
  'russian-twist': (t) => {
    const turn = (q) => { const a = t.at(q, 'upper_arm_l').clone().sub(t.at(q, 'upper_arm_r')); return Math.atan2(a.z, a.x) * DEG; };
    return [within('shoulders turn to one side', t.highest(turn), 25, 60), within('and to the other', -t.lowest(turn), 25, 60), within('back above level', t.lowest(t.trunk), 40, 65), flatBack(t, 15)];
  },
  'floor-w-raise': (t) => {
    const top = t.pick((q) => t.at(q, 'forearm_r').y), start = t.poses[0], up = (j) => t.at(top, j).y - t.at(start, j).y;
    return [within('elbows rise', up('forearm_r'), 0.05, 0.25, cm), within('hands rise', up('hand_r'), 0.08, 0.3, cm), within('chest stays low, rise', up('spine_05'), -0.01, 0.04, cm), within('elbow bend at the top', elbow(t, top), 60, 120), within('upper arm against the trunk at the top', flare(t, top), 40, 85)];
  },
  lunge: (t) => {
    const low = t.pick((q) => -q.hips.y), shin = 90 - t.above(t.at(low, 'foot_l'), t.at(low, 'shin_l'));
    return [within('back knee above the floor at the bottom', lowestSkin(t, low, /^shin_r|^thigh_r/), 0.005, 0.08, cm), within('front knee bend', knee(t, low, '_l'), 80, 110), within('front shin off plumb', shin, 0, 20),
      within('back above level at the bottom', t.trunk(low), 75, 95), within('knee bend standing', knee(t, t.poses[0]), 0, 15), flatBack(t)];
  },
  'dumbbell-romanian-deadlift': (t) => {
    const low = t.pick((q) => -t.trunk(q));
    return [within('back above level at the bottom', t.trunk(low), 10, 40), within('knee bend at the bottom', knee(t, low), 10, 35), within('hips go back', t.poses[0].hips.z - low.hips.z, 0.15, 0.35, cm), within('hips drop', t.poses[0].hips.y - low.hips.y, 0, 0.12, cm),
      within('dumbbells from the front of the shin or thigh', Math.max(...[0, 30, 55].map((i) => { const q = t.poses[i], p = q.props[0].position; return Math.min(...t.skin(q).filter((v) => /^(thigh|shin)/.test(v.main)).map((v) => v.p.distanceTo(p))); })), 0.03, 0.13, cm), within('elbow bend', t.highest((q) => elbow(t, q)), 0, 20), flatBack(t)];
  },
  deadlift: (t) => {
    const start = t.poses[0], top = t.pick((q) => q.props[0].position.y), mid = (q) => (t.at(q, 'foot_l').z + t.at(q, 'toes_l').z) / 2, off = t.all((q) => q.props[0].position.z - mid(q));
    return [within('bar height at the start (plates on the floor)', start.props[0].position.y, 0.215, 0.235, cm), holds('bar over the middle of the foot', Math.max(...off.map(Math.abs)) <= .05, `${cm(Math.min(...off))} to ${cm(Math.max(...off))}`),
      within('back above level at the start', t.trunk(start), 20, 45), within('hips above the knees at the start', t.at(start, 'thigh_r').y - t.at(start, 'shin_r').y, 0.03, 0.25, cm),
      within('shoulders ahead of the bar at the start', t.at(start, 'upper_arm_r').z - start.props[0].position.z, -0.02, 0.1, cm), within('stands tall at the top', line(t, top), 0, 10), within('elbow bend', t.highest((q) => elbow(t, q)), 0, 20), flatBack(t)];
  },
  'bent-over-row': (t) => {
    const top = t.pick((q) => q.props[0].position.y), start = t.poses[0];
    return [within('back above level, least', t.lowest(t.trunk), 20, 50), within('back moves by', t.highest(t.trunk) - t.lowest(t.trunk), 0, 8), straightArms(t, start, 20),
      within('bar from the stomach at the top', Math.min(...t.skin(top).filter((v) => /^(pelvis|spine)/.test(v.main)).map((v) => Math.hypot(v.p.y - top.props[0].position.y, v.p.z - top.props[0].position.z))), 0.005, 0.06, cm), flatBack(t)];
  },
  'overhead-press': (t) => [...press(t), within('bar sways front to back', path(t), 0, 0.16, cm),
    within('bar from the face, least', Math.min(...[10, 14, 18, 22, 26].map((i) => { const q = t.poses[i], p = q.props[0].position; return Math.min(...t.skin(q).filter((v) => /^(head|neck)/.test(v.main) && Math.abs(v.p.x) < .3).map((v) => Math.hypot(v.p.y - p.y, v.p.z - p.z))); })), 0.02, 0.15, cm)],
  'dumbbell-shoulder-press': press,
  'barbell-bench-press': benchPress(0, true), 'dumbbell-bench-press': benchPress(0, false), 'incline-dumbbell-press': benchPress(30, false),
  'lateral-raise': (t) => {
    const top = t.pick((q) => t.palm(q, '_r').y), arm = t.above(t.at(top, 'upper_arm_r'), t.at(top, 'hand_r')), a = t.at(top, 'hand_r').clone().sub(t.at(top, 'upper_arm_r'));
    return [within('arm above level at the top', arm, -10, 8), within('arm in front of the shoulder line', Math.atan2(a.z, -a.x) * DEG, 5, 35), within('elbow bend', t.highest((q) => elbow(t, q)), 5, 30), within('trunk moves', t.highest(t.trunk) - t.lowest(t.trunk), 0, 3)];
  },
  'biceps-curl': (t) => {
    const top = t.pick((q) => t.palm(q, '_r').y), e = t.all((q) => t.at(q, 'forearm_r'));
    return [straightArms(t, t.poses[0], 20), within('elbow bend at the top', elbow(t, top), 115, 150), within('elbow moves', Math.max(...e.map((p) => p.distanceTo(e[0]))), 0, 0.06, cm), within('trunk moves', t.highest(t.trunk) - t.lowest(t.trunk), 0, 3)];
  },
  'chin-up': pullUp, 'pull-up': pullUp,
  'slow-lowering-chin-up': (t) => {
    const n = t.poses.length, d = t.movement.duration, chin = (q) => lowestSkin(t, q, /^head/) - t.movement.props[0].y, hang = t.pick((q) => -t.at(q, 'head').y);
    const y = t.all((q) => t.at(q, 'head').y), high = Math.max(...y), last = y.lastIndexOf(high) > n * 0.7 ? 0 : y.lastIndexOf(high), down = ((t.poses.indexOf(hang) - Math.max(last, Math.round((1 / d) * n))) / n) * d;
    return [within('chin above the bar at the start', chin(t.poses[0]), 0, 0.12, cm), within('seconds of lowering', down, 3, 5, (v) => `${v.toFixed(1)} s`), straightArms(t, hang, 20)];
  },
};
