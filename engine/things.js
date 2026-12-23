// Things to put in a scene, all made in code. One unit is one meter. Everything takes a seed where chance is
// involved, so a picture comes out the same every time. Add your own things here and every short can use them.
// A scene can import everything from this one file. The list with examples is in PARTS.md, pictures in parts.jpg.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp, grain, lerp, many, noise, picture, pixels, random, rough, shared, smooth } from './base.js';
import { surface } from './surfaces.js';
import { form, loft, sculpt } from './forms.js';

export { clamp, grain, lerp, many, mix, noise, picture, random, rough, shared, smooth } from './base.js';
export * from './surfaces.js';
export * from './effects.js';
export * from './looks.js';
export * from './forms.js';

/** A planet. `paint(x, y, z)` gives the color [r, g, b], 0 to 1, of the point in that direction. `air` colors its thin edge of
 *  atmosphere, lit from the direction `light`. `relief` roughens the surface, for a planet that fills the picture. */
export function planet({ radius = 1, paint, air, airStrength = 1, light = [1, 0.3, 0.4], detail = 1024, relief = 0 }) {
  const map = picture(detail, detail / 2, pixels((x, y) => {
    const up = Math.PI * (y + 0.5) / (detail / 2), a = 2 * Math.PI * x / detail, s = Math.sin(up);
    return paint(-Math.cos(a) * s, Math.cos(up), Math.sin(a) * s);
  }));
  const group = new THREE.Group(), bumps = grain().clone(); bumps.repeat.set(20, 10);
  group.add(new THREE.Mesh(new THREE.SphereGeometry(radius, 192, 96), new THREE.MeshStandardMaterial({ map, roughness: 1, fog: false, ...(relief && { bumpMap: bumps, bumpScale: relief }) })));
  if (air) group.add(new THREE.Mesh(new THREE.SphereGeometry(radius * 1.03, 128, 64), new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(air) }, light: { value: new THREE.Vector3(...light) }, strength: { value: airStrength } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
    vertexShader: `varying vec3 n; varying vec3 v;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); n = mat3(modelMatrix) * normal; v = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    // Keep the max(): pow() of a number a hair below zero gives a broken pixel, and the glow spreads it into a black block.
    fragmentShader: `uniform vec3 color; uniform vec3 light; uniform float strength; varying vec3 n; varying vec3 v;
      void main() { float rim = pow(max(0.0, -dot(normalize(n), normalize(v))), 1.4) * 2.6, day = smoothstep(-0.25, 0.5, dot(normalize(n), normalize(light))); gl_FragColor = vec4(color * rim * day * strength, 1.0); }`,
  })));
  return group;
}

// ---------------------------------------------------------------- the ground and what is on it
/** Bowls and rims for `ground`: gives a function that says how high the land is at x, z. Big ones keep their distance: the middle, where you stand and film, stays flat. */
export function craters({ count = 160, reach = 200, smallest = 0.5, biggest = 20, clear = 4, seed = 5 } = {}) {
  const r = random(seed), list = Array.from({ length: count }, () => {
    const size = smallest * (biggest / smallest) ** (r() ** 1.8), a = r() * Math.PI * 2, out = lerp(clear, reach, r() ** 1.7) + size * 3;
    return [Math.cos(a) * out, Math.sin(a) * out, size];
  });
  return (x, z) => {
    let h = 0;
    for (const [cx, cz, size] of list) {
      const d2 = ((x - cx) ** 2 + (z - cz) ** 2) / (size * size);
      if (d2 >= 4) continue;
      const d = Math.sqrt(d2);
      h += size * (d < 1 ? 0.07 - 0.27 * (1 - d2 * d2) : 0.07 * (1 - smooth(d, 1, 2)));
    }
    return h;
  };
}

/** Land on a round world of any size, finely made near the middle and coarse far away. `height(x, z)` shapes it. `kind` is a surface name (grass, sand,
 *  snow, rock, soil...) with `size` for its pattern; or give a `color(x, z, height)` of your own, which also works together with `kind`. */
export function ground({ radius = 5000, reach = 400, height = () => 0, kind, size = 2, color, rings = 260, around = 320, bump = 0.8, grainSize = 3 }) {
  reach = Math.min(reach, radius * 1.5);                                             // no further than a quarter of the way round
  const place = [], colors = [], uv = [], index = [], c = new THREE.Color();
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= around; j++) {
    const out = reach * (i / rings) ** 2.3, a = j / around * Math.PI * 2, x = Math.cos(a) * out, z = Math.sin(a) * out, h = height(x, z), turn = out / radius;
    place.push(Math.cos(a) * Math.sin(turn) * (radius + h), Math.cos(turn) * (radius + h) - radius, Math.sin(a) * Math.sin(turn) * (radius + h));
    c.set(color ? color(x, z, h) : kind ? '#fff' : '#888'); colors.push(c.r, c.g, c.b); uv.push(x / grainSize, z / grainSize);
    if (i < rings && j < around) { const p = i * (around + 1) + j, q = p + around + 1; index.push(p, p + 1, q, q, p + 1, q + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setIndex(index);
  g.setAttribute('position', new THREE.Float32BufferAttribute(place, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, kind ? surface(kind, { size, vertexColors: true, ...(color && { color: '#ffffff' }) }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, bumpMap: grain(), bumpScale: bump, envMapIntensity: 0.25 }));
  mesh.receiveShadow = true;
  return mesh;
}

/** Real blades that move in the wind, within `reach` meters of the middle. */
export function grass({ count = 26000, reach = 16, height = () => 0, colors = ['#3f8f2f', '#8cc63f'], wind = 1, tall = 1, seed = 2 } = {}) {
  const blade = new THREE.ConeGeometry(0.02, 1, 3, 4), a = new THREE.Color(colors[0]), b = new THREE.Color(colors[1]); blade.translate(0, 0.5, 0);
  const material = new THREE.MeshStandardMaterial({ roughness: 0.8, envMapIntensity: 0.3 });
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, { kClock: shared.clock, wind: { value: wind } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float kClock; uniform float wind; varying float up01;').replace('#include <project_vertex>', `up01 = position.y;
      vec3 seat = instanceMatrix[3].xyz; float gust = sin(kClock * 1.6 - seat.x * 0.45 - seat.z * 0.2) + 0.5 * sin(kClock * 3.7 + seat.x * 1.9 + seat.z * 1.3);
      vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0); mvPosition.x += (0.05 + 0.045 * gust) * wind * position.y * position.y; mvPosition = modelViewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float up01;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.35 + 0.95 * up01;');      // dark at the root: that is what makes it thick
  };
  material.customProgramCacheKey = () => 'kit-grass';
  const mesh = many(count, blade, material, (i, r, d, c) => {
    const out = reach * Math.sqrt(r()), turn = r() * Math.PI * 2, x = Math.cos(turn) * out, z = Math.sin(turn) * out;
    d.position.set(x, height(x, z) - 0.02, z); d.rotation.set((r() - 0.5) * 0.7, r() * 6, (r() - 0.5) * 0.7);
    d.scale.y = (0.07 + 0.15 * r()) * (0.6 + 0.4 * noise(x * 0.6, z * 0.6)) * tall;
    c.copy(a).lerp(b, clamp(0.5 + 0.5 * noise(x * 0.35, z * 0.35) + 0.35 * (r() - 0.5)));
  }, seed);
  mesh.castShadow = false;
  return mesh;
}
/** Stones scattered from `clear` meters outward, on land with this `height`. */
export function stones({ count = 500, clear = 1.6, reach = 45, biggest = 0.3, height = () => 0, color = '#a09c95', seed = 12 } = {}) {
  const shape = sculpt(p => form.egg(p, [0, 0, 0], [1, 1, 1]) + 0.38 * rough(p[0] * 1.3 + 5, p[1] * 1.3, p[2] * 1.3, 3), { box: [[-1.4, -1.4, -1.4], [1.4, 1.4, 1.4]], detail: 16 }).geometry;
  return many(count, shape, surface('rock', { color: '#ffffff', size: 0.5 }), (i, r, d, c) => {
    const a = r() * 6.3, out = clear + reach * r() ** 2, x = Math.cos(a) * out, z = Math.sin(a) * out, s = (0.02 + biggest * r() ** 6) * (z > 1 ? 0.35 : 1);      // small in front, or they hide the subject
    d.position.set(x, height(x, z) + s * 0.2, z); d.rotation.set(r() * 6, r() * 6, 0); d.scale.set(s, s * 0.7, s * (0.7 + 0.5 * r()));
    c.set(color).multiplyScalar(0.7 + 0.4 * r());
  }, seed);
}

