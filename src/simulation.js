// The physics runs on the graphics card: every particle is one pixel in two
// textures (position and velocity) that are updated by shaders each frame.
import * as THREE from 'three';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
import { SHAPES, fill } from './shapes.js';

const VELOCITY = /* glsl */`
uniform sampler2D home;
uniform float dt, time, spin, tilt, scale, shockAge, shockPower;
uniform vec3 shockAt;
uniform vec4 hands[2];   // xyz = position, w = grab (+) or push (-) strength

vec3 place(vec3 p) {
  float c = cos(spin), s = sin(spin);
  p = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
  c = cos(tilt); s = sin(tilt);
  return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z) * scale;
}

void main() {
  vec2 uv = gl_FragCoord.xy / resolution.xy;
  vec3 pos = texture2D(texturePosition, uv).xyz;
  vec3 vel = texture2D(textureVelocity, uv).xyz;
  float seed = fract(sin(dot(uv, vec2(127.1, 311.7))) * 43758.5453);

  vec3 toHome = place(texture2D(home, uv).xyz) - pos;
  float hold = 1.0;
  vec3 acc = vec3(0.0);

  for (int i = 0; i < 2; i++) {
    float power = hands[i].w;
    vec3 d = pos - hands[i].xyz;
    float r = length(d) + 1e-4;
    vec3 n = d / r;
    if (power > 0.0) {
      // Black hole: pull in, and swirl into a tilted disc.
      vec3 axis = normalize(vec3(0.25, 0.9, 0.42));
      float reach = 0.35 + 0.65 * exp(-r * r / 160.0);
      hold = min(hold, 1.0 - 0.94 * min(power, 1.0) * reach);
      acc -= n * power * reach * 190.0 / (r + 2.2);
      acc += cross(axis, n) * power * reach * 150.0 / (r + 1.6);
      acc -= axis * dot(d, axis) * power * 9.0 * exp(-r * r / 60.0);
      // Nothing may sit inside the horizon.
      float ring = 1.55 + seed * 1.1;
      acc += n * power * 260.0 * max(0.0, ring - r);
    } else if (power < 0.0) {
      acc -= n * power * 105.0 * exp(-r * r / 13.0);
      acc -= cross(vec3(0.0, 0.0, 1.0), n) * power * 24.0 * exp(-r * r / 22.0);
    }
  }

  acc += toHome * (9.0 + 7.0 * seed) * hold;

  // Supernova: a thin shell of force that races outwards.
  if (shockAge < 1.6) {
    vec3 d = pos - shockAt;
    float r = length(d) + 1e-4;
    float shell = exp(-pow((r - shockAge * 24.0) / 2.4, 2.0));
    vec3 jitter = vec3(fract(seed * 91.7), fract(seed * 47.3), fract(seed * 13.9)) - 0.5;
    acc += normalize(d / r + jitter * 0.9) * shell * shockPower * (0.5 + seed) * exp(-shockAge * 1.4);
  }

  // Slow drift keeps still shapes alive.
  acc += 0.9 * vec3(sin(pos.y * 0.8 + time), sin(pos.z * 0.8 + time * 1.1), sin(pos.x * 0.8 + time * 0.9));

  vel = (vel + acc * dt) * exp(-3.1 * dt);
  float speed = length(vel);
  if (speed > 60.0) vel *= 60.0 / speed;
  gl_FragColor = vec4(vel, 1.0);
}`;

const POSITION = /* glsl */`
uniform float dt;
void main() {
  vec2 uv = gl_FragCoord.xy / resolution.xy;
  vec4 p = texture2D(texturePosition, uv);
  gl_FragColor = vec4(p.xyz + texture2D(textureVelocity, uv).xyz * dt, 1.0);
}`;

export class Simulation {
  constructor(renderer, size) {
    this.size = size;
    this.gpu = new GPUComputationRenderer(size, size, renderer);
    const pos = this.gpu.createTexture();
    const vel = this.gpu.createTexture();
    for (let i = 0; i < pos.image.data.length; i += 4) {
      // Start as a wide cloud that falls into the first shape.
      const a = Math.random() * 6.283, u = Math.random() * 2 - 1, r = 14 + Math.random() * 20;
      const s = Math.sqrt(1 - u * u);
      pos.image.data.set([r * s * Math.cos(a), r * u, r * s * Math.sin(a), 1], i);
    }
    this.vel = this.gpu.addVariable('textureVelocity', VELOCITY, vel);
    this.pos = this.gpu.addVariable('texturePosition', POSITION, pos);
    this.gpu.setVariableDependencies(this.vel, [this.pos, this.vel]);
    this.gpu.setVariableDependencies(this.pos, [this.pos, this.vel]);

    this.homes = SHAPES.map((shape) => {
      const t = new THREE.DataTexture(fill(shape, new Float32Array(size * size * 4)), size, size, THREE.RGBAFormat, THREE.FloatType);
      t.needsUpdate = true;
      return t;
    });
    this.u = Object.assign(this.vel.material.uniforms, {
      home: { value: this.homes[0] }, dt: { value: 0 }, time: { value: 0 },
      spin: { value: 0 }, tilt: { value: SHAPES[0].tilt }, scale: { value: 1 },
      shockAge: { value: 9 }, shockPower: { value: 0 }, shockAt: { value: new THREE.Vector3() },
      hands: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    });
    this.pos.material.uniforms.dt = this.u.dt;
    const error = this.gpu.init();
    if (error) throw new Error(error);
  }

  shock(at, power) {
    this.u.shockAt.value.copy(at);
    this.u.shockPower.value = power;
    this.u.shockAge.value = 0;
  }

  step(dt) {
    this.u.dt.value = dt;
    this.u.time.value += dt;
    this.u.shockAge.value += dt;
    this.gpu.compute();
  }

  get positions() { return this.gpu.getCurrentRenderTarget(this.pos).texture; }
  get velocities() { return this.gpu.getCurrentRenderTarget(this.vel).texture; }
}
