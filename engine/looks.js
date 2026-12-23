// Light, sky, haze and finish that belong together, by name. One line makes a place:
//   const light = look(scene, 'sunset', { focus: [0, 1, 0], reach: 6 });
import * as THREE from 'three';
import { NOISE, picture, random, shared } from './base.js';
import { drift, rays } from './effects.js';

/** A plain sky that goes through these colors from the top of the picture to the bottom. `look` makes a better one. */
export const sky = colors => picture(4, 512, (pen, w, h) => {
  const g = pen.createLinearGradient(0, 0, 0, h);
  colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
  pen.fillStyle = g; pen.fillRect(0, 0, w, h);
});

/** Sunlight with shadows round `focus`. Shadows only exist within `reach` meters of it: keep it small and they stay crisp. */
export function sun({ from = [6, 9, 7], color = '#fff3df', strength = 3.4, focus = [0, 1, 0], reach = 7 } = {}) {
  const far = Math.max(60, reach * 6), group = new THREE.Group(), light = new THREE.DirectionalLight(color, strength), way = new THREE.Vector3(...from).normalize().multiplyScalar(far);
  light.castShadow = true; light.shadow.mapSize.set(3072, 3072); light.shadow.bias = -0.0004; light.shadow.normalBias = 0.0045 * reach; light.shadow.radius = 3.5;
  Object.assign(light.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: far / 60, far: far * 2.4 });
  group.add(light, light.target); group.light = light;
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
  points.frustumCulled = false; points.renderOrder = -900;
  points.material.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\ngl_Position.z = 0.999999 * gl_Position.w;'); };       // behind everything, however far that is
  return points;
}

// from: where the light comes from. sun, above, below, rim: its colors. haze: how far you can see, in `reach`es. sky: top, middle, horizon, below.
const LOOKS = {
  day: { sky: ['#0f4db4', '#2f86e4', '#a6d2f3', '#7f957a'], from: [5, 7, 6], sun: '#fff0d6', strength: 3.3, above: '#bcdcff', below: '#7d8a5c', soft: 1.0, rim: '#d8e8ff', rimStrength: 0.5, clouds: 0.42, haze: 70, glow: 0.14, contrast: 0.1, color: 1.08, shade: '#eef3ff', shine: '#fffaf0' },
  cloudy: { sky: ['#33404e', '#5f7284', '#a3b4bf', '#5c6466'], from: [3, 9, 5], sun: '#e4ecf4', strength: 1.3, above: '#c6d3e2', below: '#6b6b64', soft: 1.7, rim: '#dfeaff', rimStrength: 0.6, clouds: 0.8, haze: 28, glow: 0.12, contrast: 0.14, color: 0.95, shade: '#e6f0ff', shine: '#fbfdff' },
  sunset: { sky: ['#39548f', '#c07c74', '#ffad66', '#4a3540'], from: [-7, 2.6, 3], sun: '#ffb26b', strength: 3.5, above: '#8f8ccf', below: '#7a4c3c', soft: 0.95, rim: '#ff9a5a', rimStrength: 1.4, clouds: 0.45, haze: 45, glow: 0.24, contrast: 0.12, color: 1.1, shade: '#e8e6ff', shine: '#fff2df' },
  night: { sky: ['#030617', '#0a1838', '#24456f', '#0b1018'], from: [4, 7, 4], sun: '#a9c6ff', strength: 1.7, above: '#456099', below: '#161c2a', soft: 0.85, rim: '#7fa8ff', rimStrength: 1.6, clouds: 0.25, stars: true, haze: 40, glow: 0.34, contrast: 0.1, color: 1.08, shade: '#e3ecff', shine: '#fff8ee' },
  studio: { sky: ['#20293c', '#33415c', '#55678a', '#2a3448'], from: [4, 7, 6], sun: '#fff4e6', strength: 3.0, above: '#e6eeff', below: '#7d7a86', soft: 0.9, rim: '#ffffff', rimStrength: 2.2, floor: true, room: true, glow: 0.16, contrast: 0.1, color: 1.06, shade: '#edf1ff', shine: '#fffaf2' },
  underground: { sky: ['#1b100c', '#3a251b', '#5a3a29', '#22150f'], from: [3, 5, 7], sun: '#ffd9b0', strength: 2.7, above: '#a08a7c', below: '#5a3a26', soft: 0.85, rim: '#ff9a5a', rimStrength: 1.2, air: 'dust', room: true, haze: 14, glow: 0.3, contrast: 0.08, color: 1.08, shade: '#f0ecff', shine: '#fff4e2' },
  underwater: { sky: ['#8fe6ea', '#1c93b0', '#0c5876', '#042436'], from: [1.5, 9, 3], sun: '#d6fbff', strength: 2.7, above: '#7fdbe6', below: '#0f4a60', soft: 1.25, rim: '#8ff0ff', rimStrength: 1.1, air: 'plankton', rays: true, caustics: 0.75, haze: 5, glow: 0.22, contrast: 0.08, color: 1.08, shade: '#dcf4ff', shine: '#f4fffb' },
  space: { sky: ['#010208', '#02040c', '#040712', '#010208'], from: [7, 4, 5], sun: '#fff8ec', strength: 3.9, above: '#8fa9d8', below: '#3a3a44', soft: 0.3, rim: '#9fc0ff', rimStrength: 0.35, stars: true, room: true, reflections: 0.25, glow: 0.3, contrast: 0.06, color: 1.06, shade: '#ffffff', shine: '#ffffff' },
  inside: { sky: ['#a8382e', '#7a2022', '#4a1016', '#2a070c'], from: [3, 6, 6], sun: '#ffe2cf', strength: 2.7, above: '#ffab98', below: '#8a2a30', soft: 1.1, rim: '#ff7a66', rimStrength: 2.0, air: 'cells', room: true, murky: 1, haze: 7, glow: 0.24, contrast: 0.08, color: 1.05, shade: '#ffeef2', shine: '#fff6ee' },
};

