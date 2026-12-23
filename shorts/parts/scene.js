// The shelf: every kind of ready-made part, in use. Each shot is also an example to copy from.
import * as THREE from 'three';
import { astronaut, blast, boulder, building, city, cloud, cutaway, drift, fire, forest, form, grass, ground, lerp, loft, look, mountains, noise, person, planet, rough, sculpt, sliced, smoke, smooth, sparks, stones, surface, sway, trees, water } from '/engine/things.js';

const shot = (i, name, place, fov = 34) => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 6000), more = place(scene, camera) || {};
  return { from: i, to: i + 1, scene, camera, update: more.update || (() => {}), words: ({ top, label }) => { top(name, { y: 0.045, size: 62 }); more.words?.(label); }, ...more.shot };
};
const aim = (camera, from, to) => { camera.position.set(...from); camera.lookAt(...to); };

/** Twelve balls, each made of something else. */
const balls = kinds => (scene, camera) => {
  look(scene, 'studio', { focus: [0, 2.9, 0], reach: 5, floor: false }); aim(camera, [0, 2.6, 15.2], [0, 2.6, 0]);
  const list = kinds.map(([kind, options, name = kind], i) => { const at = [(i % 3 - 1) * 1.62, 5.9 - Math.floor(i / 3) * 1.8, 0], m = new THREE.Mesh(new THREE.SphereGeometry(0.72, 96, 64), surface(kind, options)); m.position.set(...at); m.castShadow = true; scene.add(m); return { at, name }; });
  return { words: label => list.forEach(({ at, name }) => label(name, [at[0], at[1] - 0.86, 0], { size: 42, align: 'center' })) };
};

