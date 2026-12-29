import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Simulation } from './simulation.js';
import { SHAPES } from './shapes.js';
import { HandTracker } from './tracking.js';

const $ = (id) => document.getElementById(id);
const say = (text) => { $('status').textContent = text; };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const params = new URLSearchParams(location.search);

const canvas = $('space');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch {
  say('This needs WebGL 2. Try a recent version of Chrome, Edge, Firefox or Safari.');
  throw new Error('WebGL 2 is not available');
}
const phone = matchMedia('(pointer: coarse)').matches;
const size = Math.min(768, Math.max(64, Number(params.get('size')) || (phone ? 224 : 360)));
renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.5 : 1.75));
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#050409');
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
const sim = new Simulation(renderer, size);

// ---- Particles -----------------------------------------------------------
const refs = new Float32Array(size * size * 3);
for (let i = 0; i < size * size; i++) refs.set([(i % size + 0.5) / size, (Math.floor(i / size) + 0.5) / size, 0], i * 3);
const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(refs, 3));
const look = SHAPES[0].colours.map((c) => new THREE.Color(c));
const material = new THREE.ShaderMaterial({
  uniforms: {
    positions: { value: null }, velocities: { value: null }, home: { value: null },
    colours: { value: look }, pixel: { value: 1 }, glow: { value: (360 * 360) / (size * size) },
  },
  vertexShader: /* glsl */`
    uniform sampler2D positions, velocities, home;
    uniform vec3 colours[3];
    uniform float pixel;
    varying vec3 tint;
    varying float alpha;
    void main() {
      vec4 view = modelViewMatrix * vec4(texture2D(positions, position.xy).xyz, 1.0);
      float speed = length(texture2D(velocities, position.xy).xyz);
      float seed = fract(sin(dot(position.xy, vec2(12.99, 78.23))) * 43758.5);
      float k = texture2D(home, position.xy).w;
      tint = k < 0.5 ? mix(colours[0], colours[1], k * 2.0) : mix(colours[1], colours[2], k * 2.0 - 1.0);
      tint = mix(tint, vec3(1.0, 0.72, 0.42), smoothstep(8.0, 34.0, speed) * 0.7);
      float star = step(0.992, seed);
      alpha = 0.2 + 0.16 * seed + star * 0.6;
      gl_PointSize = pixel * (1.0 + seed * 1.1 + star * 2.6) * 26.0 / max(1.0, -view.z);
      gl_Position = projectionMatrix * view;
    }`,
  fragmentShader: /* glsl */`
    uniform float glow;
    varying vec3 tint;
    varying float alpha;
    void main() {
      float d = length(gl_PointCoord - 0.5) * 2.0;
      gl_FragColor = vec4(tint, alpha * min(glow, 2.0) * smoothstep(1.0, 0.1, d));
    }`,
  transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
});
const points = new THREE.Points(geometry, material);
points.frustumCulled = false;
scene.add(points);