function dome(l, from) {
  const color = c => ({ value: new THREE.Color(c) }), high = Boolean(l.clouds);
  const uniforms = { top: color(l.sky[0]), middle: color(l.sky[1]), low: color(l.sky[2]), under: color(l.sky[3]), sunWay: { value: from.clone().normalize() }, sunColor: { value: new THREE.Color(l.sun).multiplyScalar(Math.min(1.6, l.strength / 2)) },
    clouds: { value: l.clouds || 0 }, kClock: shared.clock, disc: { value: l.disc ?? (high ? 1 : 0) }, murky: { value: l.murky || 0 }, wet: { value: l.rays ? 1 : 0 }, day: { value: l.stars ? 0.05 : Math.min(1, l.strength / 2.4) } };
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 way; void main() { way = position; vec4 v = projectionMatrix * vec4(mat3(viewMatrix) * position * 10.0, 1.0); gl_Position = v.xyww; }',
    fragmentShader: `uniform vec3 top, middle, low, under, sunWay, sunColor; uniform float clouds, kClock, disc, murky, wet, day; varying vec3 way; ${NOISE}
      float cover(vec3 w) { vec3 p = w * vec3(2.6, 5.6, 2.6) + vec3(kClock * 0.012, -kClock * 0.004, 5.0); p += 0.22 * kRough(p * 1.7 + 9.0, 3); return smoothstep(0.4 - clouds * 0.95, 0.68 - clouds * 0.85, kRough(p, 7) + 0.35 * kNoise(p * 0.4 + 3.0)); }
      void main() {
        vec3 w = normalize(way); float y = w.y; vec3 c = mix(low, middle, smoothstep(-0.02, 0.2, y)); c = mix(c, top, smoothstep(0.12, 0.7, y)); c = mix(c, under, smoothstep(0.0, -0.35, y));
        float s = max(0.0, dot(w, sunWay)); c += sunColor * disc * (0.16 * pow(s, 6.0) + 0.3 * pow(s, 60.0) + 5.0 * smoothstep(0.9993, 0.9997, s));
        if (clouds > 0.0 && y > 0.0) { kFoot = 0.004; float a = cover(w), b = cover(normalize(w + vec3(sunWay.x * 0.07, 0.06, sunWay.z * 0.07))); vec3 white = max(sunColor * 0.75, 0.0) * day + mix(low, middle, 0.4) * (0.4 + 0.3 * day);
          vec3 lit = mix(mix(middle, low, 0.55) * 0.72, white, clamp(1.15 - 0.95 * b + 0.3 * (1.0 - a), 0.0, 1.0)); c = mix(c, mix(low, lit, smoothstep(-0.02, 0.16, y)), a * 0.96 * smoothstep(0.0, 0.1, y)); }
        c *= 1.0 + murky * (0.8 * kRough(w * 2.4 + vec3(0.0, kClock * 0.03, 0.0), 5) + 0.25);
        if (wet > 0.0 && y > 0.0) { vec2 p = w.xz / (y + 0.2) * 3.0; c += vec3(0.5, 0.9, 0.9) * kCaustic(p, kClock) * smoothstep(0.25, 0.9, y); }
        gl_FragColor = vec4(c, 1.0); }` }));
  mesh.frustumCulled = false; mesh.renderOrder = -1000;
  return mesh;
}

