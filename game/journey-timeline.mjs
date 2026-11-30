const clamp = (x, low = 0, high = 1) => Math.max(low, Math.min(high, x));
const smooth = x => { const t = clamp(x); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const stages = [
  // Progress, altitude (m), indicated speed (km/h), pitch (radians).
  [0, 0, 0, 0], [.04, 0, 55, 0], [.066, 0, 210, 0], [.076, 0, 246, .035], [.088, 61, 270, .110], [.10, 420, 295, .081],
  [.24, 10500, 830, .018], [.72, 10500, 830, 0],
  [.88, 2100, 410, -.055], [.94, 225, 283, -.020], [.955, 82, 255, -.008],
  [.962, 25, 243, .013], [.970, 0, 220, .050], [.978, 0, 185, 0],
  [.991, 0, 60, 0], [1, 0, 0, 0]
];
export function journeyAt(progress, distance) {
  const p = clamp(progress);
  const i = stages.findIndex((row, index) => index > 0 && p <= row[0]);
  const a = stages[i - 1], b = stages[i];
  const t = smooth((p - a[0]) / (b[0] - a[0]));
  const phase = p === 0 ? 'gate' : p < .04 ? 'taxi' : p < .10 ? 'takeoff' : p < .24 ? 'climb' :
    p < .72 ? 'cruise' : p < .88 ? 'descent' : p < .97 ? 'approach' : 'arrival';
  // Anchor travel near each runway, even for long-distance routes.
  const arrivalGate = Math.min(25, distance * .09);
  const departureGate = Math.min(12, distance * .05);
  let travel;
  if (p < .04) travel = 2 * p / .04;
  else if (p < .10) travel = mix(2, departureGate, (p - .04) / .06);
  else if (p < .88) travel = mix(departureGate, distance - arrivalGate, (p - .10) / .78);
  else travel = mix(distance - arrivalGate, distance, clamp((p - .88) / .09));
  const turn=smooth((p-.032)/.008);
  const taxiVisual=p<.04 ? {
    x:-560-22*smooth((p-.018)/.010)+152*turn,
    z:-85+85*smooth((p-.028)/.010),
    yaw:Math.PI*.47*smooth((p-.026)/.004)*(1-turn)
  }:undefined;
  const takeoffVisual=p>=.04&&p<.10? -430+850*((p-.04)/.06)**1.42 : undefined;
  const touchdown = .97;
  const rollout = clamp((p - touchdown) / (1 - touchdown));
  const landingVisual = p < .88 ? undefined :
    p < touchdown ? mix(-1530, -540, (p - .88) / (touchdown - .88)) :
    -540 + 900 * (1 - (1 - rollout) ** 1.8);
  return {
    phase,taxiVisual,takeoffVisual,landingVisual,
    stage:p>0&&p<.018?'gate':p<.031&&p>=.018?'pushback':p>=touchdown&&p<.996?'landing':p>=.962&&p<touchdown?'flare':p>=.076&&p<.088?'rotate':phase,
    apronOffset:p<.018 ? 0 : p<.031 ? -38*smooth((p-.018)/.013) : p<.04 ? mix(-38,220,smooth((p-.031)/.009)) : undefined,
    travel, altitude:mix(a[1], b[1], t), velocity:mix(a[2], b[2], t), pitch:mix(a[3], b[3], t),
    bank:.035 * Math.sin(p * 38) * smooth((p - .10) / .05) * (1 - smooth((p - .87) / .08)),
    sunset:smooth((p - .57) / .36), rollout:phase === 'arrival' ? rollout : undefined
  };
}
