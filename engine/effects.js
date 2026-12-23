// Things without a hard edge: smoke, fire, sparks, weather, light in the air. And water.
// They all run by themselves on the time of the video. To drive one yourself (a start, a stop, slow motion) call
// `thing.at(seconds)` in the shot's update. `start` is the moment it begins, in that same time.
import * as THREE from 'three';
import { NOISE, SOFT, clamp, noise, random, rough, shared, smooth } from './base.js';

// ---------------------------------------------------------------- shared by all of them
const GIVEN = { depthMap: shared.depth, screen: shared.screen, near: shared.near, far: shared.far, light: shared.light, lightColor: shared.lightColor, shadeColor: shared.shadeColor,
  fogColor: shared.fogColor, fogNear: shared.fogNear, fogFar: shared.fogFar };
const SOFTLY = /* glsl */`
  uniform sampler2D depthMap; uniform vec2 screen; uniform float near; uniform float far; uniform vec3 light; uniform vec3 lightColor; uniform vec3 shadeColor;
  uniform vec3 fogColor; uniform float fogNear; uniform float fogFar; varying float away;
  float behind(float soft) { float d = texture2D(depthMap, gl_FragCoord.xy / screen).x; return clamp((near * far / (far - (far - near) * d) - away) / soft, 0.0, 1.0); }
  vec3 inFog(vec3 c) { return mix(c, fogColor, smoothstep(fogNear, fogFar, away)); }
  vec3 heatColor(float k) { k = clamp(k, 0.0, 1.0); return vec3(3.4 * smoothstep(0.02, 0.6, k), 1.75 * smoothstep(0.22, 0.95, k) * k, 0.55 * pow(k, 5.0)); }
`;
const QUAD = () => { const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); return g; };
/** ADD: light on top of the picture. OVER: something that also hides what is behind it. */
const ADD = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const OVER = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
function softMesh(geometry, { uniforms = {}, vertex, fragment, blend = OVER, order = 1 }) {
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms: { ...GIVEN, ...uniforms }, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, ...blend, vertexShader: `varying float away;\n${vertex}`, fragmentShader: SOFTLY + fragment }));
  mesh.layers.set(SOFT); mesh.frustumCulled = false; mesh.renderOrder = order;
  return mesh;
}
/** Gives a thing its time: the video's own, until somebody calls `at`. */
function timed(object, run) {
  let own = null;
  object.at = t => { own = t; return object; };
  object.userData.tick = camera => run(own ?? shared.clock.value, camera);
  return object;
}

