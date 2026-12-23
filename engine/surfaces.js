// What things are made of. Every surface here has uneven color and real bumps, worked out in 3D from the shape itself:
// no pictures, no seams, no repeating, and it works on any shape without preparation.
//   new THREE.Mesh(anyShape, surface('wood', { color: '#8a5a32', size: 0.5 }))
import * as THREE from 'three';
import { NOISE, shared } from './base.js';

// Each kind: `color`, `size` (meters, how big its pattern is), `bump` (how deep, as a share of size), what light does to it
// (`look`), and three small formulas. p: the place on the surface divided by size. h: height there. c: the color so far.
const KINDS = {
  rock: { color: '#8b8178', size: 1, bump: 0.16, look: { roughness: 0.95 },
    height: 'float r = kRough(p * 1.4, 7); float k = abs(kRough(p * 0.9 + 20.0, 4)); return r * 0.9 - 0.14 * (1.0 - smoothstep(0.0, 0.05, k)) * smoothstep(0.0, 0.3, kRough(p * 0.5 + 60.0, 3));',
    paint: 'c *= 0.95 + 0.75 * h + 0.16 * kRough(p * 0.35 + 7.0, 3); c = mix(c, c * vec3(1.12, 0.98, 0.84), smoothstep(-0.1, 0.4, kRough(p * 0.6 + 40.0, 3)));' },
  soil: { color: '#5b4030', size: 0.5, bump: 0.14, look: { roughness: 1 },
    height: 'vec3 k = kCells(p * 5.0); return 0.7 * kRough(p * 3.0, 6) + 0.3 * step(0.8, k.z) * (1.0 - smoothstep(0.1, 0.42, k.x + 0.3 * kNoise(p * 9.0)));',
    paint: 'vec3 k = kCells(p * 5.0); c *= 0.9 + 0.9 * kRough(p * 3.0, 6) + 0.2 * kRough(p * 0.4, 3); c = mix(c, mix(c, vec3(0.3, 0.26, 0.22), 0.7) * (0.3 + k.z * 0.7), step(0.8, k.z) * (1.0 - smoothstep(0.28, 0.4 + kFoot * 5.0, k.x + 0.3 * kNoise(p * 9.0))));' },
  sand: { color: '#d8b98a', size: 1, bump: 0.05, look: { roughness: 1 },
    height: 'return 0.5 * sin((p.x * 1.0 + 0.45 * p.z + 1.3 * kRough(p * 0.5, 3)) * 14.0) * (0.55 + 0.45 * kNoise(p * 0.7)) * clamp(1.6 - 8.0 * kFoot, 0.0, 1.0) + 0.5 * kRough(p * 12.0, 3);',
    paint: 'c *= 0.96 + 0.09 * h + 0.14 * kRough(p * 0.4, 4) + 0.1 * kNoise(p * 90.0) * clamp(1.5 - 90.0 * kFoot, 0.0, 1.0);' },
  snow: { color: '#e4ebf2', size: 2, bump: 0.06, look: { roughness: 0.75, sheen: 0.5, sheenColor: '#bcd4ff', sheenRoughness: 0.5 },
    height: 'return kRough(p, 6);', paint: 'c *= 0.97 + 0.16 * h; c = mix(c, c * vec3(0.82, 0.92, 1.08), smoothstep(0.1, -0.4, h));' },
  ice: { color: '#a9d3e6', size: 1.5, bump: 0.03, look: { roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08 },
    height: 'float k = abs(kRough(p * 1.3, 4)); return 0.5 * kRough(p, 5) - 0.4 * (1.0 - smoothstep(0.0, 0.03, k));',
    paint: 'float k = abs(kRough(p * 1.3, 4)); c = mix(c, vec3(0.9, 0.97, 1.0), 0.7 * (1.0 - smoothstep(0.0, 0.05, k)) + 0.35 * smoothstep(0.0, 0.5, kRough(p * 0.8 + 9.0, 5))); c = mix(c, c * vec3(0.35, 0.62, 0.8), 0.6 * smoothstep(0.1, -0.4, kRough(p * 0.5, 3)));',
    gloss: 'r += 0.25 * smoothstep(0.0, 0.4, kRough(p * 2.0, 4));' },
  grass: { color: '#4d7a2c', size: 1, bump: 0.12, look: { roughness: 0.95 },
    height: 'return kRough(p * vec3(9.0, 2.0, 9.0), 4) + 0.4 * kRough(p, 3);',
    paint: 'c *= 0.95 + 0.8 * kRough(p * vec3(9.0, 2.0, 9.0), 4); c = mix(c, c * vec3(1.35, 1.12, 0.6), smoothstep(-0.2, 0.4, kRough(p * 0.4, 4)));' },
  leaf: { color: '#4f8f35', size: 0.4, bump: 0.05, look: { roughness: 0.7 },
    height: 'return kRough(p * 3.0, 4);', paint: 'c *= 0.95 + 0.5 * kRough(p, 5);' },
  wood: { color: '#9a6a3f', size: 0.4, bump: 0.02, look: { roughness: 0.62 },        // the grain runs along `along`
    height: 'vec3 q = vec3(p.x, p.y * 0.07, p.z); float a = length(q.xz + 0.35 * vec2(kNoise(q * 1.5), kNoise(q * 1.5 + 9.0))) * 9.0 + 1.6 * kRough(q * 2.0, 3); return 0.4 * sin(a) + 0.7 * kRough(vec3(p.x * 24.0, p.y * 0.9, p.z * 24.0), 3);',
    paint: 'c *= 0.92 + 0.34 * h + 0.25 * kRough(vec3(p.x, p.y * 0.1, p.z) * 1.2 + 5.0, 3); c = mix(c, c * vec3(0.5, 0.4, 0.33), smoothstep(0.35, 0.75, -h));',
    gloss: 'r += 0.14 * h;' },
  bark: { color: '#6b4d38', size: 0.35, bump: 0.2, look: { roughness: 1 },
    height: 'vec3 q = vec3(p.x, p.y * 0.25, p.z); return 0.9 - 1.9 * abs(kRough(q * 2.2, 5));', paint: 'c *= 0.35 + 0.8 * h;' },
  brick: { color: '#a4573f', size: 1, bump: 0.02, look: { roughness: 0.92 },         // `size` 1 is a real brick wall; 8 and a gray makes castle stone
    height: 'vec4 b = kBrick(p); return b.x * (0.75 + 0.35 * kRough(p * 9.0, 4)) + 0.2 * b.y;',
    paint: 'vec4 b = kBrick(p); c *= 0.72 + 0.5 * b.y + 0.4 * kRough(p * 5.0, 5); c = mix(vec3(0.5, 0.47, 0.42) * (0.8 + 0.4 * kRough(p * 8.0, 3)), c, b.x); c *= 0.95 + 0.35 * kRough(p * 0.25, 3);' },
  roof: { color: '#a65238', size: 1, bump: 0.05, look: { roughness: 0.85 },
    height: 'vec2 t = kTile(p); return t.x;', paint: 'vec2 t = kTile(p); c *= (0.55 + 0.45 * t.x) * (0.75 + 0.45 * t.y) + 0.25 * kRough(p * 3.0, 4);' },
  concrete: { color: '#a7a49d', size: 2, bump: 0.012, look: { roughness: 0.9 },
    height: 'vec3 k = kCells(p * 9.0); return kRough(p * 5.0, 5) - 0.5 * step(0.8, k.z) * (1.0 - smoothstep(0.08, 0.22, k.x));',
    paint: 'c *= 0.95 + 0.3 * kRough(p * 0.8, 6) - 0.18 * smoothstep(0.1, 0.5, kRough(vec3(p.x * 2.5, p.y * 0.25, p.z * 2.5), 4)) + 0.12 * h;' },
  plaster: { color: '#e2d5bd', size: 1.5, bump: 0.012, look: { roughness: 0.95 },
    height: 'return kRough(p * 4.0, 6);', paint: 'c *= 0.97 + 0.2 * kRough(p * 0.7, 5) + 0.08 * h; c = mix(c, c * vec3(0.72, 0.66, 0.58), 0.55 * smoothstep(0.12, 0.5, kRough(p * vec3(1.0, 0.4, 1.0) + 3.0, 5)));' },
  marble: { color: '#e6e1d8', size: 1.2, bump: 0.002, look: { roughness: 0.28, clearcoat: 0.4 },
    height: 'return kRough(p, 3);',
    paint: 'float v = abs(kRough(p * 0.9 + 0.6 * vec3(kRough(p * 1.3, 4)), 5)); c = mix(c * vec3(0.3, 0.29, 0.31), c, 0.3 + 0.7 * smoothstep(0.0, 0.09, v)); c *= 0.95 + 0.16 * kRough(p * 2.0, 4);' },
  metal: { color: '#b9bec4', size: 0.6, bump: 0.002, look: { roughness: 0.32, metalness: 1 },
    height: 'return kRough(vec3(p.x * 2.0, p.y * 40.0, p.z * 2.0), 3);', paint: 'c *= 0.92 + 0.2 * kRough(p * 1.2, 5);',
    gloss: 'r += 0.3 * kRough(p * 1.7, 6) + 0.1 * h;' },
  gold: { color: '#e8b04a', size: 0.4, bump: 0.008, look: { roughness: 0.24, metalness: 1 },
    height: 'return kRough(p * 3.0, 4);', paint: 'c *= 0.94 + 0.2 * kRough(p, 4);', gloss: 'r += 0.25 * kRough(p * 2.0, 5);' },
  copper: { color: '#c0744a', size: 0.7, bump: 0.01, look: { roughness: 0.36, metalness: 1 },
    height: 'return kRough(p * 3.0, 4);', paint: 'k = smoothstep(0.02, 0.3, kRough(p * 1.3, 6)); c = mix(c, vec3(0.25, 0.5, 0.42), 0.8 * k);', gloss: 'r += 0.5 * k;', shine: 'm *= 1.0 - 0.85 * k;' },
  rust: { color: '#8f9498', size: 0.8, bump: 0.02, look: { roughness: 0.42, metalness: 1 },
    height: 'float s = smoothstep(-0.05, 0.12, kRough(p * 1.3, 6)); return 0.35 * s + 0.4 * s * kRough(p * 9.0, 4);',
    paint: 'k = smoothstep(-0.05, 0.12, kRough(p * 1.3, 6)); c = mix(c * (0.9 + 0.2 * kRough(p * 2.0, 3)), mix(vec3(0.16, 0.06, 0.035), vec3(0.52, 0.2, 0.07), 0.5 + 0.9 * kRough(p * 5.0, 4)), k);',
    gloss: 'r = mix(r, 0.95, k);', shine: 'm *= 1.0 - k;' },
  paint: { color: '#c8402f', size: 1, bump: 0.003, look: { roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.16 },      // painted metal: machines, cars, ships
    height: 'return kRough(p * 2.0, 4);', paint: 'c *= 0.95 + 0.16 * kRough(p * 0.9, 5); k = smoothstep(0.27, 0.36, kRough(p * 2.4 + 8.0, 6)); c = mix(c, c * 0.45, 0.7 * k);', gloss: 'r += 0.35 * k + 0.12 * kRough(p * 1.5, 4);' },
  plastic: { color: '#e0a92e', size: 0.5, bump: 0.002, look: { roughness: 0.38, clearcoat: 0.25, clearcoatRoughness: 0.3 },
    height: 'return kRough(p * 8.0, 3);', paint: 'c *= 0.97 + 0.08 * kRough(p, 4);', gloss: 'r += 0.14 * kRough(p * 2.0, 4);' },
  rubber: { color: '#26272a', size: 0.4, bump: 0.01, look: { roughness: 0.85 },
    height: 'return kRough(p * 8.0, 4);', paint: 'c *= 0.95 + 0.4 * kRough(p, 5); c += 0.02 * smoothstep(0.1, 0.4, kRough(p * 0.8, 4));' },
  fabric: { color: '#6d7fa8', size: 0.25, bump: 0.02, look: { roughness: 1, sheen: 0.9, sheenRoughness: 0.5 },
    height: 'float s = clamp(1.6 - 120.0 * kFoot, 0.0, 1.0); return 0.12 * s * (sin(p.x * 150.0) * sin(p.y * 150.0) + sin(p.z * 150.0) * sin(p.y * 150.0)) + 0.9 * kRough(p * 0.8, 3);', paint: 'c *= 0.96 + 0.16 * h + 0.12 * kRough(p * 3.0, 4);' },
  skin: { color: '#c98d6b', size: 0.3, bump: 0.006, look: { roughness: 0.52, sheen: 0.25, sheenColor: '#ff9a78', sheenRoughness: 0.45 },
    height: 'vec3 k = kCells(p * 16.0); return 0.6 * k.x + 0.5 * kRough(p * 4.0, 4);',
    paint: 'c *= 0.97 + 0.16 * kRough(p * 1.4, 5); c = mix(c, c * vec3(1.08, 0.86, 0.82), smoothstep(-0.05, 0.4, kRough(p * 0.7 + 4.0, 3)));', gloss: 'r += 0.16 * kRough(p * 3.0, 4);' },
  flesh: { color: '#b0423c', size: 0.5, bump: 0.035, look: { roughness: 0.42, clearcoat: 0.8, clearcoatRoughness: 0.22, sheen: 0.8, sheenColor: '#ff6a5a', sheenRoughness: 0.5 },      // inside a body: wet, with veins
    height: 'float v = abs(kRough(p * 0.8 + 3.0, 4)); return 0.7 * kRough(p * 1.5, 5) + 0.35 * (1.0 - smoothstep(0.0, 0.07, v));',
    paint: 'float v = abs(kRough(p * 0.8 + 3.0, 4)); c *= 0.95 + 0.5 * kRough(p * 1.5, 5); c = mix(c, c * vec3(0.55, 0.3, 0.55), 0.75 * (1.0 - smoothstep(0.01, 0.055, v))); c = mix(c, vec3(0.86, 0.62, 0.42), 0.4 * smoothstep(0.12, 0.42, kRough(p * 0.9 + 30.0, 4)));' },
  scales: { color: '#6f8f7a', size: 0.5, bump: 0.03, look: { roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 },       // fish, reptiles, dragons
    height: 'vec3 k = kCells(p * 7.0); return smoothstep(0.0, 0.28, k.y - k.x);', paint: 'vec3 k = kCells(p * 7.0); c *= (0.45 + 0.6 * smoothstep(0.0, 0.25, k.y - k.x)) * (0.75 + 0.5 * k.z) + 0.25 * kRough(p * 0.8, 3);' },
  fur: { color: '#9b7350', size: 0.3, bump: 0.12, look: { roughness: 1, sheen: 1, sheenRoughness: 0.35 },
    height: 'return kRough(vec3(p.x * 14.0, p.y * 3.0, p.z * 14.0) + kRough(p * 1.2, 3) * 3.0, 4);', paint: 'c *= 0.95 + 0.75 * h + 0.3 * kRough(p * 0.7, 4);' },
  bone: { color: '#e3d6ba', size: 0.4, bump: 0.02, look: { roughness: 0.55, sheen: 0.4, sheenColor: '#ffdcae' },
    height: 'return kRough(p * vec3(3.0, 0.8, 3.0), 6);', paint: 'c *= 0.95 + 0.35 * h; c = mix(c, c * vec3(0.72, 0.55, 0.38), smoothstep(0.05, 0.45, kRough(p + 6.0, 5)));' },
  windows: { color: '#8f8b84', size: 1, bump: 0.05, look: { roughness: 0.85 }, set: { lit: 0.15 }, head: 'uniform float lit;',       // an office front; `lit` is the share of windows with the light on
    height: 'return -kPane(p).x;', paint: 'k = kPane(p).x; float a = kPane(p).y; c *= 0.94 + 0.25 * kRough(p * vec3(0.5, 0.12, 0.5), 5); c = mix(c, vec3(0.045, 0.07, 0.095) * (0.6 + a), k);', gloss: 'r = mix(r, 0.07, k);',
    light: 'vec4 q = kPane(p); e3 += q.x * step(1.0 - lit, q.y) * vec3(1.5, 0.95, 0.42) * (0.35 + 0.9 * q.z);' },
  // Lava, molten metal, a star, a potion: it glows and it moves. `heat` 0 is dark crust with glowing cracks, 1 is all liquid. `flow` is meters a second.
  molten: { color: '#1d1412', size: 1, bump: 0.12, look: { roughness: 0.7 }, set: { heat: 0.55, flow: [0, 0, 0], tint: '#ffffff', shine: 1 },
    height: 'vec3 q = kMelt(p); float e = kPlates(q); return smoothstep(0.0, 0.4, e - heat * 0.55) * (0.8 + 0.6 * kRough(q * 3.0, 5));',
    paint: 'c *= 0.8 + 0.9 * kRough(kMelt(p) * 4.0, 4);',
    light: 'vec3 q = kMelt(p); float e = kPlates(q), n = kRough(q * 1.7 + 0.8 * kRough(q * 1.1, 3), 6); float open = 1.0 - smoothstep(0.02, 0.3, e - heat * 0.85 + 0.07 - 0.2 * n); float hot = open * clamp(0.36 + 0.3 * heat + 0.85 * n, 0.0, 1.0) + 0.1 * heat * (1.0 - open); e3 += kHeat(hot) * tint * shine * 0.8;' },
};
const HELPERS = /* glsl */`
  // The flat place on a wall: along it and up it, whichever way it faces.
  vec2 kWall(vec3 p) { return abs(kN.x) > abs(kN.z) ? vec2(p.z, p.y) : abs(kN.y) > 0.8 ? p.xz : p.xy; }
  vec4 kBrick(vec3 p) {              // x: 1 on the brick, 0 in the joint; y: a random number for the brick
    vec2 w = kWall(p) / vec2(0.24, 0.08); float row = floor(w.y); w.x += 0.5 * mod(row, 2.0);
    vec2 f = fract(w), edge = min(f, 1.0 - f) * vec2(3.0, 1.0); float soft = 0.12 + kFoot / 0.08;
    return vec4(smoothstep(0.03, 0.03 + soft, min(edge.x, edge.y) + 0.05 * kRough(p * 20.0, 3)), kHash(ivec3(floor(w.x), row, 3)), 0.0, 0.0);
  }
  vec2 kTile(vec3 p) {               // overlapping roof tiles
    vec2 w = (abs(kN.x) > abs(kN.z) ? vec2(p.z, length(vec2(p.x, p.y))) : vec2(p.x, length(vec2(p.z, p.y)))) / vec2(0.22, 0.3); float row = floor(w.y); w.x += 0.5 * mod(row, 2.0);
    vec2 f = fract(w); return vec2((1.0 - 0.55 * f.y) * smoothstep(0.0, 0.14, min(f.x, 1.0 - f.x)) , kHash(ivec3(floor(w.x), row, 5)));
  }
  vec4 kPane(vec3 p) {               // windows in rows. x: 1 on the glass; y, z: two random numbers for each
    vec2 one = vec2(2.1, 3.3), w = kWall(p) / one, f = fract(w), e = min(f, 1.0 - f) * one; ivec3 id = ivec3(floor(w), abs(kN.x) > abs(kN.z) ? 7 : 11); float s = 0.03 + kFoot;
    return vec4(smoothstep(0.24, 0.24 + s, e.x) * smoothstep(0.6, 0.6 + s, e.y) * step(abs(kN.y), 0.5) * (0.35 + 0.65 * smoothstep(0.02, 0.02 + s, abs(f.x - 0.5) * one.x)), kHash(id), kHash(id + ivec3(5, 3, 1)), 0.0);
  }
`;
const MELT = /* glsl */`
  uniform float heat; uniform vec3 flow; uniform vec3 tint; uniform float shine;
  vec3 kMelt(vec3 p) { vec3 q = p - flow * kClock / kSize; q += 0.55 * vec3(kNoise(q * 0.8 + vec3(0.0, 0.0, kClock * 0.12)), kNoise(q * 0.8 + 17.0), kNoise(q * 0.8 + 31.0 + kClock * 0.1)); return q; }
  float kPlates(vec3 q) { vec3 k = kCells(q * 1.15); return k.y - k.x + 0.25 * kRough(q * 2.6, 4); }
`;

