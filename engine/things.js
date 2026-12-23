// Things to put in a scene, all made in code. One unit is one meter. Everything takes a seed where chance is
// involved, so a picture comes out the same every time. Add your own things here and every short can use them.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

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
const hash = (x, y, z) => {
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

// ---------------------------------------------------------------- pictures painted in code
function picture(width, height, paint, { repeat = false, color = true } = {}) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  paint(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}
/** Colors every pixel: `color(x, y)` gives [r, g, b] from 0 to 1. */
const pixels = color => (pen, w, h) => {
  const image = pen.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const c = color(x, y);
    image.data[i] = c[0] * 255; image.data[i + 1] = c[1] * 255; image.data[i + 2] = c[2] * 255; image.data[i + 3] = 255;
  }
  pen.putImageData(image, 0, 0);
};
let grainMade;
/** Fine bumps for ground and cloth. It repeats without a seam. */
function grain() {
  const size = 256, s = t => t * t * (3 - 2 * t);
  const wave = (x, y, n) => {
    const X = x / size * n, Y = y / size * n, a = Math.floor(X), b = Math.floor(Y), g = (i, j) => hash(i % n, j % n, n);
    return lerp(lerp(g(a, b), g(a + 1, b), s(X - a)), lerp(g(a, b + 1), g(a + 1, b + 1), s(X - a)), s(Y - b));
  };
  return grainMade ??= picture(size, size, pixels((x, y) => { const v = 0.5 * wave(x, y, 8) + 0.3 * wave(x, y, 32) + 0.2 * wave(x, y, 96); return [v, v, v]; }), { repeat: true, color: false });
}

// ---------------------------------------------------------------- sky and light
/** A sky that goes through these colors from the top of the picture to the bottom. */
export const sky = colors => picture(4, 512, (pen, w, h) => {
  const g = pen.createLinearGradient(0, 0, 0, h);
  colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
  pen.fillStyle = g; pen.fillRect(0, 0, w, h);
});

/** Sunlight with shadows round `focus`. Shadows only exist within `reach` meters of it: keep it small and they stay crisp. */
export function sun({ from = [6, 9, 7], color = '#fff3df', strength = 3.4, focus = [0, 1, 0], reach = 7 } = {}) {
  const group = new THREE.Group(), light = new THREE.DirectionalLight(color, strength), way = new THREE.Vector3(...from).normalize().multiplyScalar(60);
  light.castShadow = true; light.shadow.mapSize.set(2048, 2048); light.shadow.bias = -0.0004; light.shadow.normalBias = 0.03; light.shadow.radius = 2.5;
  Object.assign(light.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 140 });
  group.add(light, light.target);
  group.follow = point => { light.target.position.copy(point); light.position.copy(point).add(way); };    // for a subject that travels
  group.follow(new THREE.Vector3(...focus));
  return group;
}
/** Soft light from everywhere, one color from above and one from below: what lets you see into the shadows. */
export const fill = (above, below, strength) => new THREE.HemisphereLight(above, below, strength);

