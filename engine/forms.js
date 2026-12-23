// Shapes: anything round and grown (sculpt, loft), blocks of ground cut open, balls cut open, trees, buildings.
// One unit is one meter. Each returns a mesh or a group that already has a good surface; give `material` to change it.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp, hash, lerp, many, mix, noise, random, rough, shared, smooth } from './base.js';
import { pattern, surface } from './surfaces.js';
import { water } from './effects.js';

const solid = (geometry, material) => { const m = new THREE.Mesh(geometry, material); m.castShadow = m.receiveShadow = true; return m; };
/** Joins several geometries into one. */
export function merge(list) {
  const flat = list.map(g => g.index ? g.toNonIndexed() : g), out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal']) { const all = new Float32Array(flat.reduce((n, g) => n + g.attributes[name].array.length, 0)); let at = 0; for (const g of flat) { all.set(g.attributes[name].array, at); at += g.attributes[name].array.length; } out.setAttribute(name, new THREE.BufferAttribute(all, 3)); }
  return out;
}

// ---------------------------------------------------------------- sculpting: soft shapes that grow into each other
const V = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], L = v => Math.hypot(v[0], v[1], v[2]);
/** The pieces to sculpt with. Each says how far the point p is from it; below zero is inside. */
export const form = {
  ball: (p, c, r) => L(V(p, c)) - r,
  egg: (p, c, [a, b, d]) => { const v = V(p, c), k = L([v[0] / a, v[1] / b, v[2] / d]), m = L([v[0] / (a * a), v[1] / (b * b), v[2] / (d * d)]); return m < 1e-9 ? -Math.min(a, b, d) : k * (k - 1) / m; },
  /** A limb from a to b, `ra` thick at one end and `rb` at the other. */
  pill: (p, a, b, ra, rb = ra) => { const u = V(p, a), w = V(b, a), k = clamp((u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / (w[0] ** 2 + w[1] ** 2 + w[2] ** 2 || 1)); return L([u[0] - w[0] * k, u[1] - w[1] * k, u[2] - w[2] * k]) - lerp(ra, rb, k); },
  box: (p, c, [w, h, d], round = 0.02) => { const v = V(p, c), q = [Math.abs(v[0]) - w / 2 + round, Math.abs(v[1]) - h / 2 + round, Math.abs(v[2]) - d / 2 + round]; return L(q.map(x => Math.max(x, 0))) + Math.min(Math.max(...q), 0) - round; },
  /** Melts pieces together. `soft` is how wide the joint is, in meters. */
  join: (soft, ...all) => all.reduce((a, b) => { const h = Math.max(soft - Math.abs(a - b), 0) / (soft || 1); return Math.min(a, b) - h * h * soft / 4; }),
  /** Takes `hole` out of `d`. */
  cut: (soft, d, hole) => { const h = Math.max(soft - Math.abs(d + hole), 0) / (soft || 1); return Math.max(d, -hole) + h * h * soft / 4; },
  /** The point p, turned round c: use it to tilt a piece. Angles in radians [x, y, z]. */
  turn: (p, c, [x, y, z]) => { const v = new THREE.Vector3(...V(p, c)).applyEuler(new THREE.Euler(-x, -y, -z, 'ZYX')); return [v.x + c[0], v.y + c[1], v.z + c[2]]; },
};
const SPREAD = [[0, 0, 0], [0.7, 0, 0], [-0.7, 0, 0], [0, 0.7, 0], [0, -0.7, 0], [0, 0, 0.7], [0, 0, -0.7]];      // color is taken from around each point, so that painted edges have no steps
/** Makes a smooth body out of a distance function: animals, organs, statues, hands, boulders, coral, clouds of dough.
 *    sculpt(p => form.join(0.1, form.egg(p, [0, 1, 0], [0.4, 0.3, 0.8]), form.pill(p, [0, 1, 0.7], [0, 1.5, 1], 0.15, 0.1)), { box: [[-1, 0, -1], [1, 2, 2]], material: surface('fur') })
 *  `box` must hold all of it. `detail`: cells along the longest side; 60 to 110. `paint(x, y, z)` gives a color for each place. */
export function sculpt(distance, { box: [lo, hi], detail = 80, material, paint } = {}) {
  const span = V(hi, lo), step = Math.max(...span) / detail, [nx, ny, nz] = span.map(s => Math.ceil(s / step) + 1), at = (i, j, k) => i + nx * (j + ny * k), d = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) d[at(i, j, k)] = distance([lo[0] + i * step, lo[1] + j * step, lo[2] + k * step]);
  const seat = new Int32Array(nx * ny * nz).fill(-1), place = [], normals = [], colors = [], index = [], e = step * 0.35, c = new THREE.Color();
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let n = 0; const s = [0, 0, 0], v = q => d[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))];
    for (let q = 0; q < 8; q++) for (const bit of [1, 2, 4]) { if (q & bit) continue; const a = v(q), b = v(q | bit); if (a < 0 === b < 0) continue; const t = a / (a - b); n++; s[0] += (q & 1) + (bit === 1 ? t : 0); s[1] += (q >> 1 & 1) + (bit === 2 ? t : 0); s[2] += (q >> 2) + (bit === 4 ? t : 0); }
    if (!n) continue;
    const p = [lo[0] + (i + s[0] / n) * step, lo[1] + (j + s[1] / n) * step, lo[2] + (k + s[2] / n) * step], slope = o => { const g = [0, 1, 2].map(x => { const a = [...o], b = [...o]; a[x] += e; b[x] -= e; return distance(a) - distance(b); }), l = L(g) || 1; return g.map(x => x / l); };
    const g = slope(p), off = clamp(distance(p), -step * 0.5, step * 0.5), q = p.map((x, y) => x - g[y] * off);
    seat[at(i, j, k)] = place.length / 3; place.push(...q); normals.push(...slope(q)); if (paint) { const s = [0, 0, 0]; for (const o of SPREAD) { c.set(paint(q[0] + o[0] * step, q[1] + o[1] * step, q[2] + o[2] * step)); s[0] += c.r; s[1] += c.g; s[2] += c.b; } colors.push(...s.map(x => x / SPREAD.length)); }
  }
  const quad = (a, b, x, y, flip) => { if (Math.min(a, b, x, y) < 0) return; if (flip) index.push(a, x, b, a, y, x); else index.push(a, b, x, a, x, y); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = d[at(i, j, k)] < 0, x = d[at(i + 1, j, k)] < 0, y = d[at(i, j + 1, k)] < 0, z = d[at(i, j, k + 1)] < 0;
    if (o !== x) quad(seat[at(i, j - 1, k - 1)], seat[at(i, j, k - 1)], seat[at(i, j, k)], seat[at(i, j - 1, k)], !o);
    if (o !== y) quad(seat[at(i - 1, j, k - 1)], seat[at(i - 1, j, k)], seat[at(i, j, k)], seat[at(i, j, k - 1)], !o);
    if (o !== z) quad(seat[at(i - 1, j - 1, k)], seat[at(i, j - 1, k)], seat[at(i, j, k)], seat[at(i - 1, j, k)], !o);
  }
  if (!place.length) throw new Error('sculpt found nothing inside its box: check that the box holds the shape');
  const g = new THREE.BufferGeometry(); g.setIndex(index); g.setAttribute('position', new THREE.Float32BufferAttribute(place, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  if (paint) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  material ??= surface('skin'); if (paint) { material.vertexColors = true; material.color.set('#ffffff'); }
  return solid(g, material);
}
/** A body along a line: fish, snakes, tails, horns, pipes, roots, blood vessels, cables. `points` are places, `sizes` the thickness (radius) at each:
 *  one number, a list of numbers, or a list of [wide, high]. Round ends, unless `open`. */
export function loft(points, sizes = 0.1, { material, open = false, around = 28, along = 14 } = {}) {
  const line = new THREE.CatmullRomCurve3(points.map(p => p.isVector3 ? p : new THREE.Vector3(...p)), false, 'centripetal'), last = points.length - 1, n = last * along;
  const pair = i => { const s = Array.isArray(sizes) ? sizes[clamp(i, 0, sizes.length - 1)] : sizes; return Array.isArray(s) ? s : [s, s]; };
  const size = t => { const f = t * last, i = Math.min(last - 1, Math.floor(f)), k = f - i, h = x => { const [a, b, c, d] = [pair(i - 1)[x], pair(i)[x], pair(i + 1)[x], pair(i + 2)[x]]; return Math.max(0.0001, b + 0.5 * k * (c - a + k * (2 * a - 5 * b + 4 * c - d + k * (3 * (b - c) + d - a)))); }; return [h(0), h(1)]; };
  const rings = []; let side = null;
  const ring = (t, shrink, push) => {
    const p = line.getPoint(t), way = line.getTangent(t); side ??= Math.abs(way.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), way).normalize();
    side = side.clone().addScaledVector(way, -side.dot(way)).normalize(); const up = new THREE.Vector3().crossVectors(way, side), [a, b] = size(t);
    p.addScaledVector(way, push * Math.min(a, b)); rings.push(Array.from({ length: around }, (_, j) => { const q = j / around * Math.PI * 2; return p.clone().addScaledVector(side, Math.cos(q) * a * shrink).addScaledVector(up, Math.sin(q) * b * shrink); }));
  };
  if (!open) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI / 2; ring(0, Math.max(0.001, Math.sin(a)), -Math.cos(a)); }
  for (let i = 0; i <= n; i++) ring(i / n, 1, 0);
  if (!open) for (let i = 5; i >= 0; i--) { const a = i / 6 * Math.PI / 2; ring(1, Math.max(0.001, Math.sin(a)), Math.cos(a)); }
  const index = []; for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < around; j++) { const k = (j + 1) % around, a = i * around + j, b = i * around + k, c = a + around, d = b + around; index.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setIndex(index); g.setAttribute('position', new THREE.Float32BufferAttribute(rings.flat().flatMap(p => p.toArray()), 3)); g.computeVertexNormals();
  material ??= surface('skin'); if (open) material.side = THREE.DoubleSide;
  return solid(g, material);
}
/** Makes everything with this mesh's material wave like a tail, a flag or seaweed. `push`: the axis it moves along; `along`: the axis the wave runs down;
 *  still at `from`, full at `to` (places on that axis, in the shape's own meters). */
