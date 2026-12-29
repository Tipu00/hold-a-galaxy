// Each shape fills an RGBA float array: xyz = home position, w = colour position (0 to 1).
const TAU = Math.PI * 2;
const R = Math.random;
const gauss = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(TAU * R());

function galaxy() {
  if (R() < 0.2) { // bright core
    const r = Math.abs(gauss()) * 1.25;
    const a = R() * TAU, u = R() * 2 - 1, s = Math.sqrt(1 - u * u);
    return [r * s * Math.cos(a), r * u * 0.7, r * s * Math.sin(a), Math.min(0.25, r * 0.08)];
  }
  const r = 1 + 11 * Math.pow(R(), 0.75);
  const arm = Math.floor(R() * 3) * TAU / 3;
  const spread = gauss() * (0.17 + 0.35 * R() * R());
  const a = arm + Math.log(r) * 2.3 + spread;
  return [Math.cos(a) * r, gauss() * 0.24 * (1.3 - r / 14), Math.sin(a) * r, Math.min(1, r / 12 + Math.abs(spread) * 0.3)];
}

function planet() {
  if (R() < 0.52) {
    const u = R() * 2 - 1, a = R() * TAU, s = Math.sqrt(1 - u * u), r = 4.1 + gauss() * 0.03;
    const band = 0.18 + 0.16 * Math.sin(u * 13 + Math.sin(a * 3) * 0.5);
    return [r * s * Math.cos(a), r * u, r * s * Math.sin(a), band];
  }
  let r;
  do { r = 5.4 + R() * 5.2; } while (Math.abs(r - 8.6) < 0.28 || (r < 6.3 && R() < 0.6));
  const a = R() * TAU;
  return [Math.cos(a) * r, gauss() * 0.025, Math.sin(a) * r, 0.45 + (r - 5.4) / 10];
}

function heart() {
  const t = R() * TAU, fill = Math.pow(R(), 0.28), z = gauss() * 1.5 * Math.sqrt(1.02 - fill);
  const x = 16 * Math.sin(t) ** 3;
  const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5;
  return [x * 0.46 * fill, y * 0.46 * fill, z + gauss() * 0.12, 0.1 + fill * 0.75];
}

function helix() {
  const y = (R() * 2 - 1) * 9, a = y * 0.7;
  if (R() < 0.24) { // rungs
    const step = Math.round(y / 0.75) * 0.75, b = step * 0.7, k = R() * 2 - 1;
    return [Math.cos(b) * 3.4 * k, step + gauss() * 0.03, Math.sin(b) * 3.4 * k, 0.5 + k * 0.45];
  }
  const side = R() < 0.5 ? 0 : 1, w = 0.24;
  const b = a + side * Math.PI;
  return [Math.cos(b) * 3.4 + gauss() * w, y + gauss() * w, Math.sin(b) * 3.4 + gauss() * w, side ? 0.95 : 0.08];
}

function knot() {
  const t = R() * TAU, p = 2, q = 5, tube = 0.62;
  const at = (s) => { const r = 5.6 + 2.5 * Math.cos(q * s); return [r * Math.cos(p * s), r * Math.sin(p * s), 2.9 * Math.sin(q * s)]; };
  const c = at(t), u = R() * 2 - 1, a = R() * TAU, s = Math.sqrt(1 - u * u);
  return [c[0] + tube * s * Math.cos(a), c[1] + tube * s * Math.sin(a), c[2] + tube * u, 0.5 + 0.5 * Math.sin(t * 2)];
}

// spin: turn speed. tilt: lean towards the viewer. colours: core, middle, edge.
export const SHAPES = [
  { name: 'Spiral galaxy', make: galaxy, spin: 0.11, tilt: 0.62, colours: ['#ffd9a0', '#ff5d73', '#3d7bff'] },
  { name: 'Ringed planet', make: planet, spin: 0.16, tilt: 0.38, colours: ['#ff8a3d', '#ffd9a0', '#4fd6c8'] },
  { name: 'Heart',         make: heart,  spin: 0.32, tilt: 0.0,  colours: ['#ffb199', '#ff2e55', '#ff7ab0'] },
  { name: 'DNA',           make: helix,  spin: 0.45, tilt: 0.0,  colours: ['#36e0c2', '#f4f0d8', '#ff7a45'] },
  { name: 'Knot',          make: knot,   spin: 0.25, tilt: 0.15, colours: ['#ffe08a', '#ff5fa2', '#4a8dff'] },
];

export function fill(shape, data) {
  for (let i = 0; i < data.length; i += 4) data.set(shape.make(), i);
  return data;
}