/** A tall measure with marks. `ruler.at(h)` puts the glowing mark at that height. */
export function ruler({ tall = 4, every = 1, color = '#ffd23f' } = {}) {
  const group = new THREE.Group(), white = new THREE.MeshBasicMaterial({ color: '#ffffff' }), gold = new THREE.MeshBasicMaterial({ color });
  const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m), post = box(0.022, tall, 0.022, white);
  post.position.y = tall / 2; group.add(post);
  for (let i = 0; i <= tall / every * 2; i++) { const tick = box(i % 2 ? 0.1 : 0.2, 0.02, 0.018, white); tick.position.set(i % 2 ? 0.05 : 0.1, i * every / 2, 0); group.add(tick); }
  const mark = box(0.34, 0.05, 0.05, gold), line = box(0.034, 1, 0.034, gold); mark.position.x = 0.12; group.add(mark, line);
  group.at = h => { mark.position.y = h; line.scale.y = Math.max(0.001, h); line.position.y = h / 2; };
  group.at(0);
  return group;
}

/** Bits kicked up by feet. They fly the way things do without air: up and straight back down, no drifting cloud (with air, use `blast({ kind: 'dust', hot: false })`). `puff.at(seconds since)` */
export function puff({ count = 90, speed = 1.6, gravity = 1.62, color = '#b9b4aa', size = 0.02, seed = 9 } = {}) {
  const r = random(seed), bits = Array.from({ length: count }, () => {
    const a = r() * Math.PI * 2, out = speed * (0.35 + 0.65 * r());
    return { x: Math.cos(a) * out, z: Math.sin(a) * out, y: out * (0.25 + 0.7 * r()), s: 0.4 + r() };
  });
  const mesh = many(count, new THREE.IcosahedronGeometry(size, 1), new THREE.MeshStandardMaterial({ color, roughness: 1 }), () => {}), d = new THREE.Object3D();
  mesh.at = t => {
    mesh.visible = t > 0;
    if (t <= 0) return;
    bits.forEach((b, i) => { const y = b.y * t - gravity * t * t / 2; d.position.set(b.x * t, y, b.z * t); d.scale.setScalar(y > -0.03 ? b.s : 0); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix); });
    mesh.instanceMatrix.needsUpdate = true;
  };
  mesh.at(-1);
  return mesh;
}