/** Adds the kit's pattern to any standard material. Used by `surface`, and by the cutaway. */
export function pattern(material, { key, size, bump, height, paint = '', gloss = '', shine = '', light = '', head = '', uniforms = {}, vertexHead = '', vertex = '' }) {
  material.userData.size = { value: size };
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before?.(shader, renderer);
    Object.assign(shader.uniforms, uniforms, { kSize: material.userData.size, kBumps: { value: bump }, kClock: shared.clock, kCaustics: shared.caustics });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 kP; varying vec3 kN; varying vec3 kW; ${vertexHead}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 s = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)); kP = position * s; kN = normal; vec4 w = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          kP *= vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); kP += vec3(float(gl_InstanceID % 97) * 13.7, 0.0, float(gl_InstanceID % 89) * 9.1); w = instanceMatrix * w;
        #endif
        kW = (modelMatrix * w).xyz; ${vertex} }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 kP; varying vec3 kN; varying vec3 kW; uniform float kSize; uniform float kBumps; uniform float kClock; uniform float kCaustics; ${NOISE} ${HELPERS} ${head}
        float kHeight(vec3 p) { ${height} }
        vec3 kBend(vec3 place, vec3 n, vec2 d, float face) { vec3 a = dFdx(place), b = dFdy(place), x = cross(b, n), y = cross(n, a); float k = dot(a, x) * face; return normalize(abs(k) * n - sign(k) * (d.x * x + d.y * y)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 kAt = kP / kSize; vec3 kAx = dFdx(kAt), kAy = dFdy(kAt); kFoot = max(length(kAx), length(kAy)); float kH = kHeight(kAt), k = 0.0;
        { vec3 p = kAt, c = diffuseColor.rgb; float h = kH; ${paint} diffuseColor.rgb = max(c, 0.0); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n{ vec3 p = kAt; float r = roughnessFactor, h = kH; ${gloss} roughnessFactor = clamp(r, 0.04, 1.0); }`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n{ float m = metalnessFactor; ${shine} metalnessFactor = m; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 d = vec2(kHeight(kAt + kAx) - kH, kHeight(kAt + kAy) - kH) * kBumps * kSize; normal = kBend(-vViewPosition, normal, d, faceDirection); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 p = kAt, e3 = totalEmissiveRadiance; ${light} totalEmissiveRadiance = e3; }
        if (kCaustics > 0.0) { float up = clamp(0.35 + 0.65 * inverseTransformDirection(normal, viewMatrix).y, 0.0, 1.0); totalEmissiveRadiance += diffuseColor.rgb * vec3(0.7, 1.0, 1.0) * kCaustics * up * kCaustic(kW.xz * 0.9 + kW.y * 0.25, kClock); }`);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

/** A material by name. `color`, `size` (meters), `bump` (0 is flat, 1 is as written here) and anything a three.js physical material takes.
 *  Kinds: rock soil sand snow ice grass leaf wood bark brick roof concrete plaster marble metal gold copper rust paint plastic rubber
 *  fabric skin flesh scales fur bone windows molten glass. Molten also takes `heat`, `flow`, `tint`, `shine`; change them later with `material.heat = 0.8`. */
export function surface(kind, { color, size, bump = 1, along = 'y', ...more } = {}) {
  if (kind === 'glass') return glass({ color, ...more });
  const made = KINDS[kind];
  if (!made) throw new Error(`There is no surface called "${kind}". There are: ${Object.keys(KINDS).join(', ')}, glass`);
  const own = {}, uniforms = {};
  for (const [name, start] of Object.entries(made.set || {})) {
    const v = more[name] ?? start; delete more[name];
    uniforms[name] = { value: Array.isArray(v) ? new THREE.Vector3(...v) : typeof v === 'string' || v.isColor ? new THREE.Color(v) : v };
    own[name] = { get: () => uniforms[name].value, set: x => { uniforms[name].value = Array.isArray(x) ? new THREE.Vector3(...x) : typeof x === 'string' ? new THREE.Color(x) : x; } };
  }
  const turn = { y: 'p', x: 'p.yxz', z: 'p.xzy' }[along], turned = code => along === 'y' ? code : `p = ${turn}; ${code}`;
  const material = new THREE.MeshPhysicalMaterial({ color: color ?? made.color, ...made.look, ...(made.look.sheen && !made.look.sheenColor && { sheenColor: color ?? made.color }), ...more });
  Object.defineProperties(material, own);
  return pattern(material, { key: `kit-${kind}-${along}`, size: size ?? made.size, bump: made.bump * bump, uniforms, head: kind === 'molten' ? MELT : made.head,
    height: turned(made.height), paint: turned(made.paint), gloss: made.gloss, shine: made.shine, light: made.light });
}

/** Clear in the middle, bright at the edges, as real glass is. Tint it with `color`; `clear` 1 is nearly invisible. */
export function glass({ color = '#cfe8f2', clear = 0.85, ...more } = {}) {
  const material = new THREE.MeshPhysicalMaterial({ color, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, depthWrite: false, envMapIntensity: 1.8, side: THREE.DoubleSide, ...more });
  material.onBeforeCompile = shader => {
    shader.uniforms.clear = { value: clear };
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float clear;')
      .replace('#include <opaque_fragment>', 'float edge = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.2); outgoingLight *= 0.45 + 0.55 * edge; diffuseColor.a = clamp(mix(1.0 - clear, 0.92, edge) + 0.5 * max(max(reflectedLight.directSpecular.r, clearcoatSpecularDirect.r), 0.0), 0.0, 1.0);\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => 'kit-glass';
  return material;
}