// ---- Black holes: a dark disc with a thin ring of light --------------------
// They live in their own scene, drawn after the glow so the centre stays black.
const front = new THREE.Scene();
const holes = [0, 1].map(() => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShaderMaterial({
    uniforms: { power: { value: 0 } },
    vertexShader: 'varying vec2 p; void main(){ p = uv * 6.0 - 3.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform float power; varying vec2 p;
      void main() {
        float r = length(p), edge = 1.25 * power;
        float dark = smoothstep(edge, edge - 0.12, r);
        float ring = exp(-pow((r - edge - 0.05) / 0.06, 2.0)) * (0.75 + 0.45 * p.x / max(r, 0.01));
        gl_FragColor = vec4(vec3(1.0, 0.74, 0.45) * ring * 2.4, clamp(dark + ring, 0.0, 1.0) * smoothstep(0.02, 0.3, power));
      }`,
    transparent: true, depthTest: false, depthWrite: false,
  }));
  front.add(mesh);
  return mesh;
});

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.65, 0.12));
const frontPass = new RenderPass(front, camera);
frontPass.clear = false;
composer.addPass(frontPass);
composer.addPass(new OutputPass());

const overlay = $('hands');
const ink = overlay.getContext('2d');
let halfH = 12, halfW = 12;
function resize() {
  const w = innerWidth, h = innerHeight;
  camera.aspect = w / h;
  // Pull back on narrow screens so the whole shape stays visible.
  camera.position.z = 26 * Math.max(1, 1.15 / camera.aspect);
  camera.updateProjectionMatrix();
  halfH = Math.tan(THREE.MathUtils.degToRad(25)) * camera.position.z;
  halfW = halfH * camera.aspect;
  renderer.setSize(w, h, false);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(w, h);
  material.uniforms.pixel.value = renderer.getPixelRatio() * h / 720;
  overlay.width = w * renderer.getPixelRatio();
  overlay.height = h * renderer.getPixelRatio();
}
addEventListener('resize', resize);
resize();

// ---- Control -------------------------------------------------------------
let shape = 0, mode = 'demo', shapeClock = 0, targetScale = 1, spread = null;
const wanted = SHAPES[0].colours.map((c) => new THREE.Color(c));
const slots = [0, 1].map(() => ({ at: new THREE.Vector3(), aim: new THREE.Vector3(), gesture: 'none', power: 0, charge: 0, peace: 0, live: false }));
const pointer = { x: 0.5, y: 0.5, down: false, inside: false };
const tracker = new HandTracker($('cam'));

function setShape(i, burst = true) {
  shape = (i + SHAPES.length) % SHAPES.length;
  sim.u.home.value = sim.homes[shape];
  SHAPES[shape].colours.forEach((c, k) => wanted[k].set(c));
  $('shape-name').textContent = SHAPES[shape].name;
  shapeClock = 0;
  if (burst) sim.shock(new THREE.Vector3(), calm ? 60 : 260);
}

function drive(slot, seen, x, y, gesture, dt) {
  const s = slots[slot];
  if (seen) {
    s.aim.set((x * 2 - 1) * halfW, (1 - y * 2) * halfH, 0);
    if (!s.live) s.at.copy(s.aim);
    s.at.lerp(s.aim, 1 - Math.exp(-14 * dt));
  }
  s.live = seen;
  const now = seen ? gesture : 'none';
  if (s.gesture === 'grab' && now !== 'grab' && s.charge > 0.25) {
    sim.shock(s.at, (calm ? 0.3 : 1) * (240 + 420 * Math.min(1, s.charge / 2)));
  }
  s.charge = now === 'grab' ? s.charge + dt : 0;
  s.peace = now === 'peace' ? s.peace + dt : 0;
  if (s.peace > 0.35) { s.peace = -Infinity; setShape(shape + 1); }
  s.gesture = now;
  const goal = now === 'grab' ? 1 : now === 'open' ? -1 : now === 'stir' ? -0.45 : 0;
  s.power += (goal - s.power) * (1 - Math.exp(-(goal === 0 ? 9 : 5) * dt));
  sim.u.hands.value[slot].set(s.at.x, s.at.y, s.at.z, Math.abs(s.power) < 0.02 ? 0 : s.power);
}

function control(dt, now) {
  if (mode === 'hands') {
    let hands = [];
    try { hands = tracker.read(now); } catch (error) { console.error(error); useMouse('Hand tracking stopped, so the mouse is in control.'); return; }
    for (const slot of [0, 1]) {
      const h = hands.find((q) => q.slot === slot);
      drive(slot, !!h, h?.x, h?.y, h?.gesture, dt);
    }
    const [a, b] = slots;
    if (a.gesture === 'open' && b.gesture === 'open') {
      // Two open palms: stretch the shape instead of pushing it.
      const gap = a.at.distanceTo(b.at);
      spread ??= { gap, scale: targetScale };
      targetScale = THREE.MathUtils.clamp(spread.scale * gap / Math.max(1, spread.gap), 0.35, 2.2);
      sim.u.hands.value.forEach((v) => { v.w = 0; });
    } else spread = null;
    say(hands.length ? '' : 'Show your hands to the camera');
    drawHands(hands);
  } else if (mode === 'mouse') {
    drive(0, pointer.inside, pointer.x, pointer.y, pointer.down ? 'grab' : 'stir', dt);
    drive(1, false, 0, 0, 'none', dt);
  } else {
    // Before anyone takes over, show what it can do.
    const t = shapeClock;
    drive(0, t > 6 && t < 9.5, 0.62, 0.42, 'grab', dt);
    if (t > 14) setShape(shape + 1);
  }
}

function drawHands(hands) {
  const { width: w, height: h } = overlay, px = renderer.getPixelRatio();
  ink.clearRect(0, 0, w, h);
  for (const hand of hands) {
    ink.strokeStyle = hand.gesture === 'grab' ? '#ffb46bcc' : '#fff3e455';
    ink.fillStyle = hand.gesture === 'grab' ? '#ffb46b' : '#fff3e4bb';
    ink.lineWidth = 1.5 * px;
    ink.beginPath();
    for (const { start, end } of tracker.bones) {
      ink.moveTo(hand.points[start].x * w, hand.points[start].y * h);
      ink.lineTo(hand.points[end].x * w, hand.points[end].y * h);
    }
    ink.stroke();
    for (const p of hand.points) { ink.beginPath(); ink.arc(p.x * w, p.y * h, 2.6 * px, 0, 7); ink.fill(); }
  }
}

const HELP = {
  hands: [['Pinch or fist', 'black hole'], ['Let go', 'supernova'], ['Open palm', 'push the stars'], ['Peace sign', 'next shape'], ['Two open palms', 'stretch or shrink']],
  mouse: [['Move', 'stir the stars'], ['Hold', 'black hole'], ['Let go', 'supernova'], ['Space', 'next shape'], ['Scroll', 'zoom']],
};
function enter(next) {
  mode = next;
  $('intro').classList.add('gone');
  $('hud').hidden = false;
  $('switch').textContent = next === 'hands' ? 'Use mouse' : 'Use my hands';
  $('help').replaceChildren(...HELP[next].map(([k, v]) => {
    const li = document.createElement('li'), b = document.createElement('b');
    b.textContent = k; li.append(b, `: ${v}`); return li;
  }));
  $('shape-name').textContent = SHAPES[shape].name;
}
function useMouse(message = '') {
  tracker.stop();
  ink.clearRect(0, 0, overlay.width, overlay.height);
  enter('mouse');
  say(message);
}
async function useHands() {
  const buttons = [$('use-hands'), $('switch')];
  buttons.forEach((b) => { b.disabled = true; });
  say('Starting the camera and loading the hand model…');
  try { await tracker.start(); enter('hands'); say(''); }
  catch (error) {
    console.error(error);
    const why = { NotAllowedError: 'Camera access was blocked. Allow it in the address bar, then try again.', NotFoundError: 'No camera was found.', NotReadableError: 'Another app is using the camera.' };
    const network = /fetch|import/i.test(error.message) && 'The hand model could not be downloaded. Check your connection.';
    useMouse(`${why[error.name] || network || error.message || 'Hand tracking could not start.'} The mouse is in control for now.`);
  } finally { buttons.forEach((b) => { b.disabled = false; }); }
}

$('use-hands').onclick = useHands;
$('use-mouse').onclick = () => useMouse();
$('switch').onclick = () => (mode === 'hands' ? useMouse() : useHands());
$('next').onclick = () => setShape(shape + 1);
$('hide').onclick = () => { $('hide').textContent = $('hud').classList.toggle('quiet') ? 'Show text' : 'Hide text'; };
$('photo').onclick = () => {
  composer.render();
  canvas.toBlob((blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'hold-a-galaxy.png'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
};
const move = (e) => { pointer.x = e.clientX / innerWidth; pointer.y = e.clientY / innerHeight; pointer.inside = true; };
canvas.addEventListener('pointermove', move);
canvas.addEventListener('pointerdown', (e) => { if (mode === 'demo') useMouse(); move(e); pointer.down = true; canvas.setPointerCapture(e.pointerId); });
const lift = (e) => { pointer.down = false; if (e.pointerType === 'touch') pointer.inside = false; };
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('pointerleave', () => { pointer.inside = false; });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); targetScale = THREE.MathUtils.clamp(targetScale * Math.exp(-e.deltaY * 0.001), 0.35, 2.2); }, { passive: false });
addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || e.target.closest?.('button')) return;
  e.preventDefault();
  if (mode === 'demo') useMouse();
  setShape(shape + 1);
});

// ---- Main loop -----------------------------------------------------------
let before = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.033, Math.max(0.001, (now - before) / 1000));
  before = now;
  shapeClock += dt;
  control(dt, now);

  const s = SHAPES[shape], ease = 1 - Math.exp(-3 * dt);
  sim.u.spin.value += s.spin * dt * (calm ? 0.4 : 1);
  sim.u.tilt.value += (s.tilt - sim.u.tilt.value) * ease;
  sim.u.scale.value += (targetScale - sim.u.scale.value) * ease;
  look.forEach((c, i) => c.lerp(wanted[i], ease));
  sim.step(dt);

  material.uniforms.positions.value = sim.positions;
  material.uniforms.velocities.value = sim.velocities;
  material.uniforms.home.value = sim.u.home.value;
  holes.forEach((mesh, i) => {
    const power = Math.max(0, slots[i].power);
    mesh.visible = power > 0.02;
    mesh.position.copy(slots[i].at);
    mesh.material.uniforms.power.value = power;
  });
  composer.render(dt);
}
requestAnimationFrame(frame);