export function sway(mesh, { push = 'x', along = 'y', amount = 0.1, length = 2, speed = 0.6, from = 0, to = 1 } = {}) {
  const list = new Set(); mesh.traverse(o => { if (o.material) list.add(o.material); });
  for (const m of list) {
    const before = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (s, r) => {
      before.call(m, s, r); Object.assign(s.uniforms, { swayTime: shared.clock, swayBy: { value: new THREE.Vector4(amount, 6.2832 / length, 6.2832 * speed, 0) }, swayFrom: { value: new THREE.Vector2(from, to) } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float swayTime; uniform vec4 swayBy; uniform vec2 swayFrom;').replace('#include <begin_vertex>', `#include <begin_vertex>
        { float k = clamp((position.${along} - swayFrom.x) / (swayFrom.y - swayFrom.x), 0.0, 1.0), o = 0.0;
        #ifdef USE_INSTANCING
          o = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5;
        #endif
        transformed.${push} += swayBy.x * k * sin(position.${along} * swayBy.y - swayTime * swayBy.z + o); }`);
    };
    m.customProgramCacheKey = () => `${key}-sway-${push}${along}`;
  }
  return mesh;
}
export function boulder({ size = 1, seed = 1, kind = 'rock', detail = 44, material, ...more } = {}) {
  const mesh = sculpt(p => form.egg(p, [0, 0, 0], [0.5, 0.36, 0.42]) + 0.17 * rough(p[0] * 2.4 + seed * 9, p[1] * 2.4, p[2] * 2.4, 4) + 0.05 * Math.abs(noise(p[0] * 5, p[1] * 5 + seed * 7, p[2] * 5)), { box: [[-0.7, -0.6, -0.7], [0.7, 0.6, 0.7]], detail, material: material ?? surface(kind, { size: size * 0.6, ...more }) });
  mesh.scale.setScalar(size);
  return mesh;
}

// ---------------------------------------------------------------- cut open
const LAYER = { stones: 0.3, bands: 0.3, color: '#7a5a42' };
/** A block of ground, sliced open in front (at z = 0) so that we see what is inside it.
 *    cutaway({ wide: 8, deep: 6, layers: [{ to: 0.4, color: '#4a3524', stones: 0.2 }, { to: 2, color: '#a07a50' }, { color: '#6f6a66', bands: 0.8 }],
 *              hollows: [{ at: [0, -3], size: [1.5, 0.8], fill: 'water' }, { path: [[0, 0], [0.4, -1.5], [0, -3]], wide: 0.2 }] })
 *  `top(x, z)` shapes the land; hills cut through show their own layers. `to`: how far down a layer goes, in meters below the land. `stones`, `bands`: 0 to 1.
 *  A hollow is a chamber (`at`, `size` half-width and half-height) or a tunnel (`path`, `wide` its radius, or a list of radii). `fill`: 'molten', 'water' or a material;
 *  `level` 0 to 1 is how full, and can be changed later: `block.fills[0].level = 0.4`. `glow: '#ff5a1a'` lights the rock round it.
 *  `cover` is what grows on top (a surface name). `sea: { level: 0, clear: 0.6 }` puts water over the low parts. Works at any size, from a flowerpot to a continent. */
export function cutaway({ wide = 8, deep = 6, thick = wide * 0.6, top = () => 0, layers = [{ to: deep * 0.08, color: '#4a3524' }, { to: deep * 0.4, color: '#9c7448' }, { color: '#6d6762', bands: 0.8 }], hollows = [], cover = 'grass', coverColor, sea, size = Math.max(wide, deep) / 7, detail = 360 } = {}) {
  const block = new THREE.Group(), list = layers.map(l => ({ ...LAYER, ...l })), ways = hollows.map(h => {
    const glow = h.glow ?? (h.fill === 'molten' ? '#ff4a12' : null), color = glow && new THREE.Color(glow), sizes = [h.wide ?? size * 0.3].flat();
    if (h.path) { const line = new THREE.CatmullRomCurve3(h.path.map(([x, y]) => new THREE.Vector3(x, y, 0))).getPoints(h.path.length * 14), r = i => { const f = i / (line.length - 1) * (sizes.length - 1), a = Math.floor(f); return lerp(sizes[a], sizes[Math.min(a + 1, sizes.length - 1)], f - a); };
      return { ...h, line, r, color, reach: h.reach ?? Math.max(...sizes) * 2.2, near(x, y) { let best = 1e9, hole = 0; for (let i = 0; i < line.length - 1; i++) { const a = line[i], b = line[i + 1], ux = b.x - a.x, uy = b.y - a.y, k = clamp(((x - a.x) * ux + (y - a.y) * uy) / (ux * ux + uy * uy || 1)), d = Math.hypot(x - a.x - ux * k, y - a.y - uy * k), w = r(i + k); if (d - w < best) best = d - w; if (d < w) hole = Math.max(hole, Math.sqrt(w * w - d * d)); } return [best, hole]; } }; }
    const [a, b] = h.size, c = h.depth ?? Math.min(thick * 0.8, Math.min(a, b)), wob = h.rough ?? 0.12, edge = q => 1 + wob * noise(Math.cos(q) * 1.6 + h.at[0], Math.sin(q) * 1.6, h.at[1] + 3);
    return { ...h, edge, color, reach: h.reach ?? Math.min(a, b) * 0.9, near(x, y) { const u = (x - h.at[0]) / a, v = (y - h.at[1]) / b, e = Math.hypot(u, v) / edge(Math.atan2(v, u)); return [(e - 1) * Math.min(a, b), e < 1 ? c * Math.sqrt(1 - e * e) : 0]; } };
  });
  // one sheet of the block's outside: fn(u, v) gives [x, y, z, how far under the land]
  const sheet = (nu, nv, fn, carved) => {
    const place = [], cut = [], hot = [], index = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      let [x, y, z, under] = fn(i / nu, j / nv), near = 1e6; const h = [0, 0, 0];
      if (carved) for (const w of ways) { const [d, hole] = w.near(x, y); near = Math.min(near, d); z = Math.min(z, -hole); if (w.color) { const g = 1.5 * Math.exp(-Math.max(0, d) / w.reach); h[0] += w.color.r * g; h[1] += w.color.g * g; h[2] += w.color.b * g; } }
      place.push(x, y, z); cut.push(under, near); hot.push(...h); if (i < nu && j < nv) { const p = j * (nu + 1) + i, q = p + nu + 1; index.push(p, p + 1, q, q, p + 1, q + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setIndex(index); g.setAttribute('position', new THREE.Float32BufferAttribute(place, 3)); g.setAttribute('cut', new THREE.Float32BufferAttribute(cut, 2)); g.setAttribute('hot', new THREE.Float32BufferAttribute(hot, 3)); g.computeVertexNormals();
    return g;
  };
  const N = 8, tops = [], colors = [], traits = []; for (let i = 0; i < N; i++) { const l = list[Math.min(i, list.length - 1)]; tops.push(i === 0 ? -1e9 : i < list.length ? list[i - 1].to : 1e9); colors.push(new THREE.Color(l.color)); traits.push(new THREE.Vector2(l.stones, l.bands)); }
  const earth = pattern(new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide }), { key: 'kit-cutaway', size, bump: 0.1,
    uniforms: { tops: { value: tops }, layerColor: { value: colors }, traits: { value: traits } }, vertexHead: 'attribute vec2 cut; attribute vec3 hot; varying vec2 kCut; varying vec3 kHot;', vertex: 'kCut = cut; kHot = hot;',
    head: `uniform float tops[${N}]; uniform vec3 layerColor[${N}]; uniform vec2 traits[${N}]; varying vec2 kCut; varying vec3 kHot;
      float kUnder(vec3 p) { return kCut.x + kSize * (0.16 * kRough(p * 0.9 + 3.0, 3) + 0.05 * kRough(p * 5.0, 3)); }
      vec2 kTrait(float u) { vec2 t = traits[0]; for (int i = 1; i < ${N}; i++) t = mix(t, traits[i], step(tops[i], u)); return t; }
      float kStone(vec3 p, float much, out float one) { vec3 k = kCells(p * 3.2 + 0.25 * kNoise(p * 6.0)); one = k.z; return step(1.0 - much * 0.75, k.z) * (1.0 - smoothstep(0.24, 0.34 + kFoot, k.x)); }`,
    height: 'float u = kUnder(p), one; vec2 t = kTrait(u); return 0.7 * kRough(p * 2.4, 6) + 0.5 * kStone(p, t.x, one) + 0.3 * t.y * sin(u / kSize * 16.0 + 3.0 * kRough(p * vec3(1.0, 0.3, 1.0), 3));',
    paint: `float u = kUnder(p), soft = 0.012 * kSize + kFoot * kSize, one, line = 1.0; vec2 t = kTrait(u); c = layerColor[0];
      for (int i = 1; i < ${N}; i++) { float w = smoothstep(-soft, soft, u - tops[i]); c = mix(c, layerColor[i], w); line *= 1.0 - 0.4 * exp(-abs(u - tops[i]) / (0.035 * kSize)); }
      c *= line * (0.95 + 0.7 * kRough(p * 2.4, 6) + 0.2 * kRough(p * 0.5, 3)); float b = sin(u / kSize * 16.0 + 3.0 * kRough(p * vec3(1.0, 0.3, 1.0), 3)); c *= 1.0 + 0.24 * t.y * b;
      float s = kStone(p, t.x, one); c = mix(c, mix(c, vec3(0.5, 0.46, 0.41), 0.6) * (0.7 + 0.7 * one), s);
      c *= mix(0.62, 1.0, smoothstep(-0.03 * kSize, 0.0, kCut.y)) * (1.0 - 0.45 * exp(-abs(kCut.y) / (0.03 * kSize)));`,
    light: 'e3 += kHot * (0.25 + 0.6 * diffuseColor.rgb) * (0.75 + 0.8 * kRough(p * 1.6, 4));' });
  const W = wide / 2, x = u => -W + wide * u, tall = v => 1 - (1 - v) ** 1.25;                      // finer near the surface
  const wall = (nu, nv, fn, carved) => { const m = solid(sheet(nu, nv, fn, carved), earth); block.add(m); return m; };
  const down = (px, pz, v) => { const h = top(px, pz), y = lerp(-deep, h, tall(v)); return [px, y, pz, h - y]; };
  wall(detail, Math.round(detail * clamp(deep / wide, 0.5, 1.8)), (u, v) => down(x(u), 0, v), true);
  wall(60, 90, (u, v) => down(-W, -thick * (1 - u), v)); wall(60, 90, (u, v) => down(W, -thick * u, v)); wall(90, 60, (u, v) => down(x(1 - u), -thick, v));
  const land = new THREE.PlaneGeometry(1, 1, 200, 100), p = land.attributes.position; for (let i = 0; i < p.count; i++) { const a = x(p.getX(i) + 0.5), b = -thick * (p.getY(i) + 0.5); p.setXYZ(i, a, top(a, b) + size * 0.002, b); } land.computeVertexNormals();
  const mouths = ways.filter(w => w.path).flatMap(w => [w.line[0], w.line.at(-1)].map((q, i) => ({ q, r: w.r(i ? w.line.length - 1 : 0) }))).filter(({ q, r }) => Math.abs(q.y - top(q.x, 0)) < r * 1.5);
  if (mouths.length) { const keep = [], ix = land.index.array; for (let i = 0; i < ix.length; i += 3) { const a = ix[i], b = ix[i + 1], c = ix[i + 2], cx = (p.getX(a) + p.getX(b) + p.getX(c)) / 3, cz = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3; if (!mouths.some(({ q, r }) => Math.hypot(cx - q.x, cz) < r * 0.9)) keep.push(a, b, c); } land.setIndex(keep); }
  if (cover) { const skin = cover.isMaterial ? cover : surface(cover, { size: size * 0.8, ...(coverColor && { color: coverColor }) }); skin.side = THREE.DoubleSide; block.land = solid(land, skin); block.add(block.land); }

  block.fills = ways.filter(w => w.fill).map(w => {
    const shape = new THREE.Shape(), m = w.fill.isMaterial ? w.fill : w.fill === 'molten' ? surface('molten', { size: (w.size ? Math.min(...w.size) : w.r(0) * 1.6) * 0.75, heat: 0.85, flow: w.path ? [0, w.r(0) * 0.8, 0] : [0, 0, 0] }) : new THREE.MeshPhysicalMaterial({ color: '#1f7fa6', roughness: 0.12, clearcoat: 1, emissive: '#0c4a66', emissiveIntensity: 0.6 });
    let points;
    if (w.path) { const side = (q, i, s) => { const a = w.line[Math.max(0, i - 1)], b = w.line[Math.min(w.line.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, r = w.r(i) * 1.01; return new THREE.Vector2(q.x - s * (b.y - a.y) / l * r, q.y + s * (b.x - a.x) / l * r); }; points = [...w.line.map((q, i) => side(q, i, 1)), ...w.line.map((q, i) => side(q, i, -1)).reverse()]; }
    else points = Array.from({ length: 96 }, (_, i) => { const q = i / 96 * Math.PI * 2, e = w.edge(q) * 1.005; return new THREE.Vector2(w.at[0] + Math.cos(q) * w.size[0] * e, w.at[1] + Math.sin(q) * w.size[1] * e); });
    shape.setFromPoints(points); const mesh = solid(new THREE.ShapeGeometry(shape), m), ys = points.map(q => q.y), low = Math.min(...ys), high = Math.max(...ys), plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
    mesh.castShadow = false; mesh.position.z = -(w.size ? Math.min(...w.size) * 0.1 : w.r(0) * 0.25); m.side = THREE.DoubleSide; m.clippingPlanes = [plane]; mesh.level = w.level ?? 1;
    const corner = new THREE.Vector3(); mesh.userData.tick = () => { plane.constant = block.localToWorld(corner.set(0, mesh.level >= 1 ? 1e7 : lerp(low, high, mesh.level), 0)).y; };
    block.add(mesh); return mesh;
  });
  if (sea) {                                                                                         // water over the low parts, cut by the same knife
    const s = { level: 0, clear: 0.55, waves: size * 0.08, length: size * 1.6, color: '#3fb0bd', deep: '#0b4a66', foam: 0.3, ...sea }, place = [], normal = [], index = [];
    const grid = (nu, nv, fn) => { const o = place.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [q, n] = fn(i / nu, j / nv); place.push(...q); normal.push(...n); if (i < nu && j < nv) { const a = o + j * (nu + 1) + i, b = a + nu + 1; index.push(a, a + 1, b, b, a + 1, b + 1); } } };
    const rim = v => v < 0.999 ? v / 0.985 : 1, face = (px, pz, v, n) => { const base = Math.min(top(px, pz), s.level); return [[px, v === 1 ? s.level : lerp(base, s.level, Math.min(1, rim(v)) * 0.992), pz], v === 1 ? [0, 1, 0] : n]; };
    grid(160, 100, (u, v) => [[x(u), s.level, -thick * v], [0, 1, 0]]); grid(160, 24, (u, v) => face(x(u), 0.004 * size, v, [0, 0, 1]));
    const g = new THREE.BufferGeometry(); g.setIndex(index); g.setAttribute('position', new THREE.Float32BufferAttribute(place, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    block.sea = water({ ...s, geometry: g }); block.sea.renderOrder = 2; block.add(block.sea);
  }
  return block;
}

/** A ball with a wedge taken out, so that its layers show: a planet, a fruit, an eye, a cell, a seed.
 *    sliced({ radius: 2, layers: [{ to: 0.93, color: '#7a4a30' }, { to: 0.5, color: '#d0502a' }, { color: '#ffd070', material: surface('molten') }] })
 *  From the outside in; `to` is where a layer stops, as a share of the radius. The innermost one stays whole. `open` is the share taken out, facing +z. */
export function sliced({ radius = 1, layers, open = 0.25, skin } = {}) {
  const group = new THREE.Group(), wedge = open * Math.PI * 2, start = Math.PI / 2 + wedge / 2, stuff = layers.map(l => l.material ?? surface(l.kind ?? 'rock', { color: l.color, size: radius * 0.35, ...(l.kind ? {} : { bump: 0.35 }) }));
  for (const m of stuff) m.side = THREE.DoubleSide;
  let out = radius;
  layers.forEach((l, i) => {
    const inner = l.to ? l.to * radius : 0;
    if (!inner) { group.add(solid(new THREE.SphereGeometry(out * 0.999, 96, 64), stuff[i])); return; }
    if (i === 0) group.add(solid(new THREE.SphereGeometry(out, 128, 80, start, Math.PI * 2 - wedge), skin ?? stuff[0]));
    for (const s of [-1, 1]) { const m = solid(new THREE.RingGeometry(inner, out, 96, 6, -Math.PI / 2, Math.PI), stuff[i]); m.rotation.y = Math.PI * 1.5 + s * wedge / 2; group.add(m); }
    out = inner;
  });
  return group;
}

// ---------------------------------------------------------------- trees
function leaves(count, place, seed, size, long) {
  const leaf = new THREE.BufferGeometry(); leaf.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.32, 0.45, 0.1, 0, 1, 0, -0.32, 0.45, 0.1], 3)); leaf.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); leaf.setIndex([0, 1, 2, 0, 2, 3]);
  const out = new Float32Array(count * 3), way = new THREE.Vector3(), material = new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide });
  const mesh = many(count, leaf, material, (i, r, d, c) => { place(i, r, d, c, way); way.normalize(); out.set([way.x, way.y, way.z], i * 3); d.scale.set(size * (0.7 + 0.6 * r()), size * long * (0.7 + 0.6 * r()), size); }, seed);
  leaf.setAttribute('out1', new THREE.InstancedBufferAttribute(out, 3));
  material.onBeforeCompile = s => {
    s.uniforms.kClock = shared.clock;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 out1; uniform float kClock;').replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\ntransformedNormal = normalize(normalMatrix * out1);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz += 0.16 * position.y * vec2(sin(kClock * 2.1 + instanceMatrix[3].x * 1.3 + instanceMatrix[3].y), cos(kClock * 1.7 + instanceMatrix[3].z * 1.7));');
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');       // light falls on the crown as a whole, not on single leaves
  };
  material.customProgramCacheKey = () => 'kit-leaves';
  return mesh;
}
/** Trees at these places: `spots` is a list of [x, z] or [x, z, size]. `kind`: broad, pine, palm, bare. `color` of the leaves; `height(x, z)` of the land. `full`: leaves on each. */
export function trees({ spots = [[0, 0]], kind = 'broad', tall = 5, color, height = () => 0, seed = 1, full = spots.length > 12 ? 750 : 4200 } = {}) {
  const group = new THREE.Group(), r0 = random(seed), n = spots.length, base = new THREE.Color(color ?? { broad: '#5a9436', pine: '#2f6340', palm: '#5b9a3a', bare: '#000' }[kind]), at = spots.map(([x, z, s = 1]) => ({ x, z, y: height(x, z) - 0.03 * tall, s: s * (0.85 + 0.3 * r0()), turn: r0() * 6.3 }));
  const lean = kind === 'palm' ? 0.16 : 0.03, stem = y => [lean * y * y * 0.9, y, 0.02 * Math.sin(y * 5)], wood = [];
  const twig = (points, sizes) => loft(points, sizes, { material: new THREE.MeshBasicMaterial(), around: 10, along: 5 }).geometry;
  const h = kind === 'palm' ? 0.86 : kind === 'pine' ? 0.94 : 0.62; wood.push(twig([[0, -0.02, 0], stem(h * 0.4), stem(h * 0.75), stem(h)], kind === 'palm' ? [0.034, 0.024, 0.021, 0.024] : kind === 'pine' ? [0.03, 0.022, 0.012, 0.003] : [0.05, 0.034, 0.026, 0.014]));
  if (kind === 'broad' || kind === 'bare') for (let i = 0; i < 9; i++) { const a = i * 2.4, y = 0.3 + 0.035 * i, l = 0.3 - 0.012 * i, s = stem(y), t = [s[0] + Math.cos(a) * l * 0.75, y + 0.26, Math.sin(a) * l * 0.75]; wood.push(twig([s, [s[0] + Math.cos(a) * l * 0.4, y + 0.1, Math.sin(a) * l * 0.4], t], [0.02, 0.012, 0.004])); if (kind === 'bare') for (const q of [-0.7, 0.6]) wood.push(twig([[lerp(s[0], t[0], 0.6), lerp(y, t[1], 0.55), lerp(s[2], t[2], 0.6)], [t[0] + 0.12 * Math.cos(a + q * 1.6), t[1] + 0.06, t[2] + 0.12 * Math.sin(a + q * 1.6)]], [0.008, 0.002])); }
  const trunk = many(n, merge(wood), surface('bark', { size: tall * 0.05, color: kind === 'palm' ? '#8d7358' : kind === 'pine' ? '#5b4132' : '#6b4d38' }), (i, r, d) => { d.position.set(at[i].x, at[i].y, at[i].z); d.rotation.y = at[i].turn; d.scale.setScalar(tall * at[i].s); }, seed); group.add(trunk);
  if (kind === 'bare') return group;
  const clumps = Array.from({ length: 11 }, (_, i) => { const a = i * 2.4, k = i / 10; return [Math.cos(a) * 0.2 * Math.sqrt(k), 0.68 + 0.16 * Math.cos(i * 1.7) + 0.1 * (1 - k), Math.sin(a) * 0.2 * Math.sqrt(k), 0.165 + 0.045 * Math.sin(i * 3.1)]; }), turnTo = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  if (kind === 'broad') group.add(many(n * 11, new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.2 }), (i, r, d, c) => {      // a dark heart, so that the sky does not show through everywhere
    const t = at[i % n], S = tall * t.s, k = clumps[Math.floor(i / n)], ca = Math.cos(t.turn), sa = Math.sin(t.turn); d.position.set(t.x + (k[0] * ca + k[2] * sa) * S, t.y + k[1] * S, t.z + (k[2] * ca - k[0] * sa) * S); d.scale.setScalar(k[3] * 0.52 * S); d.scale.y *= 0.75; c.copy(base).multiplyScalar(0.5);
  }, seed));
  group.add(leaves(n * full, (i, r, d, c, way) => {
    const t = at[i % n], S = tall * t.s; let x, y, z, shadeIt;
    if (kind === 'broad') { const k = clumps[Math.floor(r() * 11)], a = r() * 6.283, v = r() * 2 - 1, s = Math.sqrt(1 - v * v), out = 0.72 + 0.32 * r(); way.set(Math.cos(a) * s, v, Math.sin(a) * s); x = k[0] + way.x * k[3] * out * 1.15; y = k[1] + way.y * k[3] * out * 0.85; z = k[2] + way.z * k[3] * out * 1.15; shadeIt = clamp((y - 0.5) / 0.45) * 0.6 + 0.4 * clamp((out - 0.72) / 0.3); way.multiplyScalar(0.6).add(turnTo.set(x, (y - 0.68) * 1.2, z).multiplyScalar(3)); d.rotation.set(r() * 6.3, r() * 6.3, r() * 6.3); }
    else if (kind === 'pine') { const v = 1 - Math.sqrt(1 - r() * 0.985), tier = (v * 9) % 1, reach = 0.235 * (1 - v) * (0.45 + 0.6 * (1 - tier)), out = Math.sqrt(r()), a = r() * 6.283; x = Math.cos(a) * reach * out; z = Math.sin(a) * reach * out; y = 0.13 + 0.87 * v - 0.07 * out * (1 - v); shadeIt = 0.25 + 0.75 * out * (1 - 0.5 * tier); way.set(Math.cos(a), 0.55, Math.sin(a)); d.rotation.set(0, -a, 0); d.quaternion.setFromUnitVectors(up, turnTo.set(Math.cos(a) + 0.5 * (r() - 0.5), -0.25 + 0.5 * r(), Math.sin(a) + 0.5 * (r() - 0.5)).normalize()); }
    else { const f = Math.floor(r() * 15), a = f * 2.4 + 0.2 * noise(f), k = Math.sqrt(r()), side = r() < 0.5 ? -1 : 1, l = 0.36 * k, drop = (0.12 + 0.05 * (f % 4)) * k - (0.36 + 0.06 * (f % 3)) * k * k; const s = stem(0.86); x = s[0] + Math.cos(a) * l; z = s[2] + Math.sin(a) * l; y = 0.86 + drop; shadeIt = 0.4 + 0.6 * k; way.set(Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4); d.quaternion.setFromUnitVectors(up, turnTo.set(Math.cos(a) * 0.8 - side * Math.sin(a), -0.45, Math.sin(a) * 0.8 + side * Math.cos(a)).normalize()); }
    const ca = Math.cos(t.turn), sa = Math.sin(t.turn); d.position.set(t.x + (x * ca + z * sa) * S, t.y + y * S, t.z + (z * ca - x * sa) * S); way.set(way.x * ca + way.z * sa, way.y, way.z * ca - way.x * sa);
    c.copy(base).offsetHSL(0.035 * (r() - 0.5) + 0.02 * (hash(i % n, 1, 1) - 0.5), 0.1 * (r() - 0.5), 0).multiplyScalar(lerp(0.42, 1.25, shadeIt) * (0.85 + 0.3 * r()));
  }, seed + 3, tall * (kind === 'broad' ? 0.042 : kind === 'pine' ? 0.022 : 0.026) * (full < 1000 ? 1.55 : 1), kind === 'broad' ? 1.2 : 3));
  return group;
}
/** Round a place, `count` trees between `clear` and `reach` meters out. Everything `trees` takes works here too. */
export function forest({ count = 90, clear = 12, reach = 60, behind = false, seed = 4, ...more } = {}) {
  const r = random(seed), spots = Array.from({ length: count }, () => { const a = behind ? Math.PI * (1 + r()) : r() * 6.283, out = lerp(clear, reach, r() ** 0.7); return [Math.cos(a) * out, Math.sin(a) * out, 0.7 + 0.6 * r()]; });
  return trees({ spots, seed, ...more });
}
/** Mountains round the horizon, from `near` to `far` meters away. `snow` 0 to 1 is how much of them is white. */
export function mountains({ near = 90, far = 420, high = 70, kind = 'rock', color, snow = 0.4, seed = 2, middle = [0, 0] } = {}) {
  const place = [], colors = [], index = [], around = 420, rings = 60, rock = new THREE.Color(color ?? '#83796f'), white = new THREE.Color('#e8eef5');
  const tall = (x, z, k) => { let s = 0, a = 1, f = 3.2 / far; for (let i = 0; i < 6; i++) { s += a * (1 - Math.abs(noise(x * f + seed * 7, i * 3, z * f))) ** 2; a *= 0.48; f *= 2.1; } return high * Math.max(0, s - 0.62) * smooth(k, 0, 0.5); };
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= around; j++) { const k = i / rings, a = j / around * Math.PI * 2, out = lerp(near, far, k), x = Math.cos(a) * out, z = Math.sin(a) * out, h = tall(x, z, k), c = mix(rock, white, smooth(h / high + 0.25 * rough(x / 14, z / 14), 1.15 - snow, 1.35 - snow)); place.push(x + middle[0], h - 0.5, z + middle[1]); colors.push(c.r, c.g, c.b); if (i < rings && j < around) { const p = i * (around + 1) + j, q = p + around + 1; index.push(p, p + 1, q, q, p + 1, q + 1); } }
  const g = new THREE.BufferGeometry(); g.setIndex(index); g.setAttribute('position', new THREE.Float32BufferAttribute(place, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); g.computeVertexNormals();
  return new THREE.Mesh(g, surface(kind, { color: '#ffffff', vertexColors: true, size: high * 0.3 }));
}

// ---------------------------------------------------------------- buildings
const slab = (w, h, d, m, x = 0, y = 0, z = 0, round = 0) => { const q = solid(round ? new RoundedBoxGeometry(w, h, d, 3, round) : new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y + h / 2, z); return q; };
/** A fluted stone column. */
export function column({ high = 5, radius = 0.4, material = surface('marble') } = {}) {
  const g = new THREE.CylinderGeometry(radius * 0.84, radius, high * 0.88, 120, 12, true), p = g.attributes.position, group = new THREE.Group();
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 - 0.075 * Math.abs(Math.sin(a * 10)) ** 0.6; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals();
  const shaft = solid(g, material); shaft.position.y = high * 0.5; const ring = (r, h, y) => { const m = solid(new THREE.CylinderGeometry(r * 0.94, r, h, 48), material); m.position.y = y; group.add(m); };
  group.add(shaft, slab(radius * 2.5, high * 0.03, radius * 2.5, material), slab(radius * 2.5, high * 0.03, radius * 2.5, material, 0, high * 0.97)); ring(radius * 1.12, high * 0.04, high * 0.05); ring(radius * 1.1, high * 0.05, high * 0.945);
  return group;
}
/** `style`: house (pitched roof), tower (office block with windows), castle (stone, with battlements), temple (columns). `lit` 0 to 1: windows with the light on. */
export function building({ style = 'house', wide = 7, high = 4, deep = 6, color, roof, lit = 0.15, seed = 1 } = {}) {
  const g = new THREE.Group(), add = (...a) => { const m = slab(...a); g.add(m); return m; };
  if (style === 'tower') {
    const face = surface('windows', { color: color ?? '#8f8b84', lit }), plain = surface('concrete', { color: color ?? '#8f8b84' });
    add(wide, high, deep, face); add(wide * 1.03, high * 0.02 + 0.4, deep * 1.03, plain, 0, high); add(wide * 1.04, 3.4, deep * 1.04, surface('concrete', { color: '#55534f' })); add(wide * 0.4, 2.4, deep * 0.4, plain, wide * 0.12, high + 0.4);
  } else if (style === 'castle') {
    const stone = surface('brick', { color: color ?? '#9b9488', size: Math.max(3, high / 3) }), dark = new THREE.MeshStandardMaterial({ color: '#0d0b0a' }), round = wide === deep;
    if (round) { const m = solid(new THREE.CylinderGeometry(wide / 2, wide * 0.54, high, 64), stone); m.position.y = high / 2; const lip = solid(new THREE.CylinderGeometry(wide * 0.56, wide * 0.52, high * 0.08, 64), stone); lip.position.y = high; g.add(m, lip); } else { add(wide, high, deep, stone); add(wide * 1.06, high * 0.08, deep * 1.1, stone, 0, high * 0.96); }
    const n = round ? 14 : Math.round(wide / high * 9), t = high * 0.07; for (let i = 0; i < n; i++) { if (round) { const a = i / n * 6.283, m = add(wide * 0.12, t, wide * 0.08, stone, Math.cos(a) * wide * 0.52, high * 1.04, Math.sin(a) * wide * 0.52); m.rotation.y = Math.PI / 2 - a; } else for (const s of [-1, 1]) add(wide / n * 0.55, t, deep * 0.1, stone, (i + 0.5) / n * wide - wide / 2, high * 1.04, s * deep * 0.5); }
    for (let i = 0; i < 3; i++) add(high * 0.02, high * 0.09, 0.3, dark, round ? 0 : (i - 1) * wide * 0.3, high * (round ? 0.3 + 0.2 * i : 0.55), (round ? wide * 0.5 : deep / 2) - 0.13);
  } else if (style === 'temple') {
    const stone = surface('marble', { color: color ?? '#ddd3bf' }), n = Math.max(4, Math.round(wide / high * 4) & ~1), m = Math.max(3, Math.round(deep / wide * n)), r = high * 0.065;
    for (let i = 0; i < 3; i++) add(wide * (1.18 - i * 0.05), high * 0.045, deep * (1.14 - i * 0.04), stone, 0, i * high * 0.045);
    const y = high * 0.135; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (i === 0 || j === 0 || i === n - 1 || j === m - 1) { const c = column({ high: high * 0.68, radius: r, material: stone }); c.position.set(lerp(-wide / 2, wide / 2, i / (n - 1)), y, lerp(-deep / 2, deep / 2, j / (m - 1))); g.add(c); }
    add(wide * 1.1, high * 0.1, deep * 1.08, stone, 0, y + high * 0.68); add(wide * 0.6, high * 0.66, deep * 0.72, surface('plaster', { color: '#b9a88c' }), 0, y);
    const s = new THREE.Shape([new THREE.Vector2(-wide * 0.58, 0), new THREE.Vector2(wide * 0.58, 0), new THREE.Vector2(0, high * 0.24)]), top = solid(new THREE.ExtrudeGeometry(s, { depth: deep * 1.1, bevelEnabled: false }), surface(roof ? 'roof' : 'marble', { color: roof ?? '#cfc3ac' })); top.position.set(0, y + high * 0.78, -deep * 0.55); g.add(top);
  } else {
    const wall = surface('plaster', { color: color ?? '#e6d6b8' }), wood = surface('wood', { color: '#6d4a30' }), pane = new THREE.MeshPhysicalMaterial({ color: '#22303c', roughness: 0.08, clearcoat: 1 }), warm = new THREE.MeshStandardMaterial({ color: '#ffcf85', emissive: '#ffa445', emissiveIntensity: 1.7 }), r = random(seed), up = wide * 0.36, over = wide * 0.07;
    add(wide, high, deep, wall); add(wide * 1.015, high * 0.12, deep * 1.02, surface('brick', { color: '#86766a' }));
    const s = new THREE.Shape([new THREE.Vector2(-wide / 2, 0), new THREE.Vector2(wide / 2, 0), new THREE.Vector2(0, up)]), gable = solid(new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: false }), wall); gable.position.set(0, high, -deep / 2); g.add(gable);
    const tiles = surface('roof', { color: roof ?? '#a4523a' }), long = Math.hypot(wide / 2 + over, up * (1 + 2 * over / wide)); for (const q of [-1, 1]) { const m = solid(new THREE.BoxGeometry(long, 0.16, deep + over * 2), tiles); m.position.set(q * (wide / 4 + over / 2), high + up / 2 - over * 0.36 + 0.1, 0); m.rotation.z = -q * Math.atan2(up, wide / 2); g.add(m); }
    add(wide * 0.1, up * 0.75, wide * 0.1, surface('brick'), wide * 0.27, high + up * 0.55, -deep * 0.15);
    const front = deep / 2, hole = (x, y, w, h) => { const l = r() < lit * 1.6; add(w * 1.2, h * 1.14, 0.1, wood, x, y - h * 0.07, front); add(w, h, 0.05, l ? warm : pane, x, y, front + 0.045); add(0.05, h, 0.05, wood, x, y, front + 0.07); add(w, 0.05, 0.05, wood, x, y + h / 2, front + 0.07); };
    const dh = Math.min(2.2, high * 0.62); add(1.25, dh * 1.06, 0.14, wood, 0, 0, front); add(1.0, dh, 0.1, surface('wood', { color: '#8c3f2c' }), 0, 0, front + 0.06); hole(-wide * 0.31, high * 0.34, wide * 0.15, high * 0.3); hole(wide * 0.31, high * 0.34, wide * 0.15, high * 0.3); hole(0, high + up * 0.22, wide * 0.12, up * 0.28);
  }
  return g;
}
/** Many office blocks with a street between them. `clear`: the free place in the middle. */
export function city({ count = 160, reach = 220, clear = 26, high = 60, lit = 0.2, color = '#a39d94', seed = 6 } = {}) {
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), spots = [], r = random(seed), step = 22, n = Math.ceil(reach / step);
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const x = i * step, z = j * step, d = Math.hypot(x, z); if (d > clear && d < reach) spots.push([x, z, d, r()]); }
  spots.sort((a, b) => a[2] - b[2]); spots.length = Math.min(count, spots.length);
  return many(spots.length, box, surface('windows', { color: '#ffffff', lit }), (i, q, d, c) => { const [x, z] = spots[i]; d.position.set(x + (q() - 0.5) * 3, 0, z + (q() - 0.5) * 3); d.scale.set(11 + 6 * q(), high * (0.25 + 0.9 * q() ** 1.8), 11 + 6 * q()); c.set(color).offsetHSL(0.05 * (q() - 0.5), 0.12 * (q() - 0.5), 0.16 * (q() - 0.5)); }, seed);
}