// ---------------------------------------------------------------- who it is about
const joint = (parent, x, y, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
const LEG = 0.31;
/** The bones both figures share, and the way they bend. */
function skeleton(shoulder = 0.245) {
  const body = new THREE.Group(), hips = joint(body, 0, 0.74), chest = joint(hips, 0, 0.06), head = joint(chest, 0, 0.6);
  const arms = [-1, 1].map(s => { const top = joint(chest, shoulder * s, 0.44), elbow = joint(top, 0, -0.24); return { s, top, elbow }; });
  const legs = [-1, 1].map(s => { const top = joint(hips, 0.115 * s, -0.02), knee = joint(top, 0, -LEG), foot = joint(knee, 0, -LEG); return { s, top, knee, foot }; });
  /** bend: knees, 0 to 1 · lifted: true pulls the feet up instead of lowering the body (in the air) · arms: 0 down, 1 straight up · spread: arms and legs
   *  outward · lean: forward · look: head up (+) or down (-) · turn: head to a side · kick: legs apart, front and back · point: right arm forward, 0 to 1 */
  body.pose = ({ bend = 0, lifted = false, arms: raise = 0, spread = 0.12, lean = 0, look = 0, turn = 0, kick = 0, point = 0 } = {}) => {
    const drop = 0.24 * bend, fold = Math.acos(clamp(1 - drop / (2 * LEG), -1, 1));
    hips.position.y = lifted ? 0.74 : 0.74 - drop;
    for (const l of legs) { l.top.rotation.set(-fold - kick * l.s, 0, spread * 0.35 * l.s); l.knee.rotation.x = 2 * fold + Math.abs(kick) * 0.8; l.foot.rotation.x = lifted ? 0.35 * bend : -fold; }
    chest.rotation.x = lean + bend * 0.32; head.rotation.set(-look - bend * 0.2, turn, 0);
    for (const a of arms) { const p = a.s < 0 ? point : 0; a.top.rotation.set(lerp(0.35 * bend - 0.12 + kick * 0.7 * a.s, -1.5, p), 0, a.s * lerp(0.16 + spread, 2.75, clamp(raise)) * (1 - 0.8 * p)); a.elbow.rotation.set(lerp(-0.45 - 0.35 * bend, -0.05, p), 0, a.s * 0.12); }
  };
  /** Walking, at this many steps so far: `person.walk(t * 2)` takes two steps a second. A step is about 0.55 m, so move it 1.1 m a second. */
  body.walk = (steps, more = {}) => { body.pose({ ...more, kick: 0.42 * Math.sin(steps * Math.PI) }); hips.position.y = 0.74 - 0.028 * Math.abs(Math.sin(steps * Math.PI)); };
  return { body, hips, chest, head, arms, legs };
}
const put = (parent, geometry, material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
const box = (w, h, d, round) => new RoundedBoxGeometry(w, h, d, 6, round), ball = r => new THREE.SphereGeometry(r, 48, 32);
const limb = (r, long) => { const g = new THREE.CapsuleGeometry(r, long, 8, 20); g.translate(0, -long / 2, 0); return g; };
const band = (r, thick) => { const g = new THREE.TorusGeometry(r, thick, 10, 32); g.rotateX(Math.PI / 2); return g; };

/** The little astronaut, 1.8 m tall, facing the camera (+z). Move it with `astronaut.position`, bend it with `astronaut.pose({...})`.
 *  Colors: `suit`, `trim` (the stripes), `gloves`, `dark` (boots and chest panel), `visor`. */
export function astronaut({ suit = '#e4e2dc', trim = '#ff6b2c', gloves = trim, dark = '#3b4152', visor = '#e8a13a' } = {}) {
  const { body, hips, chest, head, arms, legs } = skeleton(), plain = (color, roughness = 0.6, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...more });
  const cloth = surface('fabric', { color: suit }), stripe = surface('plastic', { color: trim }), gray = surface('plastic', { color: dark }), light = c => plain(c, 0.5, { emissive: c, emissiveIntensity: 1.4 });
  const glass = new THREE.MeshPhysicalMaterial({ color: visor, metalness: 1, roughness: 0.13, envMapIntensity: 3.2, clearcoat: 1 });
  put(hips, box(0.4, 0.24, 0.3, 0.11), cloth, 0, 0.02); put(hips, band(0.185, 0.028), stripe, 0, 0.13).scale.z = 0.8;
  put(chest, new THREE.CapsuleGeometry(0.225, 0.2, 10, 32), cloth, 0, 0.3).scale.z = 0.82;
  put(chest, box(0.42, 0.54, 0.2, 0.07), cloth, 0, 0.33, -0.24); put(chest, box(0.36, 0.06, 0.21, 0.02), stripe, 0, 0.42, -0.245);      // the backpack
  put(chest, box(0.22, 0.15, 0.07, 0.025), gray, 0, 0.3, 0.19);
  [['#53e0ff', -0.06], ['#ffd23f', 0], ['#ff5a4d', 0.06]].forEach(([c, x]) => put(chest, ball(0.017), light(c), x, 0.325, 0.226));
  put(chest, band(0.17, 0.035), stripe, 0, 0.55).scale.z = 0.95;
  put(head, ball(0.275), cloth, 0, 0.17); put(head, ball(0.252), glass, 0, 0.17, 0.05).scale.set(0.98, 0.84, 1);
  put(head, new THREE.TorusGeometry(0.212, 0.022, 12, 48), stripe, 0, 0.17, 0.165).scale.y = 0.86;
  for (const s of [-1, 1]) put(head, new THREE.CylinderGeometry(0.062, 0.07, 0.05, 24), gray, 0.272 * s, 0.17, -0.01).rotation.z = Math.PI / 2;
  for (const { top, elbow } of arms) {
    put(top, limb(0.082, 0.22), cloth); put(top, band(0.088, 0.016), stripe, 0, -0.13);
    put(elbow, limb(0.074, 0.18), cloth); put(elbow, band(0.074, 0.02), gray, 0, -0.2); put(elbow, ball(0.088), surface('plastic', { color: gloves }), 0, -0.27, 0.01);
  }
  for (const { top, knee, foot } of legs) {
    put(top, limb(0.108, LEG - 0.02), cloth); put(knee, limb(0.1, LEG - 0.08), cloth); put(knee, band(0.104, 0.018), stripe, 0, -0.13);
    put(foot, box(0.2, 0.17, 0.33, 0.07), gray, 0, -0.012, 0.045);
  }
  body.pose();
  return body;
}

/** A simple person, 1.75 m tall, facing the camera, with the astronaut's poses. Good at a small or middle size, not for a face that fills the picture.
 *  Colors: skin, hair, shirt (null: none), trousers, shoes. Long ago: `robe: '#c9b48a'`, or `skirt: '#e9e2d0'` for a kilt. `hat`: 'hard' (a builder's), 'straw', 'cap', 'cloth', with `hatColor`. */
export function person({ skin = '#c98d6b', hair = '#3a2a20', shirt = '#3f78b5', skirt, trousers = '#3c4152', shoes = '#2b2523', robe, hat, hatColor } = {}) {
  const { body, hips, chest, head, arms, legs } = skeleton(0.2), flesh = surface('skin', { color: skin }), top1 = robe || shirt ? surface('fabric', { color: robe ?? shirt }) : flesh, leg1 = robe || skirt ? flesh : surface('fabric', { color: trousers }), dark = surface('rubber', { color: shoes }), F = form;
  const face = sculpt(p => F.join(0.03, F.join(0.07, F.egg(p, [0, 0.2, -0.005], [0.112, 0.128, 0.125]), F.egg(p, [0, 0.115, 0.028], [0.074, 0.075, 0.08])), F.pill(p, [0, 0.185, 0.115], [0, 0.155, 0.137], 0.012, 0.019), F.egg(p, [-0.113, 0.17, -0.005], [0.018, 0.032, 0.024]), F.egg(p, [0.113, 0.17, -0.005], [0.018, 0.032, 0.024]), F.pill(p, [0, 0.08, -0.02], [0, -0.05, -0.02], 0.052, 0.06)), { box: [[-0.16, -0.12, -0.17], [0.16, 0.36, 0.18]], detail: 56, material: flesh });
  head.add(face); const white = new THREE.MeshStandardMaterial({ color: '#efece6', roughness: 0.25 }), black = new THREE.MeshStandardMaterial({ color: '#17110e', roughness: 0.12 }), brown = surface('fur', { color: hair, size: 0.12 });
  for (const s of [-1, 1]) { put(head, ball(0.019), white, 0.043 * s, 0.19, 0.103).scale.z = 0.6; put(head, ball(0.0115), black, 0.042 * s, 0.19, 0.1105).scale.z = 0.5; put(head, new THREE.CapsuleGeometry(0.0055, 0.03, 4, 10), brown, 0.045 * s, 0.223, 0.111).rotation.z = Math.PI / 2 + 0.12 * s; }
  put(head, new THREE.CapsuleGeometry(0.0045, 0.036, 4, 10), surface('skin', { color: new THREE.Color(skin).multiply(new THREE.Color('#d08a80')) }), 0, 0.115, 0.107).rotation.z = Math.PI / 2;
  head.add(sculpt(p => F.cut(0.02, F.egg(p, [0, 0.222, -0.016], [0.125, 0.13, 0.136]) + 0.006 * noise(p[0] * 40, p[1] * 18, p[2] * 40), Math.max(p[1] - 0.268 + 1.6 * Math.max(0, 0.02 - p[2]), -(p[2] + 0.045))), { box: [[-0.16, 0.05, -0.18], [0.16, 0.39, 0.16]], detail: 56, material: brown }));
  chest.add(loft([[0, 0.04, 0], [0, 0.12, 0], [0, 0.3, 0], [0, 0.44, -0.005], [0, 0.52, -0.015]], [[0.158, 0.11], [0.154, 0.108], [0.178, 0.118], [0.165, 0.098], [0.066, 0.066]], { material: top1 }));
  hips.add(sculpt(p => F.join(0.08, F.egg(p, [0, 0.03, 0], [0.172, 0.12, 0.122]), F.egg(p, [-0.085, -0.03, -0.01], [0.1, 0.1, 0.115]), F.egg(p, [0.085, -0.03, -0.01], [0.1, 0.1, 0.115])), { box: [[-0.22, -0.18, -0.17], [0.22, 0.19, 0.16]], detail: 40, material: robe ? top1 : leg1 }));
  for (const { s, top, elbow } of arms) { put(top, ball(0.068), top1, -0.026 * s, -0.008); top.add(loft([[0, 0, 0], [0, -0.1, 0], [0, -0.24, 0]], [0.062, 0.056, 0.047], { material: robe ? top1 : flesh })); elbow.add(loft([[0, 0, 0], [0, -0.07, 0], [0, -0.23, 0]], [0.046, 0.045, 0.031], { material: robe ? top1 : flesh })); if (!robe) top.add(loft([[0, 0.01, 0], [0, -0.1, 0], [0, -0.17, 0]], [0.068, 0.064, 0.062], { material: top1 })); elbow.add(sculpt(p => F.join(0.02, F.egg(p, [0, -0.27, 0.005], [0.026, 0.05, 0.04]), F.pill(p, [0, -0.25, 0.03], [-0.008 * s, -0.29, 0.055], 0.012, 0.01), F.pill(p, [0, -0.29, 0.012], [0, -0.345, 0.018], 0.018, 0.012)), { box: [[-0.05, -0.38, -0.05], [0.05, -0.2, 0.09]], detail: 26, material: flesh })); }
  for (const { top, knee, foot } of legs) { if (!robe) { top.add(loft([[0, 0.02, 0], [0, -0.14, 0.004], [0, -LEG, 0]], [0.088, 0.083, 0.06], { material: leg1 })); knee.add(loft([[0, 0, 0], [0, -0.1, -0.008], [0, -LEG + 0.05, 0]], [0.06, 0.062, 0.05], { material: leg1 })); } foot.add(sculpt(p => F.join(0.04, F.egg(p, [0, -0.035, -0.02], [0.055, 0.065, 0.075]), F.egg(p, [0, -0.052, 0.09], [0.05, 0.042, 0.095])), { box: [[-0.08, -0.12, -0.12], [0.08, 0.06, 0.21]], detail: 26, material: dark })); }
  if (robe) { const g = new THREE.CylinderGeometry(0.17, 0.31, 0.64, 60, 10, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.07 * Math.sin(a * 9 + 2 * noise(a * 2)) * (0.31 - p.getY(i)) / 0.62; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k * 0.85); } g.computeVertexNormals(); top1.side = THREE.DoubleSide; put(hips, g, top1, 0, -0.27); put(hips, band(0.165, 0.018), surface('fabric', { color: '#7a4a2c' }), 0, 0.05).scale.z = 0.78; }
  if (skirt) { const m = surface('fabric', { color: skirt }); m.side = THREE.DoubleSide; hips.add(loft([[0, 0.1, 0], [0, 0, 0], [0, -0.17, 0], [0, -0.33, 0]], [[0.178, 0.132], [0.212, 0.166], [0.236, 0.2], [0.25, 0.225]], { material: m, open: true, around: 48 })); }
  if (hat === 'cloth') { const m = surface('fabric', { color: hatColor ?? '#e9e2d0' }); head.add(sculpt(p => F.cut(0.015, F.join(0.06, F.egg(p, [0, 0.225, -0.018], [0.136, 0.137, 0.146]), F.egg(p, [0, 0.08, -0.1], [0.13, 0.15, 0.06])), Math.max(p[1] - 0.262, -(p[2] + 0.02 + 0.25 * Math.max(0, 0.1 - p[1])))), { box: [[-0.18, -0.12, -0.2], [0.18, 0.4, 0.17]], detail: 50, material: m })); }
  if (hat === 'hard') { const m = surface('plastic', { color: hatColor ?? '#f2b31c' }); put(head, new THREE.SphereGeometry(0.146, 40, 20, 0, 6.2832, 0, Math.PI / 2), m, 0, 0.235, -0.01).scale.y = 0.88; put(head, new THREE.CylinderGeometry(0.165, 0.17, 0.012, 40), m, 0, 0.238, 0.012); put(head, box(0.03, 0.02, 0.2, 0.009), m, 0, 0.362, -0.01); }
  if (hat === 'straw') { const m = surface('fabric', { color: hatColor ?? '#d9b56a', size: 0.4 }); put(head, new THREE.CylinderGeometry(0.105, 0.14, 0.11, 40), m, 0, 0.3, -0.01); put(head, new THREE.CylinderGeometry(0.27, 0.28, 0.012, 48), m, 0, 0.25, -0.005); }
  if (hat === 'cap') { const m = surface('fabric', { color: hatColor ?? '#b23a32' }); put(head, new THREE.SphereGeometry(0.143, 40, 20, 0, 6.2832, 0, Math.PI / 2), m, 0, 0.237, -0.012).scale.y = 0.85; put(head, new THREE.CylinderGeometry(0.1, 0.1, 0.012, 40), m, 0, 0.24, 0.1).scale.z = 1.15; }
  body.pose();
  return body;
}