// ---------------------------------------------------------------- puffs: smoke, steam, dust, explosions, clouds
let puffMap;
/** Eight different puffs in one picture: how thick they are, and which way their surface faces, so that light falls on them. */
function puffPicture() {
  if (puffMap) return puffMap;
  const S = 192, w = S * 4, h = S * 2, thick = new Float32Array(w * h), data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const tile = Math.floor(x / S) + 4 * Math.floor(y / S), u = (x % S + 0.5) / S * 2 - 1, v = (y % S + 0.5) / S * 2 - 1, d = Math.hypot(u, v);
    if (d < 0.98) thick[y * w + x] = Math.max(0, 1 - d ** 1.5 + 1.15 * rough(u * 1.7 + tile * 9, v * 1.7, tile * 5, 5) - 0.1) * (1 - smooth(d, 0.4, 0.98));
  }
  const at = (x, y, tx, ty) => thick[clamp(y, ty, ty + S - 1) * w + clamp(x, tx, tx + S - 1)];
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const tx = Math.floor(x / S) * S, ty = Math.floor(y / S) * S, dx = at(x + 9, y, tx, ty) - at(x - 9, y, tx, ty) + 0.5 * (at(x + 4, y, tx, ty) - at(x - 4, y, tx, ty)), dy = at(x, y + 9, tx, ty) - at(x, y - 9, tx, ty) + 0.5 * (at(x, y + 4, tx, ty) - at(x, y - 4, tx, ty));
    data[i] = 255 * (1 - Math.exp(-1.9 * thick[y * w + x])); data[i + 1] = 255 * clamp(0.5 - dx * 0.75); data[i + 2] = 255 * clamp(0.5 - dy * 0.75); data[i + 3] = 255;
  }
  puffMap = new THREE.DataTexture(data, w, h); puffMap.minFilter = THREE.LinearMipmapLinearFilter; puffMap.magFilter = THREE.LinearFilter; puffMap.generateMipmaps = true; puffMap.needsUpdate = true;
  return puffMap;
}
/** The engine under smoke, blasts and clouds. `place(i, t, p)` fills p.x p.y p.z p.size p.alpha p.turn p.heat for puff i at time t. */
export function puffs(count, place, { color = '#8d8a88', dark = '#35353b', glow = 1, order = 1 } = {}) {
  const g = QUAD(), center = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3), info = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4), more = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2);
  for (const a of [center, info, more]) a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('center', center); g.setAttribute('info', info); g.setAttribute('more', more); g.instanceCount = count;
  const uniforms = { map: { value: puffPicture() }, color: { value: new THREE.Color(color) }, dark: { value: new THREE.Color(dark) }, glow: { value: glow }, time: { value: 0 } };
  const mesh = softMesh(g, { uniforms, order,
    vertex: `attribute vec3 center; attribute vec4 info; attribute vec2 more; varying vec2 spot; varying vec2 turn; varying float alpha; varying float heat; varying float tile; varying float big;
      void main() { vec4 v = modelViewMatrix * vec4(center, 1.0); big = info.x * length(modelMatrix[0].xyz); turn = vec2(cos(info.z), sin(info.z)); spot = position.xy; alpha = info.y; heat = more.x; tile = info.w;
        v.xy += position.xy * big; away = -v.z; gl_Position = projectionMatrix * v; if (alpha < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragment: `uniform sampler2D map; uniform vec3 color; uniform vec3 dark; uniform float glow; uniform float time; varying vec2 spot; varying vec2 turn; varying float alpha; varying float heat; varying float tile; varying float big;
      vec4 look(vec2 p, float n) { p = clamp(p * 0.5 + 0.5, 0.012, 0.988); return texture2D(map, (p + vec2(mod(n, 4.0), floor(n / 4.0))) / vec2(4.0, 2.0)); }
      void main() {
        vec2 q = mat2(turn.x, -turn.y, turn.y, turn.x) * spot; if (dot(q, q) > 1.0) discard;
        vec4 b = look(q * 0.6 + 0.12 * vec2(sin(time * 0.35 + tile), cos(time * 0.3)), mod(tile + 3.0, 8.0)), a = look(q + (b.gb - 0.5) * 0.42, tile);
        vec2 n2 = mat2(turn.x, turn.y, -turn.y, turn.x) * ((a.gb - 0.5) * 1.7 + (b.gb - 0.5) * 0.5 + q * 0.45); vec3 n = normalize(vec3(n2, 0.7));
        float lit = smoothstep(-0.75, 0.95, dot(n, normalize((viewMatrix * vec4(light, 0.0)).xyz)));
        float o = a.r * alpha * behind(big * 0.45 + 0.001) * smoothstep(0.0, big * 0.6, away - near); if (o < 0.003) discard;
        vec3 c = mix(dark * (shadeColor + 0.18 * lightColor), color * (lightColor * 0.8 + shadeColor * 0.35), lit);
        c = inFog(c) + heatColor(heat * (0.35 + 0.9 * a.r)) * glow * smoothstep(0.0, 0.25, heat);
        gl_FragColor = vec4(c * o, o);
      }` });
  const p = {}, list = Array.from({ length: count }, (_, i) => ({ i })), place3 = new THREE.Vector3();
  return timed(mesh, (t, camera) => {
    uniforms.time.value = t;
    const view = new THREE.Matrix4().multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
    for (const e of list) {
      Object.assign(p, { x: 0, y: 0, z: 0, size: 1, alpha: 1, turn: 0, heat: 0 }); place(e.i, t, p); Object.assign(e, p);
      e.depth = place3.set(p.x, p.y, p.z).applyMatrix4(view).z;
    }
    list.sort((a, b) => a.depth - b.depth || a.i - b.i);
    list.forEach((e, n) => { center.setXYZ(n, e.x, e.y, e.z); info.setXYZW(n, e.size, clamp(e.alpha), e.turn, e.i % 8); more.setXY(n, e.heat, 0); });
    center.needsUpdate = info.needsUpdate = more.needsUpdate = true; list.sort((a, b) => a.i - b.i);
  });
}
const AIR = {
  smoke: { color: '#a09b98', dark: '#4a484e', density: 0.5 }, steam: { color: '#ffffff', dark: '#b9c4d4', density: 0.26 },
  ash: { color: '#8b7f78', dark: '#2c2629', density: 0.95 }, dust: { color: '#d9bd93', dark: '#8a6b4c', density: 0.4 },
  ink: { color: '#3a3f7a', dark: '#0c0d24', density: 0.8 },
};
/** A column that keeps rising. `kind`: smoke, steam, ash (thick), dust, ink. `high` and `wide` in meters, `lean` is the wind,
 *  `seconds` is how long one puff lives, `glow` lights it from below (0 to 1). */
export function smoke({ kind = 'smoke', high = 6, wide = 1, seconds = 5, count = 110, lean = [0.2, 0], density, color, dark, glow = 0, start = -Infinity, stop = Infinity, seed = 1 } = {}) {
  const air = AIR[kind], r = random(seed), bits = Array.from({ length: count }, (_, i) => ({ phase: (i + r()) / count, a: r() * 6.283, out: Math.sqrt(r()), s: 0.7 + 0.6 * r(), turn: r() * 6.3, spin: (r() - 0.5) * 1.6, n: r() * 50 }));
  const thick = density ?? air.density;
  const mesh = puffs(count, (i, t, p) => {
    const b = bits[i], age = ((t / seconds + b.phase) % 1 + 1) % 1, born = t - age * seconds;
    if (born < mesh.start || born > mesh.stop) { p.alpha = 0; return; }
    const y = age ** 0.85, broad = wide * (0.32 + 1.5 * age ** 1.2), swirl = wide * 1.1 * age;
    p.x = Math.cos(b.a) * b.out * broad * 0.7 + lean[0] * high * age ** 1.7 + swirl * noise(y * 3 - t * 0.25 + b.n * 0.03, 2.5, seed);
    p.z = Math.sin(b.a) * b.out * broad * 0.7 + lean[1] * high * age ** 1.7 + swirl * noise(y * 3 - t * 0.25 + b.n * 0.03, 9.5, seed);
    p.y = high * y; p.size = broad * 1.15 * b.s; p.turn = b.turn + b.spin * age;
    p.alpha = thick * smooth(age, 0, 0.07) * (1 - smooth(age, 0.5, 1)); p.heat = glow * (1 - smooth(age, 0, 0.32));
  }, { color: color ?? air.color, dark: dark ?? air.dark });
  return Object.assign(mesh, { start, stop });
}
/** One burst: an explosion (`hot`), a splash of dust, a landing. Call `blast.at(seconds since it happened)`; before 0 it is not there. */
export function blast({ kind = 'smoke', size = 3, count = 90, hot = true, flat = 0, seconds = 3, density, color, dark, seed = 4 } = {}) {
  const air = AIR[kind], r = random(seed), bits = Array.from({ length: count }, () => { const y = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - y * y), far = 0.35 + 0.65 * r(); return { x: Math.cos(a) * s * far, y: (Math.abs(y) * (1 - flat) + 0.06) * far, z: Math.sin(a) * s * far, s: 0.6 + 0.7 * r(), turn: r() * 6.3, late: r() }; });
  const mesh = puffs(count, (i, t, p) => {
    const b = bits[i], k = t / seconds; if (t <= 0 || k >= 1) { p.alpha = 0; return; }
    const out = size * (1 - Math.exp(-7 * k)) * (1 + 0.25 * k);
    p.x = b.x * out; p.y = b.y * out + size * 0.35 * k * (1 - flat); p.z = b.z * out; p.size = size * b.s * (0.14 + 0.42 * (1 - Math.exp(-5 * k))); p.turn = b.turn + k;
    p.alpha = (density ?? Math.min(1, air.density * 1.7)) * (1 - smooth(k, 0.3 + 0.25 * b.late, 1)); p.heat = hot ? 1.1 * Math.exp(-k * (7 + 7 * b.late)) : 0;
  }, { color: color ?? air.color, dark: dark ?? air.dark, glow: 1.1 });
  return mesh.at(-1);
}
/** A soft cloud that takes the light. `size` is its width. */
export function cloud({ size = 6, seed = 1, color = '#ffffff', dark = '#9fb0c8', density = 0.85 } = {}) {
  const r = random(seed), bits = Array.from({ length: 34 }, () => { const x = r() * 2 - 1, top = (1 - x * x) ** 0.8; return { x: x * 0.42 * size, y: size * 0.2 * r() * top, z: (r() - 0.5) * 0.25 * size, size: size * (0.09 + 0.13 * r() * top), turn: r() * 6.3, alpha: density * (0.55 + 0.45 * r()) }; });
  return puffs(34, (i, t, p) => Object.assign(p, bits[i], { x: bits[i].x + size * 0.01 * Math.sin(t * 0.3 + i) }), { color, dark, order: 0 });
}

// ---------------------------------------------------------------- fire and sparks
let noiseMade;
function noisePicture() {
  if (noiseMade) return noiseMade;
  const S = 256, data = new Uint8Array(S * S * 4), ring = (x, y, n, z) => { const a = Math.PI * 2 / S; return rough(Math.cos(x * a) * n + 9, Math.sin(x * a) * n + Math.cos(y * a) * n, Math.sin(y * a) * n + z, 4); };
  for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i += 4) { data[i] = 255 * clamp(0.5 + 0.75 * ring(x, y, 1.5, 0)); data[i + 1] = 255 * clamp(0.5 + 0.75 * ring(x, y, 1.5, 40)); data[i + 2] = 0; data[i + 3] = 255; }
  noiseMade = new THREE.DataTexture(data, S, S); noiseMade.wrapS = noiseMade.wrapT = THREE.RepeatWrapping; noiseMade.minFilter = THREE.LinearMipmapLinearFilter; noiseMade.magFilter = THREE.LinearFilter; noiseMade.generateMipmaps = true; noiseMade.needsUpdate = true;
  return noiseMade;
}
/** Flames, with embers and a flickering light of their own. `power` can be changed at any time: 0 is out, 1 is as built. `tint` for magic or gas flames. */
export function fire({ high = 1.4, wide = 0.7, tongues = 9, embers = true, lamp = true, tint = '#ffffff', seed = 1 } = {}) {
  const r = random(seed), g = QUAD(), seat = new Float32Array(tongues * 4), size = new Float32Array(tongues * 2);
  for (let i = 0; i < tongues; i++) { const a = i * 2.4, out = Math.sqrt(i / tongues) * wide * 0.36; seat.set([Math.cos(a) * out, 0, Math.sin(a) * out, r() * 40], i * 4); size.set([wide * (0.42 + 0.2 * r()), high * (1 - 0.75 * out / wide) * (0.72 + 0.4 * r())], i * 2); }
  g.setAttribute('seat', new THREE.InstancedBufferAttribute(seat, 4)); g.setAttribute('size', new THREE.InstancedBufferAttribute(size, 2)); g.instanceCount = tongues;
  const uniforms = { map: { value: noisePicture() }, time: { value: 0 }, power: { value: 1 }, tint: { value: new THREE.Color(tint) } }, group = new THREE.Group();
  group.add(softMesh(g, { uniforms, order: 3,
    vertex: `attribute vec4 seat; attribute vec2 size; uniform float power; varying vec2 spot; varying float seed;
      void main() { spot = vec2(position.x, position.y * 0.5 + 0.5); seed = seat.w; vec4 w = modelMatrix * vec4(seat.xyz, 1.0); float s = length(modelMatrix[1].xyz); vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - w.xyz));
        w.xyz += side * position.x * size.x * s * (0.4 + 0.6 * power) + normalize(modelMatrix[1].xyz) * (spot.y * 1.08 - 0.06) * size.y * s * power; vec4 v = viewMatrix * w; away = -v.z; gl_Position = projectionMatrix * v; }`,
    fragment: `uniform sampler2D map; uniform float time; uniform float power; uniform vec3 tint; varying vec2 spot; varying float seed;
      void main() { float y = spot.y, t = time + seed; vec2 a = texture2D(map, vec2(spot.x * 0.16 + seed, y * 0.3 - t * 0.42)).rg, b = texture2D(map, vec2(spot.x * 0.42 + seed * 2.0, y * 0.7 - t * 0.85)).rg;
        float x = spot.x + (a.r - 0.5) * 2.0 * y + (b.r - 0.5) * 0.9 * y, w = 0.62 * pow(max(1.0 - y, 0.0), 0.65) * smoothstep(-0.02, 0.16, y) + 0.02;
        float f = 1.0 - abs(x) / w + (b.g - 0.5) * 1.3 * (0.4 + y) - y * 0.35; f = smoothstep(0.0, 1.15, f) * smoothstep(0.0, 0.05, y); f *= smoothstep(0.0, 0.1, power) * behind(0.08);
        if (f < 0.01) discard; gl_FragColor = vec4(heatColor(f * 0.95) * tint * 0.62 * smoothstep(0.0, 0.3, f), 0.5 * f); }` }));
  if (embers) group.add(sparks({ count: 40, speed: high * 1.1, spread: 0.35, gravity: -0.4 * high, seconds: 1.8, size: 0.011 * high ** 0.5, seed: seed + 5, tint }));
  const glow = new THREE.PointLight(new THREE.Color('#ff8a3a').multiply(new THREE.Color(tint)), 1, 0, 2); if (lamp) { glow.position.y = high * 0.5; group.add(glow); }
  Object.defineProperty(group, 'power', { get: () => uniforms.power.value, set: v => { uniforms.power.value = v; } });
  return timed(group, t => { uniforms.time.value = t; glow.intensity = 9 * high * high * uniforms.power.value * (1 + 0.25 * noise(t * 7, seed) + 0.12 * noise(t * 17, seed)); });
}
/** Hot bits that fly, bend down and cool. A fountain, or one burst with `once: true` (then call `at(seconds since)`). `spread` 0 is a jet, 1 is everywhere.
 *  `floor`: how far below their start they go out. Cold ones, like splashes: `cold: '#cfe8ff'`. */
export function sparks({ count = 300, speed = 5, spread = 0.35, gravity = 9.8, seconds = 1.6, size = 0.02, streak = 0.035, floor = 1e9, once = false, start = -1e9, stop = 1e9, tint = '#ffffff', cold, seed = 3 } = {}) {
  const r = random(seed), g = QUAD(), way = new Float32Array(count * 4), more = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const y = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - y * y), v = new THREE.Vector3(Math.cos(a) * s * spread, 1 - spread + y * spread, Math.sin(a) * s * spread).normalize().multiplyScalar(0.35 + 0.65 * Math.sqrt(r()));
    way.set([v.x, v.y, v.z, r()], i * 4); more.set([0.45 + 1.1 * r() ** 2, r()], i * 2);
  }
  g.setAttribute('way', new THREE.InstancedBufferAttribute(way, 4)); g.setAttribute('more', new THREE.InstancedBufferAttribute(more, 2)); g.instanceCount = count;
  const uniforms = { time: { value: 0 }, speed: { value: speed }, gravity: { value: gravity }, seconds: { value: seconds }, size: { value: size }, streak: { value: streak }, floorY: { value: -floor }, once: { value: once ? 1 : 0 }, start: { value: start }, stop: { value: stop },
    tint: { value: new THREE.Color(cold ?? tint) }, cold: { value: cold ? 1 : 0 } };
  const mesh = softMesh(g, { uniforms, blend: cold ? OVER : ADD, order: 4,
    vertex: `attribute vec4 way; attribute vec2 more; uniform float time, speed, gravity, seconds, size, streak, floorY, once, start, stop; uniform vec2 screen; varying vec2 spot; varying float hot; varying float thin;
      vec3 fly(float s) { return way.xyz * speed * s - vec3(0.0, 0.5 * gravity * s * s, 0.0); }
      void main() {
        float life = seconds * (0.55 + 0.45 * more.y), age = once > 0.5 ? time - way.w * 0.06 * seconds : fract(time / life + way.w) * life, born = time - age;
        vec3 here = fly(age); bool gone = age <= 0.0 || age >= life || here.y < floorY || (once < 0.5 && (born < start || born > stop));
        vec4 a = modelViewMatrix * vec4(here, 1.0), b = modelViewMatrix * vec4(fly(max(0.0, age - streak)), 1.0); away = -a.z;
        vec2 along = a.xy / -a.z - b.xy / -b.z; float l = length(along); along = l > 1e-5 ? along / l : vec2(0.0, 1.0);
        float s = size * more.x * length(modelMatrix[0].xyz), least = 1.3 * away * 2.0 / (screen.y * projectionMatrix[1][1]); thin = min(1.0, s / least); s = max(s, least);
        spot = position.xy; vec4 v = position.y > 0.0 ? a : b; v.xy += along * s * position.y + vec2(-along.y, along.x) * s * position.x;
        hot = 1.0 - age / life; gl_Position = gone || a.z > -0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v; }`,
    fragment: `uniform vec3 tint; uniform float cold; varying vec2 spot; varying float hot; varying float thin;
      void main() { float f = smoothstep(1.0, 0.15, length(vec2(spot.x, max(0.0, abs(spot.y) - 0.3) / 0.7))) * behind(0.05) * (0.35 + 0.65 * thin); if (f < 0.01) discard;
        gl_FragColor = cold > 0.5 ? vec4(tint * (lightColor * 0.8 + shadeColor * 0.6) * f * 0.8, f * 0.8) * min(1.0, hot * 4.0) : vec4(heatColor(0.25 + 0.75 * hot) * tint * f * min(1.0, hot * 3.0) * 1.3, 0.0); }` });
  if (once) uniforms.time.value = -1;
  return timed(mesh, t => { uniforms.time.value = t; }).at(once ? -1 : null);
}

// ---------------------------------------------------------------- what hangs in the air (or the water)
const DRIFTS = {
  dust: { size: 0.012, fall: -0.03, sway: 0.25, color: '#ffe9c8', shape: 0, bright: 0.7 }, snow: { size: 0.022, fall: 0.9, sway: 0.5, color: '#ffffff', shape: 0, bright: 1, over: true },
  rain: { size: 0.006, fall: 9, sway: 0, color: '#cfe0f2', shape: 1, bright: 0.45, over: true }, bubbles: { size: 0.035, fall: -0.7, sway: 0.3, color: '#dff6ff', shape: 2, bright: 0.9 },
  plankton: { size: 0.014, fall: 0.05, sway: 0.4, color: '#c8f4e8', shape: 0, bright: 0.6 }, cells: { size: 0.09, fall: 0, sway: 0.6, color: '#ff5a4a', shape: 3, bright: 0.8, over: true },
  fireflies: { size: 0.03, fall: 0, sway: 1.2, color: '#d8ff6a', shape: 0, bright: 3, blink: 1 }, embers: { size: 0.016, fall: -0.9, sway: 0.8, color: '#ff8a30', shape: 0, bright: 3, blink: 0.6 },
};
/** Air full of something: dust, snow, rain, bubbles, plankton, cells (blood), fireflies, embers. `box` is the room it fills [wide, high, deep], centered on it; it never runs out. */
export function drift({ kind = 'dust', box = [8, 8, 8], count = 260, size, color, bright, wind = [0, 0], speed = 1, seed = 7 } = {}) {
  const k = DRIFTS[kind]; if (!k) throw new Error(`There is no drift called "${kind}". There are: ${Object.keys(DRIFTS).join(', ')}`);
  const r = random(seed), g = QUAD(), seat = new Float32Array(count * 4); for (let i = 0; i < seat.length; i++) seat[i] = r();
  g.setAttribute('seat', new THREE.InstancedBufferAttribute(seat, 4)); g.instanceCount = count;
  const uniforms = { time: { value: 0 }, box: { value: new THREE.Vector3(...box) }, move: { value: new THREE.Vector3(wind[0], -k.fall * speed, wind[1]) }, size: { value: size ?? k.size * Math.min(1, Math.max(...box) / 8) }, sway: { value: k.sway * Math.min(1, Math.max(...box) / 8) }, blink: { value: k.blink || 0 }, shape: { value: k.shape }, color: { value: new THREE.Color(color ?? k.color) }, bright: { value: bright ?? k.bright } };
  const mesh = softMesh(g, { uniforms, blend: k.over ? OVER : ADD, order: 2,
    vertex: `attribute vec4 seat; uniform float time, size, sway, shape, blink; uniform vec3 box, move; uniform vec2 screen; varying vec2 spot; varying float seen;
      void main() {
        vec3 p = seat.xyz * box + move * time * (0.6 + 0.8 * seat.w) + sway * 0.35 * vec3(sin(time * 0.7 + seat.w * 40.0), sin(time * 0.5 + seat.x * 40.0) * 0.5, cos(time * 0.6 + seat.y * 40.0)); p = mod(p, box);
        vec3 e = min(p, box - p) / (box * 0.14); seen = clamp(min(e.x, min(e.y, e.z)), 0.0, 1.0) * mix(1.0, 0.5 + 0.5 * sin(time * (2.0 + 3.0 * seat.w) + seat.x * 60.0), blink);
        vec4 v = modelViewMatrix * vec4(p - box * 0.5, 1.0); away = -v.z; float s = size * (0.5 + 1.1 * seat.w * seat.w) * length(modelMatrix[0].xyz), least = 1.2 * away * 2.0 / (screen.y * projectionMatrix[1][1]);
        seen *= min(1.0, s / least) * smoothstep(s * 28.0, s * 70.0, away); s = max(s, least); spot = position.xy;
        if (shape == 1.0) { vec3 a = normalize((modelViewMatrix * vec4(move, 0.0)).xyz); v.xyz += a * position.y * s * 26.0; v.x += position.x * s; } else v.xy += position.xy * s;
        gl_Position = away < 0.02 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v; }`,
    fragment: `uniform vec3 color; uniform float bright; uniform float shape; varying vec2 spot; varying float seen;
      void main() { float d = length(spot), f;
        if (shape == 1.0) f = (1.0 - abs(spot.x)) * (1.0 - abs(spot.y)); else if (shape == 2.0) f = smoothstep(1.0, 0.92, d) * (0.12 + 0.8 * smoothstep(0.6, 0.95, d) + 1.6 * smoothstep(0.3, 0.05, length(spot - vec2(-0.35, 0.4))));
        else if (shape == 3.0) f = smoothstep(1.0, 0.8, d) * (0.55 + 0.45 * smoothstep(0.1, 0.7, d)); else f = pow(max(0.0, 1.0 - d), 1.6);
        f *= seen * behind(0.1); if (f < 0.004) discard; vec3 c = color * bright * (shape == 3.0 ? lightColor * 0.5 + shadeColor * 0.6 : mix(vec3(1.0), lightColor, 0.4)); gl_FragColor = vec4(inFog(c) * f, min(1.0, f)); }` });
  return timed(mesh, t => { uniforms.time.value = t; });
}
/** Shafts of light that hang down from where you put them: under water, in a forest, through a window. */
export function rays({ count = 14, wide = 8, high = 10, deep = 6, color = '#d6f3ff', strength = 0.16, lean = 0.25, seed = 5 } = {}) {
  const r = random(seed), g = QUAD(), seat = new Float32Array(count * 4); for (let i = 0; i < count; i++) seat.set([(r() - 0.5) * wide, (r() - 0.5) * deep, 0.3 + r(), r()], i * 4);
  g.setAttribute('seat', new THREE.InstancedBufferAttribute(seat, 4)); g.instanceCount = count;
  const uniforms = { time: { value: 0 }, color: { value: new THREE.Color(color) }, strength: { value: strength }, high: { value: high }, lean: { value: lean }, broad: { value: wide / 11 } };
  const mesh = softMesh(g, { uniforms, blend: ADD, order: 5,
    vertex: `attribute vec4 seat; uniform float time, high, lean, broad; varying vec2 spot; varying float seen;
      void main() { spot = vec2(position.x, 0.5 - position.y * 0.5); seen = 0.35 + 0.65 * sin(time * (0.35 + 0.5 * seat.w) + seat.w * 40.0) * sin(time * 0.23 + seat.z * 30.0) + 0.2; seen = max(seen, 0.0);
        vec3 p = vec3(seat.x + position.x * broad * seat.z * (0.5 + 0.8 * spot.y) - lean * high * spot.y, -high * spot.y, seat.y); vec4 v = modelViewMatrix * vec4(p, 1.0); away = -v.z; gl_Position = projectionMatrix * v; }`,
    fragment: `uniform vec3 color; uniform float strength; varying vec2 spot; varying float seen;
      void main() { float f = pow(max(0.0, 1.0 - abs(spot.x)), 1.7) * smoothstep(0.0, 0.1, spot.y) * pow(1.0 - spot.y, 1.3) * seen * strength * behind(0.6) * smoothstep(0.3, 2.0, away); if (f < 0.001) discard; gl_FragColor = vec4(color * f, 0.0); }` });
  return timed(mesh, t => { uniforms.time.value = t; });
}

// ---------------------------------------------------------------- water
const WAVES = [[0.42, 1, 0.3], [0.26, 0.62, 1.1], [0.15, 0.41, -0.5], [0.09, 0.26, 2.0], [0.05, 0.17, -1.4], [0.03, 0.11, 0.8]];       // share of the height, share of the length, direction
const PEAK = 1.7;                                                                                                                      // above 1: pointed crests, round valleys
/** Water to the horizon, in world meters, flat at the mesh's own height. `waves`: how high, `length`: from crest to crest. 0.03/1.5 is a pond, 0.6/14 a sea, 4/70 a storm.
 *  `clear` 0 to 1 lets you see into it. `water.height(x, z)` is where the surface is right now: put boats on it. */
export function water({ waves = 0.35, length = 9, color = '#2c8f9e', deep = '#06283d', foam = 0.5, clear = 0, reach = 900, detail = 300, geometry } = {}) {
  const list = WAVES.map(([share, l, turn]) => { const k = 2 * Math.PI / (length * l); return { a: waves * share, x: Math.cos(turn) * k, z: Math.sin(turn) * k, w: Math.sqrt(9.81 * k) }; });
  const g = geometry ?? new THREE.BufferGeometry();
  if (!geometry) {
    const place = [], index = [], around = 260;
    for (let i = 0; i <= detail; i++) for (let j = 0; j <= around; j++) { const out = reach * (i / detail) ** 2.6, a = j / around * Math.PI * 2; place.push(Math.cos(a) * out, 0, Math.sin(a) * out); if (i < detail && j < around) { const p = i * (around + 1) + j, q = p + around + 1; index.push(p, p + 1, q, q, p + 1, q + 1); } }
    g.setIndex(index); g.setAttribute('position', new THREE.Float32BufferAttribute(place, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(place.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  }
  const n = v => v.toFixed(5), wave = list.map(w => `{ float a = p.x * ${n(w.x)} + p.y * ${n(w.z)} - kClock * ${n(w.w)}, s = 0.5 + 0.5 * sin(a), m = pow(s, ${n(PEAK)}); h.x += ${n(w.a)} * (2.0 * m - 0.85); float d = ${n(w.a * PEAK)} * pow(max(s, 1e-4), ${n(PEAK - 1)}) * cos(a); h.y += d * ${n(w.x)}; h.z += d * ${n(w.z)}; }`).join('\n');
  const material = new THREE.MeshPhysicalMaterial({ color: deep, roughness: 0.13, envMapIntensity: 1.1, side: THREE.DoubleSide, transparent: clear > 0 });
  const head = `uniform float kClock; vec3 kWaves(vec2 p) { vec3 h = vec3(0.0); ${wave} return h; }`;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { kClock: shared.clock, shallow: { value: new THREE.Color(color) }, foam: { value: foam }, clear: { value: clear }, waves: { value: waves } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 kW; varying float kTop; ${head}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec4 w = modelMatrix * vec4(position, 1.0); kTop = normal.y; transformed.y += kWaves(w.xz).x * step(0.5, normal.y); kW = (modelMatrix * vec4(transformed, 1.0)).xyz; }');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 kW; varying float kTop; uniform vec3 shallow; uniform float foam; uniform float clear; uniform float waves; ${NOISE} ${head} float kFresnel = 0.0;
        float kRipple(vec2 p) { return kRough(vec3(p * 0.9 + kClock * 0.25, kClock * 0.35), 5); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 kWv = kWaves(kW.xz); vec2 one = vec2(length(dFdx(kW.xz)), length(dFdy(kW.xz))); kFoot = max(one.x, one.y) * 2.0; float kOn = step(0.5, kTop);
        { float e = max(0.03, kFoot * 0.4), a = kRipple(kW.xz * 2.0), x = kRipple(kW.xz * 2.0 + vec2(e, 0.0)) - a, z = kRipple(kW.xz * 2.0 + vec2(0.0, e)) - a; float r = (0.05 + 0.1 * min(waves, 1.0)) / e;
          vec3 n = normalize(vec3(-kWv.y - x * r, 1.0, -kWv.z - z * r)); if (kOn > 0.5) normal = normalize((viewMatrix * vec4(n, 0.0)).xyz) * faceDirection; }
        kFresnel = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 4.0);
        { float crest = clamp(0.35 + 0.75 * kWv.x / max(waves, 0.001), 0.0, 1.0); vec3 c = mix(diffuseColor.rgb, shallow, 0.12 + 0.75 * crest * crest);
          float f = smoothstep(0.52, 0.95, crest + 0.55 * kRough(vec3(kW.xz * 1.6, kClock * 0.3), 6)) * foam * kOn * smoothstep(0.05, 0.3, waves); diffuseColor.rgb = mix(c, vec3(0.9, 0.95, 0.97), f); roughnessFactor = mix(roughnessFactor, 0.8, f);
          diffuseColor.a = mix(1.0 - clear, 1.0, max(kFresnel, f)); }`);
  };
  material.customProgramCacheKey = () => 'kit-water' + wave;
  const mesh = new THREE.Mesh(g, material); mesh.receiveShadow = true; mesh.frustumCulled = false;
  mesh.height = (x, z, t = shared.clock.value) => mesh.position.y + list.reduce((h, w) => h + w.a * (2 * (0.5 + 0.5 * Math.sin(x * w.x + z * w.z - t * w.w)) ** PEAK - 0.85), 0);
  return mesh;
}