/** Sky, light, shadows, haze and finish in one go. Names: day, cloudy, sunset, night, studio, underground, underwater, space, inside (a body).
 *  `focus` is what it is about, `reach` how many meters round it get shadows (make it fit your subject: 6 for a person, 600 for a mountain).
 *  `from` moves the light. Anything in the list above can be given another value: { haze: 20, sky: [...], clouds: 0, strength: 2, air: false }.
 *  Studio takes `backdrop: '#7a3a4a'`. Returns { sun, follow(point) }. */
export function look(scene, name = 'day', { focus = [0, 1, 0], reach = 7, backdrop, ...change } = {}) {
  if (!LOOKS[name]) throw new Error(`There is no look called "${name}". There are: ${Object.keys(LOOKS).join(', ')}`);
  const l = { ...LOOKS[name], ...change }, from = new THREE.Vector3(...l.from), at = new THREE.Vector3(...focus);
  if (backdrop) { const b = new THREE.Color(backdrop), k = s => b.clone().multiplyScalar(s); l.sky = [k(0.35), k(0.62), b, k(0.45)]; }
  const back = dome(l, from), low = new THREE.Color(l.sky[2]), light = sun({ from: l.from, color: l.sun, strength: l.strength, focus, reach });
  const edge = new THREE.DirectionalLight(l.rim, l.rimStrength), put = p => { light.follow(p); at.copy(p); edge.target.position.copy(p); edge.position.copy(p).add(new THREE.Vector3(-from.x, Math.abs(from.y) * 0.45 + 1, -Math.abs(from.z) - 3).normalize().multiplyScalar(50)); };
  put(at); scene.add(back, light, fill(l.above, l.below, l.soft), edge, edge.target);
  if (l.haze) scene.fog = new THREE.Fog(low, name === 'underwater' || name === 'inside' ? 0 : l.haze * reach * 0.06, l.haze * reach);
  if (l.stars) scene.add(stars());
  if (l.floor) {
    const floor = new THREE.Mesh(new THREE.CircleGeometry(reach * 5, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: low.clone().multiplyScalar(0.42), roughness: 0.6, transparent: true, envMapIntensity: 0.4 }));
    floor.material.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float out01;').replace('#include <begin_vertex>', `#include <begin_vertex>\nout01 = length(position) / ${(reach * 5).toFixed(3)};`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float out01;').replace('#include <opaque_fragment>', 'diffuseColor.a *= 1.0 - smoothstep(0.12, 0.8, out01);\n#include <opaque_fragment>'); };
    floor.receiveShadow = true; floor.renderOrder = -500; floor.position.y = -0.002 * reach; scene.add(floor);
  }
  if (l.air) { const a = drift({ kind: l.air, box: [reach * 2.4, reach * 2.4, reach * 2.4], count: l.air === 'cells' ? 70 : 240 }); a.position.copy(at); a.material.uniforms.size.value *= Math.max(1, reach / 5); scene.add(a); }
  if (l.rays) { const s = rays({ wide: reach * 3, deep: reach * 1.5, high: reach * 2.6 }); s.position.set(at.x, at.y + reach * 1.5, at.z - reach * 0.6); scene.add(s); }
  scene.userData.look = { ...l, name, reach, at, dome: back, way: from.clone().normalize(), sunColor: new THREE.Color(l.sun).multiplyScalar(l.strength / 3), shadeColor: new THREE.Color(l.above).lerp(new THREE.Color(l.below), 0.35).multiplyScalar(0.62 * l.soft) };
  return { sun: light, follow: put };
}
