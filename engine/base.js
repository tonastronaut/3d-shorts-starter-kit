// Numbers, chance and pictures painted in code: what everything else in this folder is made of.
import * as THREE from 'three';

// ---------------------------------------------------------------- numbers
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
/** 0 before `a`, 1 after `b`, soft at both ends. Most movement in this kit is made of this. */
export const smooth = (x, a = 0, b = 1) => { x = clamp((x - a) / (b - a)); return x * x * x * (x * (6 * x - 15) + 10); };
export const random = seed => () => {
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const hash = (x, y, z) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth random values between -1 and 1 at any point in space. */
export function noise(x, y = 0, z = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), s = v => v * v * (3 - 2 * v), u = s(x - X), v = s(y - Y), w = s(z - Z);
  const side = k => lerp(lerp(hash(X, Y, k), hash(X + 1, Y, k), u), lerp(hash(X, Y + 1, k), hash(X + 1, Y + 1, k), u), v);
  return lerp(side(Z), side(Z + 1), w) * 2 - 1;
}
/** Noise in several sizes at once: land, clouds, rust. */
export function rough(x, y = 0, z = 0, layers = 5) {
  let sum = 0, size = 0.5;
  for (let i = 0; i < layers; i++) { sum += noise(x, y, z) * size; x = x * 2.03 + 11; y = y * 2.03 + 5; z = z * 2.03 + 7; size /= 2; }
  return sum;
}
export const mix = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), clamp(k));

// ---------------------------------------------------------------- what the stage tells every shader, once per picture
/** `clock` is the time in the video. Anything that uses it moves by itself and still looks the same at the same moment. */
export const shared = {
  clock: { value: 0 }, caustics: { value: 0 },
  depth: { value: null }, screen: { value: new THREE.Vector2(1, 1) }, near: { value: 0.1 }, far: { value: 1000 },
  light: { value: new THREE.Vector3(0.4, 0.8, 0.4) }, lightColor: { value: new THREE.Color(1, 1, 1) }, shadeColor: { value: new THREE.Color(0.35, 0.4, 0.5) },
  fogColor: { value: new THREE.Color(0, 0, 0) }, fogNear: { value: 1e8 }, fogFar: { value: 2e8 },
};
/** Smoke, sparks and the like are drawn on this layer, after the solid things, so they can melt into them without an edge. */
export const SOFT = 1;

/** The same noise for the graphics card. `kFoot` is the size of one pixel on the surface: detail finer than that is left out, or it would flicker. */
export const NOISE = /* glsl */`
  float kFoot = 0.0;
  float kHash(ivec3 q) { uvec3 p = uvec3(q); uint h = p.x * 374761393u + p.y * 668265263u + p.z * 1440662683u; h = (h ^ (h >> 13u)) * 1274126177u; h ^= h >> 16u; return float(h) * 2.3283064e-10; }
  float kNoise(vec3 p) {
    ivec3 i = ivec3(floor(p)); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(kHash(i), kHash(i + ivec3(1,0,0)), f.x), mix(kHash(i + ivec3(0,1,0)), kHash(i + ivec3(1,1,0)), f.x), f.y),
               mix(mix(kHash(i + ivec3(0,0,1)), kHash(i + ivec3(1,0,1)), f.x), mix(kHash(i + ivec3(0,1,1)), kHash(i + ivec3(1,1,1)), f.x), f.y), f.z) * 2.0 - 1.0;
  }
  float kRough(vec3 p, int layers) {
    float sum = 0.0, size = 0.5, one = kFoot;
    for (int i = 0; i < layers; i++) {
      float seen = clamp(1.7 - 2.0 * one, 0.0, 1.0); if (seen <= 0.0) break;
      sum += kNoise(p) * size * seen; p = p * 2.03 + vec3(11.0, 5.0, 7.0); size *= 0.5; one *= 2.03;
    }
    return sum;
  }
  // Distance to the nearest point of a random scatter (x), to the second nearest (y), and a random number for the nearest (z).
  vec3 kCells(vec3 p) {
    ivec3 i = ivec3(floor(p)); vec3 f = fract(p); vec3 best = vec3(9.0, 9.0, 0.0);
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      ivec3 c = i + ivec3(x, y, z); float a = kHash(c), b = kHash(c + ivec3(71, 13, 37)), e = kHash(c + ivec3(17, 59, 83));
      float d = length(vec3(x, y, z) + vec3(a, b, e) - f);
      if (d < best.x) best = vec3(d, best.x, a); else if (d < best.y) best.y = d;
    }
    return best;
  }
  // From cold to white-hot, in light the glow can work with.
  vec3 kHeat(float k) { k = clamp(k, 0.0, 1.0); return vec3(3.4 * smoothstep(0.02, 0.6, k), 1.75 * smoothstep(0.22, 0.95, k) * k, 0.55 * pow(k, 5.0)); }
  float kCaustic(vec2 p, float t) {
    vec2 a = p + 0.35 * vec2(kNoise(vec3(p * 0.9, t * 0.5)), kNoise(vec3(p * 0.9 + 9.0, t * 0.5)));
    float x = 1.0 - abs(kNoise(vec3(a * 1.3, t * 0.45))), y = 1.0 - abs(kNoise(vec3(a * 1.3 + 31.0, -t * 0.4)));
    return pow(x * y, 6.0);
  }
`;

// ---------------------------------------------------------------- pictures painted in code
export function picture(width, height, paint, { repeat = false, color = true } = {}) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  paint(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}
/** Colors every pixel: `color(x, y)` gives [r, g, b] from 0 to 1. */
export const pixels = color => (pen, w, h) => {
  const image = pen.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const c = color(x, y);
    image.data[i] = c[0] * 255; image.data[i + 1] = c[1] * 255; image.data[i + 2] = c[2] * 255; image.data[i + 3] = 255;
  }
  pen.putImageData(image, 0, 0);
};
let grainMade;
/** Fine bumps for ground and cloth. It repeats without a seam. */
export function grain() {
  const size = 256, s = t => t * t * (3 - 2 * t);
  const wave = (x, y, n) => {
    const X = x / size * n, Y = y / size * n, a = Math.floor(X), b = Math.floor(Y), g = (i, j) => hash(i % n, j % n, n);
    return lerp(lerp(g(a, b), g(a + 1, b), s(X - a)), lerp(g(a, b + 1), g(a + 1, b + 1), s(X - a)), s(Y - b));
  };
  return grainMade ??= picture(size, size, pixels((x, y) => { const v = 0.5 * wave(x, y, 8) + 0.3 * wave(x, y, 32) + 0.2 * wave(x, y, 96); return [v, v, v]; }), { repeat: true, color: false });
}

/** Many copies of one shape, cheaply. `place(i, random, dummy, color)` puts each one down. */
export function many(count, geometry, material, place, seed = 1) {
  const mesh = new THREE.InstancedMesh(geometry, material, count), dummy = new THREE.Object3D(), color = new THREE.Color(), r = random(seed);
  for (let i = 0; i < count; i++) {
    dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); color.set('#fff');
    place(i, r, dummy, color); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); mesh.setColorAt(i, color);
  }
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  return mesh;
}
