const clamp = (x, low = 0, high = 1) => Math.max(low, Math.min(high, x));
const smooth = x => { const t = clamp(x); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const stages = [
  // Progress, altitude (m), indicated speed (km/h), pitch (radians).
  [0, 0, 0, 0], [.04, 0, 55, 0], [.10, 420, 295, .081],
  [.24, 10500, 830, .018], [.72, 10500, 830, 0],
  [.88, 2100, 410, -.055], [.97, 0, 220, .045], [1, 0, 0, 0]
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
  return {
    phase,
    stage:p>0&&p<.018?'gate':p<.031&&p>=.018?'pushback':p>=.955&&p<.982?'landing':phase,
    apronOffset:p<.018 ? 0 : p<.031 ? -38*smooth((p-.018)/.013) : p<.04 ? mix(-38,220,smooth((p-.031)/.009)) : undefined,
    travel, altitude:mix(a[1], b[1], t), velocity:mix(a[2], b[2], t), pitch:mix(a[3], b[3], t),
    bank:.035 * Math.sin(p * 38) * smooth((p - .10) / .05) * (1 - smooth((p - .87) / .08)),
    sunset:smooth((p - .57) / .36), rollout:phase === 'arrival' ? smooth((p - .97) / .03) : undefined
  };
}