export function stars({ count = 2600, seed = 3, far = 3000 } = {}) {
  const r = random(seed), place = [], colors = [], color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const y = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - y * y), bright = 0.35 + 1.6 * r() ** 5;
    place.push(s * Math.cos(a) * far, y * far, s * Math.sin(a) * far);
    color.setHSL(r() < 0.6 ? 0.6 : 0.09, 0.4 * r(), 0.8).multiplyScalar(bright); colors.push(color.r, color.g, color.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(place, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const dot = picture(32, 32, pen => {
    const d = pen.createRadialGradient(16, 16, 0, 16, 16, 16); d.addColorStop(0, '#fff'); d.addColorStop(0.35, '#fffc'); d.addColorStop(1, '#fff0');
    pen.fillStyle = d; pen.fillRect(0, 0, 32, 32);
  });
  const points = new THREE.Points(g, new THREE.PointsMaterial({ size: far * 0.006, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  points.frustumCulled = false;
  return points;
}
export function cloud({ size = 6, seed = 1, color = '#ffffff' } = {}) {
  const group = new THREE.Group(), r = random(seed), material = new THREE.MeshStandardMaterial({ color, roughness: 1, emissive: color, emissiveIntensity: 0.12, fog: false });
  for (let i = 0; i < 9; i++) {
    const k = i / 8 - 0.5, puff = new THREE.Mesh(new THREE.SphereGeometry(size * (0.13 + 0.17 * (1 - Math.abs(k * 1.7))) * (0.8 + 0.4 * r()), 24, 16), material);
    puff.position.set(k * size, size * 0.06 * r(), size * 0.2 * (r() - 0.5)); puff.scale.y = 0.72; group.add(puff);
  }
  return group;
}

/** A planet. `paint(x, y, z)` gives the color [r, g, b], 0 to 1, of the point in that direction. `air` colors its thin edge of
 *  atmosphere, lit from the direction `light`. `relief` roughens the surface, for a planet that fills the picture. */
export function planet({ radius = 1, paint, air, airStrength = 1, light = [1, 0.3, 0.4], detail = 1024, relief = 0 }) {
  const map = picture(detail, detail / 2, pixels((x, y) => {
    const up = Math.PI * (y + 0.5) / (detail / 2), a = 2 * Math.PI * x / detail, s = Math.sin(up);
    return paint(-Math.cos(a) * s, Math.cos(up), Math.sin(a) * s);
  }));
  const group = new THREE.Group(), bumps = grain().clone(); bumps.repeat.set(20, 10);
  group.add(new THREE.Mesh(new THREE.SphereGeometry(radius, 192, 96), new THREE.MeshStandardMaterial({ map, roughness: 1, envMapIntensity: 0, fog: false, ...(relief && { bumpMap: bumps, bumpScale: relief }) })));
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

/** Land on a round world of any size, finely made near the middle and coarse far away. `height(x, z)` and `color(x, z, height)` shape it. */
export function ground({ radius = 5000, reach = 400, height = () => 0, color = () => '#888', rings = 260, around = 320, bump = 0.8, grainSize = 3 }) {
  const place = [], colors = [], uv = [], index = [], c = new THREE.Color();
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= around; j++) {
    const out = reach * (i / rings) ** 2.3, a = j / around * Math.PI * 2, x = Math.cos(a) * out, z = Math.sin(a) * out, h = height(x, z), turn = out / radius;
    place.push(Math.cos(a) * Math.sin(turn) * (radius + h), Math.cos(turn) * (radius + h) - radius, Math.sin(a) * Math.sin(turn) * (radius + h));
    c.set(color(x, z, h)); colors.push(c.r, c.g, c.b); uv.push(x / grainSize, z / grainSize);
    if (i < rings && j < around) { const p = i * (around + 1) + j, q = p + around + 1; index.push(p, p + 1, q, q, p + 1, q + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setIndex(index);
  g.setAttribute('position', new THREE.Float32BufferAttribute(place, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, bumpMap: grain(), bumpScale: bump, envMapIntensity: 0.25 }));
  mesh.receiveShadow = true;
  return mesh;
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
export function grass({ count = 26000, reach = 16, height = () => 0, colors = ['#3f8f2f', '#8cc63f'], seed = 2 } = {}) {
  const blade = new THREE.ConeGeometry(0.022, 1, 3, 1), a = new THREE.Color(colors[0]), b = new THREE.Color(colors[1]); blade.translate(0, 0.5, 0);
  const mesh = many(count, blade, new THREE.MeshStandardMaterial({ roughness: 0.85, envMapIntensity: 0.3 }), (i, r, d, c) => {
    const out = reach * Math.sqrt(r()), turn = r() * Math.PI * 2, x = Math.cos(turn) * out, z = Math.sin(turn) * out;
    d.position.set(x, height(x, z) - 0.02, z); d.rotation.set((r() - 0.5) * 0.7, r() * 6, (r() - 0.5) * 0.7);
    d.scale.y = (0.07 + 0.15 * r()) * (0.6 + 0.4 * noise(x * 0.6, z * 0.6));
    c.copy(a).lerp(b, clamp(0.5 + 0.5 * noise(x * 0.35, z * 0.35) + 0.35 * (r() - 0.5)));
  }, seed);
  mesh.castShadow = false;
  return mesh;
}
/** Stones scattered from `clear` meters outward, on land with this `height`. */
export function stones({ count = 500, clear = 1.6, reach = 45, biggest = 0.3, height = () => 0, color = '#a09c95', seed = 12 } = {}) {
  return many(count, new THREE.DodecahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), (i, r, d, c) => {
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

/** Bits kicked up by feet. They fly the way things do without air: up and straight back down, no drifting cloud. `puff.at(seconds since)` */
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
/** The little astronaut, 1.8 m tall, facing the camera (+z). Move it with `astronaut.position`, bend it with `astronaut.pose({...})`.
 *  Colors: `suit`, `trim` (the stripes), `gloves`, `dark` (boots and chest panel), `visor`. */
export function astronaut({ suit = '#e4e2dc', trim = '#ff6b2c', gloves = trim, dark = '#3b4152', visor = '#e8a13a' } = {}) {
  const plain = (color, roughness = 0.6, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...more });
  const cloth = plain(suit, 0.62, { bumpMap: grain(), bumpScale: 0.25 }), stripe = plain(trim), gray = plain(dark), light = c => plain(c, 0.5, { emissive: c, emissiveIntensity: 1.4 });
  const glass = new THREE.MeshPhysicalMaterial({ color: visor, metalness: 1, roughness: 0.13, envMapIntensity: 3.2, clearcoat: 1 });
  const add = (parent, geometry, material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const joint = (parent, x, y, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const box = (w, h, d, round) => new RoundedBoxGeometry(w, h, d, 6, round), ball = r => new THREE.SphereGeometry(r, 48, 32);
  const limb = (r, long) => { const g = new THREE.CapsuleGeometry(r, long, 8, 20); g.translate(0, -long / 2, 0); return g; };
  const band = (r, thick) => { const g = new THREE.TorusGeometry(r, thick, 10, 32); g.rotateX(Math.PI / 2); return g; };

  const body = new THREE.Group(), hips = joint(body, 0, 0.74), chest = joint(hips, 0, 0.06), head = joint(chest, 0, 0.6);
  add(hips, box(0.4, 0.24, 0.3, 0.11), cloth, 0, 0.02); add(hips, band(0.185, 0.028), stripe, 0, 0.13).scale.z = 0.8;
  add(chest, new THREE.CapsuleGeometry(0.225, 0.2, 10, 32), cloth, 0, 0.3).scale.z = 0.82;
  add(chest, box(0.42, 0.54, 0.2, 0.07), cloth, 0, 0.33, -0.24); add(chest, box(0.36, 0.06, 0.21, 0.02), stripe, 0, 0.42, -0.245);      // the backpack
  add(chest, box(0.22, 0.15, 0.07, 0.025), gray, 0, 0.3, 0.19);
  [['#53e0ff', -0.06], ['#ffd23f', 0], ['#ff5a4d', 0.06]].forEach(([c, x]) => add(chest, ball(0.017), light(c), x, 0.325, 0.226));
  add(chest, band(0.17, 0.035), stripe, 0, 0.55).scale.z = 0.95;
  add(head, ball(0.275), cloth, 0, 0.17); add(head, ball(0.252), glass, 0, 0.17, 0.05).scale.set(0.98, 0.84, 1);
  add(head, new THREE.TorusGeometry(0.212, 0.022, 12, 48), stripe, 0, 0.17, 0.165).scale.y = 0.86;
  for (const s of [-1, 1]) add(head, new THREE.CylinderGeometry(0.062, 0.07, 0.05, 24), gray, 0.272 * s, 0.17, -0.01).rotation.z = Math.PI / 2;

  const arms = [-1, 1].map(s => {
    const top = joint(chest, 0.245 * s, 0.44), elbow = joint(top, 0, -0.24);
    add(top, limb(0.082, 0.22), cloth); add(top, band(0.088, 0.016), stripe, 0, -0.13);
    add(elbow, limb(0.074, 0.18), cloth); add(elbow, band(0.074, 0.02), gray, 0, -0.2); add(elbow, ball(0.088), plain(gloves), 0, -0.27, 0.01);
    return { s, top, elbow };
  });
  const LEG = 0.31, legs = [-1, 1].map(s => {
    const top = joint(hips, 0.115 * s, -0.02), knee = joint(top, 0, -LEG), foot = joint(knee, 0, -LEG);
    add(top, limb(0.108, LEG - 0.02), cloth); add(knee, limb(0.1, LEG - 0.08), cloth); add(knee, band(0.104, 0.018), stripe, 0, -0.13);
    add(foot, box(0.2, 0.17, 0.33, 0.07), gray, 0, -0.012, 0.045);
    return { s, top, knee, foot };
  });

  /** bend: knees, 0 to 1 · lifted: true pulls the feet up instead of lowering the body (in the air) · arms: 0 down, 1 straight up
   *  · spread: arms and legs outward · lean: forward · look: head up (+) or down (-) · turn: head to a side · kick: legs apart, front and back */
  body.pose = ({ bend = 0, lifted = false, arms: raise = 0, spread = 0.12, lean = 0, look = 0, turn = 0, kick = 0 } = {}) => {
    const drop = 0.24 * bend, fold = Math.acos(clamp(1 - drop / (2 * LEG), -1, 1));
    hips.position.y = lifted ? 0.74 : 0.74 - drop;
    for (const l of legs) { l.top.rotation.set(-fold - kick * l.s, 0, spread * 0.35 * l.s); l.knee.rotation.x = 2 * fold + Math.abs(kick) * 0.8; l.foot.rotation.x = lifted ? 0.35 * bend : -fold; }
    chest.rotation.x = lean + bend * 0.32; head.rotation.set(-look - bend * 0.2, turn, 0);
    for (const a of arms) { a.top.rotation.set(0.35 * bend - 0.12, 0, a.s * lerp(0.16 + spread, 2.75, clamp(raise))); a.elbow.rotation.set(-0.45 - 0.35 * bend, 0, a.s * 0.12); }
  };
  body.pose();
  return body;
}