export default () => [
  shot(0, 'surface 1', balls([['rock'], ['soil'], ['sand'], ['snow'], ['ice'], ['grass'], ['wood'], ['bark'], ['brick'], ['roof'], ['concrete'], ['plaster']])),
  shot(1, 'surface 2', balls([['marble'], ['metal'], ['gold'], ['copper'], ['rust'], ['paint'], ['plastic'], ['rubber'], ['fabric'], ['skin'], ['flesh'], ['scales']])),
  shot(2, 'surface 3', balls([['fur'], ['bone'], ['leaf'], ['molten', { heat: 0.15, size: 0.5 }, 'molten 0.15'], ['molten', { heat: 0.55, size: 0.5 }, 'molten 0.55'], ['molten', { heat: 1, size: 0.5 }, 'molten 1'], ['glass'], ['paint', { color: '#2f6fb0' }], ['skin', { color: '#7a4a33' }], ['flesh', { color: '#d9a08a' }], ['scales', { color: '#a3472f' }], ['windows', { lit: 0.4, size: 0.12 }]])),

  shot(3, 'day · trees · house', (scene, camera) => {
    const land = (x, z) => 0.25 * noise(x / 9, z / 9) + smooth(Math.hypot(x, z), 25, 120) * 12 * (0.5 + rough(x / 50, z / 50));
    look(scene, 'day', { focus: [0, 2, -4], reach: 15 }); aim(camera, [6, 2.4, 24], [0.6, 4.6, -4]);
    const house = building({ wide: 7, high: 3.6 }), oak = trees({ spots: [[5.2, -5, 1.2]], tall: 7.5, height: land }), you = person(); house.position.set(-1.8, 0, -8); house.rotation.y = 0.25; you.position.set(1.7, land(1.7, 4), 4);
    scene.add(ground({ kind: 'grass', height: land }), grass({ height: land, reach: 20, count: 40000 }), forest({ count: 60, clear: 26, reach: 80, height: land }), house, oak, you);
  }),
  shot(4, 'cloudy · water · boat', (scene, camera) => {
    look(scene, 'cloudy', { focus: [0, 1, 0], reach: 8 }); aim(camera, [3.4, 2.2, 14], [0, 1.6, 0]);
    const sea = water({ waves: 0.7, length: 13 }), boat = new THREE.Group(), wood = surface('wood', { along: 'x', color: '#8a4f33' }); scene.add(sea, boat);
    const hull = sculpt(p => Math.max(form.cut(0.02, form.egg(p, [0, 0.25, 0], [2.3, 0.85, 0.85]), form.egg(p, [0, 0.36, 0], [2.12, 0.78, 0.72])), p[1] - 0.35), { box: [[-2.5, -0.8, -1], [2.5, 0.45, 1]], detail: 90, material: wood });
    const you = person({ hat: 'straw', shirt: '#b8452f' }); you.scale.setScalar(0.9); you.position.set(0.2, -0.35, 0); you.rotation.y = 0.5; boat.add(hull, you);
    return { update: () => { boat.position.y = sea.height(0, 0) + 0.25; boat.rotation.set(0.12 * Math.sin(1), 0.35, 0.3 * (sea.height(1.5, 0) - sea.height(-1.5, 0))); } };
  }),
  shot(5, 'sunset · mountains · palms', (scene, camera) => {
    const land = (x, z) => 0.5 - 0.045 * Math.max(0, -z - 3) + 0.2 * noise(x / 6, z / 6);
    look(scene, 'sunset', { focus: [0, 2, 0], reach: 11 }); aim(camera, [-1, 1.8, 22], [0, 3.6, 0]);
    const sea = water({ waves: 0.12, length: 5 }); scene.add(ground({ kind: 'sand', reach: 60, height: land }), sea, mountains({ near: 160, far: 520, high: 60, snow: 0.2 }), trees({ kind: 'palm', tall: 6.5, spots: [[3, -1.5], [4.4, -3, 0.8], [-4.4, -2.5, 0.9]], height: land }));
    const b = boulder({ size: 1.6, seed: 3 }); b.position.set(-1.8, 0.7, -1); scene.add(b);
  }),
  shot(6, 'night · city', (scene, camera) => {
    look(scene, 'night', { focus: [0, 1, 0], reach: 9 }); aim(camera, [1.6, 1.0, 9], [0, 2.4, 0]);
    const you = person({ shirt: '#c23b2e' }); you.rotation.y = 0.3; you.walk(0.45); scene.add(ground({ kind: 'concrete', size: 3, color: () => '#50535a' }), city({ lit: 0.42, clear: 40, reach: 300 }), you, new THREE.PointLight('#ffc27a', 30).translateX(2).translateY(4).translateZ(2));
  }),
  shot(7, 'studio · sculpt', (scene, camera) => {
    look(scene, 'studio', { focus: [0, 0.8, 0], reach: 3.2, backdrop: '#c98a5a' }); aim(camera, [3.3, 1.5, 4.2], [0, 0.85, -0.2]);
    const F = form, fox = p => { const q = [Math.abs(p[0]), p[1], p[2]]; return F.join(0.09, F.egg(p, [0, 0.62, -0.1], [0.2, 0.23, 0.46]), F.pill(p, [0, 0.7, 0.25], [0, 1.05, 0.5], 0.13, 0.12), F.egg(p, [0, 1.12, 0.55], [0.17, 0.15, 0.18]), F.pill(p, [0, 1.08, 0.66], [0, 1.03, 0.86], 0.075, 0.035), F.join(0.02, F.pill(q, [0.1, 1.22, 0.5], [0.14, 1.42, 0.47], 0.055, 0.012)), F.pill(q, [0.11, 0.55, 0.2], [0.12, 0.05, 0.24], 0.075, 0.045), F.pill(q, [0.12, 0.55, -0.42], [0.13, 0.05, -0.44], 0.1, 0.045), F.pill(p, [0, 0.65, -0.5], [0, 0.42, -0.95], 0.06, 0.13), F.pill(p, [0, 0.42, -0.95], [0, 0.5, -1.25], 0.13, 0.02)); };
    const body = sculpt(fox, { box: [[-0.45, -0.02, -1.4], [0.45, 1.55, 1]], detail: 110, material: surface('fur', { size: 0.16 }), paint: (x, y, z) => z > 0.7 && y < 1.045 || z < -1.05 || (y < 0.75 && z > 0.28 && Math.abs(x) < 0.09) ? '#f2ece0' : y < 0.24 || y > 1.36 ? '#2e2320' : '#cf6a2a' });
    const eye = new THREE.MeshStandardMaterial({ color: '#120c09', roughness: 0.1 }); for (const [x, y, z, r] of [[0.085, 1.14, 0.708, 0.022], [-0.085, 1.14, 0.708, 0.022], [0, 1.045, 0.893, 0.026]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), eye); m.position.set(x, y, z); body.add(m); }
    scene.add(body);
  }),
  shot(8, 'cutaway · underground', (scene, camera) => {
    look(scene, 'underground', { focus: [0, -1.5, 0], reach: 7 }); aim(camera, [3.4, 2.4, 20], [0, -0.4, 0]);
    const hill = (x, z) => 2.4 * Math.exp(-(x * x + (z + 0.6) ** 2) / 3.2) + 0.12 * rough(x, z);
    scene.add(cutaway({ wide: 7, deep: 5.5, thick: 4, top: hill, layers: [{ to: 0.35, color: '#3f2d1f', stones: 0.4 }, { to: 1.5, color: '#8f5f38', stones: 0.7 }, { to: 3, color: '#b98d58', bands: 0.9, stones: 0 }, { color: '#5c5552', bands: 0.6 }], hollows: [{ at: [0, -3.6], size: [1.7, 0.8], fill: 'molten' }, { path: [[0, -3], [0.15, -1], [-0.05, 1], [0, 2.12]], wide: [0.24, 0.2, 0.2, 0.26], fill: 'molten' }, { at: [-2.4, -1.5], size: [0.7, 0.4], fill: 'water', level: 0.6 }, { path: [[2.6, 0.1], [2.3, -0.7], [2.8, -1.4], [2.2, -2]], wide: 0.13 }] }));
    const s = smoke({ kind: 'ash', high: 4, wide: 0.7, glow: 0.7 }); s.position.set(0, 2.1, -0.4); const f = sparks({ speed: 3.4, spread: 0.3, gravity: 5, size: 0.022, seconds: 1.5 }); f.position.set(0, 2.4, -0.2); scene.add(s, f);
  }),
  shot(9, 'cutaway · sea', (scene, camera) => {
    look(scene, 'day', { focus: [0, -1, 0], reach: 7, clouds: 0.6 }); aim(camera, [5, 4.4, 20], [0, -1, -1]);
    const bed = (x, z) => lerp(-3.1, 1.0, smooth(x + 0.6 * noise(z), -0.6, 3)) + 0.25 * rough(x * 0.8, z * 0.8);
    const block = cutaway({ wide: 7, deep: 5, thick: 4.4, top: bed, cover: 'sand', layers: [{ to: 0.3, color: '#d8bc88', stones: 0.2 }, { to: 1.1, color: '#a5815a' }, { color: '#6b625c', bands: 0.8 }], sea: { level: 0 } }); scene.add(block);
    const tree = trees({ kind: 'palm', spots: [[2.6, -2.2]], tall: 2.2, height: bed }); scene.add(tree);
  }),
  shot(10, 'underwater', (scene, camera) => {
    look(scene, 'underwater', { focus: [0, 1.6, 0], reach: 6 }); aim(camera, [0.4, 1.5, 8], [0, 2.1, 0]);
    scene.add(ground({ kind: 'sand', height: (x, z) => 0.5 * rough(x / 5, z / 5) }), stones({ biggest: 1.2, color: '#6f7f78' }));
    const fish = sway(loft([[0, 0, 0.95], [0, 0.02, 0.6], [0, 0.02, 0.1], [0, 0, -0.5], [0, 0, -0.85]], [[0.03, 0.05], [0.13, 0.22], [0.17, 0.32], [0.07, 0.12], [0.02, 0.06]], { material: surface('scales', { color: '#e08a35', size: 0.3 }) }), { push: 'x', along: 'z', amount: 0.14, length: 2.4, speed: 1.1, from: 0.6, to: -0.9 });
    const fin = surface('leaf', { color: '#f0b860' }), tail = sculpt(p => Math.max(form.join(0.05, form.pill(p, [0, 0, -0.8], [0, 0.38, -1.25], 0.05, 0.03), form.pill(p, [0, 0, -0.8], [0, -0.38, -1.25], 0.05, 0.03), form.pill(p, [0, 0, -0.8], [0, 0, -1.05], 0.12, 0.05), form.pill(p, [0, 0.28, 0.2], [0, 0.42, -0.3], 0.05, 0.02)), Math.abs(p[0]) - 0.025), { box: [[-0.1, -0.5, -1.4], [0.1, 0.5, 0.4]], detail: 70, material: fin }); sway(tail, { push: 'x', along: 'z', amount: 0.14, length: 2.4, speed: 1.1, from: 0.6, to: -0.9 });
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 24, 16), new THREE.MeshStandardMaterial({ color: '#0a0a0c', roughness: 0.1 })); e.position.set(0.12 * s, 0.07, 0.68); fish.add(e); }
    fish.add(tail); fish.position.set(0, 2.3, 0); fish.rotation.set(0, 1.1, 0.1); scene.add(fish);
    for (let i = 0; i < 9; i++) { const x = -2.6 + 0.62 * i + (i > 4 ? 0.5 : 0), w = sway(loft([[0, 0, 0], [0.1, 0.8, 0], [-0.1, 1.6 + 0.2 * (i % 3), 0]], [[0.1, 0.03], [0.09, 0.02], [0.01, 0.01]], { material: surface('leaf', { color: i % 2 ? '#4f8a4a' : '#8a6a35' }) }), { amount: 0.3, to: 1.8, length: 3, speed: 0.3 }); w.position.set(x, 0, -1.4 - (i % 3) * 0.7); scene.add(w); }
    const b = drift({ kind: 'bubbles', box: [0.9, 5, 0.9], count: 34 }); b.position.set(1.7, 2.2, 0.5); scene.add(b);
  }),
  shot(11, 'space · astronaut', (scene, camera) => {
    look(scene, 'space', { focus: [0, 1, 0], reach: 4 }); aim(camera, [0.6, 1.2, 6.6], [0, 1.7, 0]);
    const p = planet({ radius: 60, air: '#7ab8ff', light: [7, 4, 5], paint: (x, y, z) => { const c = 0.5 + rough(x * 2 + 4, y * 5, z * 2, 6), s = Math.max(0, rough(x * 4, y * 7, z * 4 + 9, 6)) * 2.4; return [lerp(0.55, 0.9, c), lerp(0.35, 0.72, c), lerp(0.28, 0.55, c)].map(v => Math.min(1, v + 0.5 * s)); } }); p.position.set(30, 44, -190);
    const you = astronaut(); you.pose({ arms: 0.5, lifted: true, bend: 0.3 }); you.position.y = 0.3; scene.add(p, you, ground({ kind: 'rock', color: () => '#8a8580', radius: 60, height: (x, z) => 0.6 * rough(x / 4, z / 4) }));
  }),
  shot(12, 'inside · blood', (scene, camera) => {
    look(scene, 'inside', { focus: [0, 0, -3], reach: 6 }); aim(camera, [0.3, 0.2, 5], [0, 0, -5]);
    scene.add(loft([[0, 0, 8], [0, 0, 2], [0.5, 0.2, -5], [-1.5, 1, -12], [-6, 3, -18]], [2.5, 2.4, 2.5, 2.4, 2.4], { open: true, around: 60, along: 30, material: surface('flesh', { size: 2.2 }) }));
    const cell = sculpt(p => form.join(0.12, Math.hypot(Math.hypot(p[0], p[1]) - 0.33, p[2]) - 0.17, form.egg(p, [0, 0, 0], [0.33, 0.33, 0.09])), { box: [[-0.6, -0.6, -0.3], [0.6, 0.6, 0.3]], detail: 60, material: surface('flesh', { color: '#c4262a', size: 0.7, bump: 0.3 }) });
    for (let i = 0; i < 26; i++) { const c = cell.clone(), a = i * 2.4, r = 0.5 + 1.3 * ((i * 0.618) % 1); c.position.set(Math.cos(a) * r, Math.sin(a) * r, 2.2 - i * 0.5); c.rotation.set(i, i * 2, i * 3); scene.add(c); }
    return { shot: { focus: [0, 0, 1.2], blur: 0.35 } };
  }, 50),
  shot(13, 'steam smoke ash dust · cloud', (scene, camera) => {
    look(scene, 'cloudy', { focus: [0, 2, 0], reach: 8, clouds: 0.3, sky: ['#3f5f86', '#6f8fb0', '#a9bccb', '#5c6468'], sun: '#fff0dc', strength: 2.6, soft: 1 }); aim(camera, [0, 3.2, 22], [0, 4.2, 0]);
    ['steam', 'smoke', 'ash', 'dust'].forEach((kind, i) => { const s = smoke({ kind, high: 4.4, wide: 0.62, lean: [0.1, 0] }); s.position.set(-2.8 + 1.85 * i, 0, 0); scene.add(s); }); const c = cloud({ size: 5.4 }); c.position.set(0, 7.3, -1); scene.add(c, ground({ kind: 'soil', size: 1.4 }));
  }),
  shot(14, 'fire · sparks', (scene, camera) => {
    look(scene, 'night', { focus: [0, 0.7, 0], reach: 4 }); aim(camera, [0.4, 1.1, 8.4], [0.3, 1.25, 0]);
    const f = fire({ high: 1.5, wide: 0.9 }); f.position.y = 0.12; scene.add(f, ground({ kind: 'soil' }), forest({ kind: 'pine', count: 60, clear: 9, reach: 40, tall: 7 }));
    for (let i = 0; i < 5; i++) { const a = i / 5 * 3.14, m = loft([[-0.62 * Math.cos(a), 0.07, -0.62 * Math.sin(a)], [0.62 * Math.cos(a), 0.12 + 0.03 * i, 0.62 * Math.sin(a)]], 0.075, { material: surface('bark') }); scene.add(m); }
    scene.add(stones({ count: 60, reach: 5, clear: 1, biggest: 0.24 })); const s = sparks({ count: 260, speed: 4.6, spread: 0.12, seconds: 1.3 }); s.position.set(1.05, 0.05, 0.3); scene.add(s);
  }),
  shot(15, 'blast (hot, dust)', (scene, camera) => {
    look(scene, 'sunset', { focus: [0, 1, 0], reach: 9 }); aim(camera, [0, 1.8, 26], [0, 3.6, 0]);
    const a = blast({ kind: 'ash', size: 3 }), b = blast({ kind: 'dust', hot: false, flat: 0.8, size: 2.6 }), s = sparks({ once: true, speed: 8, spread: 0.7, seconds: 2, size: 0.03 }); a.position.set(0, 3.2, 0); s.position.copy(a.position); b.position.y = 0.1; scene.add(a, b, s, ground({ kind: 'sand' }), mountains({ snow: 0 }));
    return { update: t => { a.at(0.42 + t); b.at(0.5 + t); s.at(0.4 + t); } };
  }),
  shot(16, 'sliced', (scene, camera) => {
    look(scene, 'studio', { focus: [0, 1.7, 0], reach: 4, backdrop: '#3a4a6a' }); aim(camera, [1.6, 3.0, 11], [0, 1.6, 0]);
    const ball = sliced({ radius: 1.6, open: 0.3, layers: [{ to: 0.92, color: '#6f5a48' }, { to: 0.55, color: '#b8482a' }, { to: 0.3, material: surface('molten', { size: 0.5, heat: 0.75 }) }, { material: surface('molten', { size: 0.6, heat: 1, shine: 1.4 }) }], skin: surface('grass', { size: 1, color: '#4f8f56' }) }); ball.position.y = 1.65; ball.rotation.y = 0.15; scene.add(ball);
  }),
  shot(17, 'temple · castle', (scene, camera) => {
    look(scene, 'day', { focus: [0, 4, -6], reach: 20, from: [-5, 5, 6] }); aim(camera, [9, 2.4, 42], [0, 8, -4]);
    const t = building({ style: 'temple', wide: 11, high: 6.4, deep: 9 }), c = building({ style: 'castle', wide: 6, deep: 6, high: 13 }), w = building({ style: 'castle', wide: 16, deep: 2, high: 7 }); t.position.set(1, 0, 1); c.position.set(-5, 0, -13); w.position.set(5, 0, -13); scene.add(t, c, w, ground({ kind: 'soil', color: () => '#b59a72' }), stones({ biggest: 0.9, color: '#b8a88c' }));
    const you = person({ robe: '#d9ccb0', hair: '#1d1512' }); you.position.set(4, 0, 24); scene.add(you);
  }),
  shot(18, 'person · astronaut', (scene, camera) => {
    look(scene, 'studio', { focus: [0, 0.9, 0], reach: 3.5, backdrop: '#5f8f8a' }); aim(camera, [0.3, 1.25, 10.6], [0, 1.0, 0]);
    const a = person({ hat: 'hard' }), b = person({ skirt: '#e9e2d0', shirt: null, hat: 'cloth', skin: '#8a5a3c', hair: '#15100d' }), c = astronaut(); a.position.x = -1.05; b.position.x = 0.02; c.position.x = 1.1; a.pose({ point: 1 }); a.rotation.y = 0.5; b.walk(0.4); b.rotation.y = 0.35; c.pose({ arms: 0.7 }); scene.add(a, b, c);
  }),
  shot(19, 'snow · pines · mountains', (scene, camera) => {
    const land = (x, z) => 0.6 * rough(x / 14, z / 14) * smooth(Math.hypot(x, z), 2, 14);
    look(scene, 'cloudy', { focus: [0, 2, 0], reach: 13, haze: 30 }); aim(camera, [0, 1.8, 15], [0, 4.2, 0]);
    scene.add(ground({ kind: 'snow', height: land }), forest({ kind: 'pine', count: 80, clear: 9, reach: 55, tall: 8, height: land, behind: true }), mountains({ snow: 0.9, high: 90 }), drift({ kind: 'snow', box: [16, 14, 16], count: 700 }));
    const you = person({ shirt: '#d8452f', hat: 'cap' }); you.walk(0.3); you.rotation.y = 0.4; you.position.set(0, land(0, 5), 5); scene.add(you);
  }),
];
