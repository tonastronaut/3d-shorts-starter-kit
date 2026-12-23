// The stage: draws one moment of a short, whichever moment is asked for.
// Everything is worked out from the time alone, so frame 200 looks the same whether you jump to it or play up to it.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SOFT, shared } from './base.js';
import { finish } from './finish.js';

const query = new URLSearchParams(location.search), name = query.get('short');
const scale = Number(query.get('scale') || (query.get('preview') ? 0.5 : 1));
const W = 1080, H = 1920;                                   // all sizes below are written for this frame
const SAFE = { left: 70, right: W - 70, top: 190, bottom: H * 0.81 };   // the apps put their own buttons and text outside this

const { default: timeline } = await import(`/shorts/${name}/timeline.js`);
const { default: buildShots } = await import(`/shorts/${name}/scene.js`);
await document.fonts.load('700 80px Kit');

// ---------------------------------------------------------------- the 3D picture
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setSize(W * scale, H * scale, false);
renderer.shadowMap.enabled = true; renderer.localClippingEnabled = true;
renderer.debug.onShaderError = (gl, program, vertex, fragment) => { throw new Error('A material could not be built by the graphics card:\n' + [vertex, fragment].map(s => gl.getShaderInfoLog(s)).join('\n')); };
renderer.shadowMap.type = THREE.PCFShadowMap;
const reflect = new THREE.PMREMGenerator(renderer), room = reflect.fromScene(new RoomEnvironment(), 0.03).texture;   // something for shiny things to reflect

const [w, h] = [Math.round(W * scale), Math.round(H * scale)];
const solid = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 8, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
const whole = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
const bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.3, 0.5, 1.9);
const last = finish(w, h, solid, whole);
shared.depth.value = solid.depthTexture; shared.screen.value.set(w, h);

const shots = buildShots({ timeline, room });
for (const shot of shots) {
  const { scene } = shot, look = scene.userData.look;
  shot.camera ??= new THREE.PerspectiveCamera(35, W / H, 0.1, 6000);
  shot.camera.aspect = W / H;
  if (look && !look.room && !scene.environment) {        // outdoors, shiny things reflect their own sky
    const alone = new THREE.Scene(); alone.add(look.dome); scene.environment = reflect.fromScene(alone, 0, 0.1, 100).texture; scene.add(look.dome);
  }
  scene.environment ??= room;
  scene.environmentIntensity = shot.reflections ?? look?.reflections ?? (look ? 0.5 : 0.35);
  scene.traverse(o => { for (const m of [o.material].flat()) if (m?.isMeshStandardMaterial && !m.envMap && m.envMapIntensity !== 1) { m.envMap = scene.environment; m.envMapIntensity *= scene.environmentIntensity; } });
}

// ---------------------------------------------------------------- words on the picture
const canvas = document.getElementById('picture');
canvas.width = W * scale; canvas.height = H * scale;
const pen = canvas.getContext('2d', { willReadFrequently: false });
let now = 0, captionWide = 0;          // half the width of the caption that is up, 0 when there is none
const told = new Set();
const note = text => { if (!told.has(text)) { told.add(text); if (!query.get('preview')) fetch('/note', { method: 'POST', body: text }); } };
const ease = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const font = size => `700 ${size}px Kit, "Arial Black", sans-serif`;

/** One line of text with a dark edge, so it reads on any background. *stars* give a word the accent color. */
function line(text, x, y, size, { align = 'center', color = '#fff', accent = timeline.accent || '#ffd23f', alpha = 1, grow = 1 } = {}) {
  const parts = text.split('*').map((words, i) => ({ words, color: i % 2 ? accent : color })).filter(p => p.words);
  pen.save();
  pen.font = font(size); pen.textBaseline = 'middle'; pen.lineJoin = 'round'; pen.globalAlpha = alpha;
  const widths = parts.map(p => pen.measureText(p.words).width), wide = widths.reduce((a, b) => a + b, 0);
  pen.translate(x, y); pen.scale(grow, grow);
  let left = align === 'center' ? -wide / 2 : align === 'right' ? -wide : 0;
  pen.lineWidth = size * 0.2; pen.strokeStyle = 'rgba(8,10,20,0.92)'; pen.shadowColor = 'rgba(0,0,0,0.5)'; pen.shadowBlur = size * 0.25;
  let at = left; parts.forEach((p, i) => { pen.strokeText(p.words, at, 0); at += widths[i]; });
  pen.shadowBlur = 0; at = left; parts.forEach((p, i) => { pen.fillStyle = p.color; pen.fillText(p.words, at, 0); at += widths[i]; });
  pen.restore();
  return wide;
}

/** Breaks a text into lines that fit, keeping *accents* that run over a break. */
function wrap(text, size, width) {
  pen.font = font(size);
  const lines = []; let current = '';
  for (const word of text.split(' ')) {
    const longer = current ? `${current} ${word}` : word;
    if (current && pen.measureText(longer.replaceAll('*', '')).width > width) { lines.push(current); current = word; } else current = longer;
  }
  lines.push(current);
  let open = false;
  return lines.map(l => { const whole = (open ? '*' : '') + l; open = (whole.split('*').length - 1) % 2 === 1; return whole + (open ? '*' : ''); });
}

const captionY = H * (timeline.captionHeight ?? 0.755);
function findCaption(t) {
  const entry = (timeline.captions || []).find(([from, to]) => t >= from && t < to);
  pen.font = font(78);
  captionWide = entry ? Math.max(...wrap(entry[2], 78, SAFE.right - SAFE.left - 40).map(l => pen.measureText(l.replaceAll('*', '')).width)) / 2 : 0;
}
function captions(t) {
  const entry = (timeline.captions || []).find(([from, to]) => t >= from && t < to);
  if (!entry) return;
  const size = 78, lines = wrap(entry[2], size, SAFE.right - SAFE.left - 40), age = t - entry[0];
  if (lines.length > 2) note(`caption "${entry[2]}" needs ${lines.length} lines: split it into two captions`);
  lines.forEach((l, i) => line(l, W / 2, captionY + (i - (lines.length - 1) / 2) * size * 1.18, size, { grow: 0.9 + 0.1 * ease(age / 0.12), alpha: ease(age / 0.08) }));
}
function title(t) {
  const { text, until = 3 } = timeline.title || {};
  if (!text || t > until) return;
  text.split('\n').forEach((l, i) => line(l, W / 2, 260 + i * 104, 92, { alpha: 1 - ease((t - until + 0.4) / 0.4) }));    // whole from the very first frame
}

/** What a scene may write with: labels that stick to a point in 3D and stay sharp and inside the frame. */
function writer(camera) {
  const label = (text, point, { size = 56, dx = 0, dy = 0, align = 'left', color, alpha = 1 } = {}) => {
    const p = new THREE.Vector3(...(point.isVector3 ? point.toArray() : point)).project(camera);
    if (p.z > 1 || alpha <= 0.01) return;
    pen.font = font(size);
    const lines = text.split('\n'), wide = Math.max(...lines.map(l => pen.measureText(l.replaceAll('*', '')).width)), high = lines.length * size * 1.15;
    let x = (p.x + 1) / 2 * W + dx, y = (1 - p.y) / 2 * H + dy;
    const least = SAFE.left + (align === 'center' ? wide / 2 : align === 'right' ? wide : 0), most = SAFE.right - (align === 'center' ? wide / 2 : align === 'left' ? wide : 0);
    if (x < least - 25 || x > most + 25) note(`label "${lines[0].replaceAll('*', '')}" did not fit where it was put (${now.toFixed(1)} s): moved into the frame`);
    x = Math.min(most, Math.max(least, x)); y = Math.min(SAFE.bottom - high / 2, Math.max(SAFE.top + high / 2, y));
    const middle = align === 'left' ? x + wide / 2 : align === 'right' ? x - wide / 2 : x;
    if (captionWide && Math.abs(y - captionY) < high / 2 + 50 && Math.abs(middle - W / 2) < captionWide + wide / 2) note(`label "${lines[0].replaceAll('*', '')}" is where the captions are (${now.toFixed(1)} s)`);
    if (timeline.title?.text && now < (timeline.title.until ?? 3) && y - high / 2 < 260 + timeline.title.text.split('\n').length * 104 - 40) note(`label "${lines[0].replaceAll('*', '')}" is under the title (${now.toFixed(1)} s)`);
    lines.forEach((l, i) => line(l, x, y + (i - (lines.length - 1) / 2) * size * 1.15, size, { align, color, alpha }));
  };
  /** A line that stays put on the screen, for a place name or a counter. `y` is 0 at the top and 1 at the bottom. */
  const top = (text, { y = 0.13, size = 84, color, alpha = 1 } = {}) => line(text, W / 2, y * H, size, { color, alpha });
  return { label, top };
}

// ---------------------------------------------------------------- one moment
const shade = pen.createRadialGradient(W / 2, H * 0.48, H * 0.3, W / 2, H * 0.48, H * 0.66);
shade.addColorStop(0, 'rgba(0,0,10,0)'); shade.addColorStop(1, 'rgba(0,0,10,0.36)');
const LIGHT = shared.light.value.clone(), LIT = shared.lightColor.value.clone(), SHADED = shared.shadeColor.value.clone();

/** First the solid things with their shadows, then smoke and sparks over them, then glow, focus and color. */
function draw(shot, t) {
  const { scene, camera } = shot, look = scene.userData.look, { background, fog } = scene;
  shared.clock.value = t; shared.near.value = camera.near; shared.far.value = camera.far; shared.caustics.value = look?.caustics || 0;
  shared.light.value.copy(look?.way || LIGHT); shared.lightColor.value.copy(look?.sunColor || LIT); shared.shadeColor.value.copy(look?.shadeColor || SHADED);
  shared.fogNear.value = fog?.near ?? 1e8; shared.fogFar.value = fog?.far ?? 2e8; if (fog) shared.fogColor.value.copy(fog.color);
  scene.updateMatrixWorld(); scene.traverse(o => o.userData.tick?.(camera));

  camera.layers.set(0); renderer.autoClear = true; renderer.shadowMap.autoUpdate = true;
  renderer.setRenderTarget(solid); renderer.render(scene, camera);
  last.contact(renderer, camera, shot.contact ?? 1);
  const picture = last.focus(renderer, camera, shot);
  camera.layers.set(SOFT); renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; scene.background = null;
  renderer.setRenderTarget(picture); renderer.render(scene, camera);
  scene.background = background; camera.layers.set(0); renderer.autoClear = true;
  bloom.strength = shot.glow ?? look?.glow ?? 0.3;
  if (bloom.strength > 0) bloom.render(renderer, null, picture);
  last.color(renderer, picture, { look, shot, t });
}

function show(t) {
  now = t;
  const shot = shots.find(s => t >= s.from && t < s.to) || shots.at(-1);
  shot.camera.up.set(0, 1, 0);
  shot.update(t - shot.from, t);
  shot.camera.updateProjectionMatrix(); shot.camera.updateMatrixWorld();
  draw(shot, t);
  if (renderer.getContext().isContextLost()) throw new Error('The graphics card ran out of room (WebGL context lost). Use fewer or simpler things, or --draft.');
  pen.setTransform(scale, 0, 0, scale, 0, 0);
  pen.drawImage(renderer.domElement, 0, 0, W, H);
  pen.fillStyle = shade; pen.fillRect(0, 0, W, H);
  if (!query.get('preview')) emptiness(shot, t);
  findCaption(t);
  shot.words?.(writer(shot.camera), t - shot.from, t);
  title(t); captions(t);
}

/** Says so, once a shot, when most of a picture is one flat color or nearly black. */
const tiny = Object.assign(document.createElement('canvas'), { width: 27, height: 48 }).getContext('2d', { willReadFrequently: true }), checked = new Map();
function emptiness(shot, t) {
  if (Math.floor(t * 2) === checked.get(shot)) return;
  checked.set(shot, Math.floor(t * 2));
  tiny.imageSmoothingQuality = 'high'; tiny.drawImage(canvas, 0, 0, 27, 48);
  const d = tiny.getImageData(0, 0, 27, 48).data, n = shots.indexOf(shot) + 1; let flat = 0, light = 0;
  for (let y = 1; y < 47; y++) for (let x = 1; x < 26; x++) {
    const i = (y * 27 + x) * 4; let most = 0;
    for (const j of [-4, 4, -108, 108]) most = Math.max(most, Math.abs(d[i] - d[i + j]) + Math.abs(d[i + 1] - d[i + j + 1]) + Math.abs(d[i + 2] - d[i + j + 2]));
    if (most < 9) flat++; light += (d[i] + d[i + 1] + d[i + 2]) / 3;
  }
  flat /= 46 * 25; light /= 46 * 25;
  if (flat > 0.62 && !told.has(`empty${n}`)) { told.add(`empty${n}`); note(`shot ${n} (${t.toFixed(1)} s): ${Math.round(flat * 100)}% of the picture is nearly one flat color. Go closer, or put something there`); }
  const look = shot.scene.userData.look, tall = look ? 2 * shot.camera.position.distanceTo(look.at) * Math.tan(shot.camera.fov * Math.PI / 360) : 0;
  if (look && tall > look.reach * 3.2 && !told.has(`reach${n}`)) { told.add(`reach${n}`); note(`shot ${n} (${t.toFixed(1)} s): the picture is about ${Math.round(tall)} m tall, but the look's reach is ${look.reach}: shadows end at a straight edge. Raise reach to about ${Math.round(tall / 2)}`); }
  if (light < 24 && !told.has(`dark${n}`)) { told.add(`dark${n}`); note(`shot ${n} (${t.toFixed(1)} s) is very dark: hard to see on a phone outdoors`); }
}

// ---------------------------------------------------------------- playing it, or handing the pictures back
if (query.get('preview')) {
  const bar = document.getElementById('time'), clock = document.getElementById('clock'), play = document.getElementById('play');
  document.getElementById('bar').style.display = 'flex';
  bar.max = timeline.duration;
  let playing = true, before = performance.now(), t = 0;
  play.onclick = () => { playing = !playing; play.textContent = playing ? 'Pause' : 'Play'; };
  bar.oninput = () => { t = Number(bar.value); playing = false; play.textContent = 'Play'; };
  const tick = ms => {
    if (playing) t = (t + (ms - before) / 1000) % timeline.duration;
    before = ms; bar.value = t; clock.textContent = `${t.toFixed(2)} s`; show(t); requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
} else {
  const frames = Number(query.get('frames')), fps = Number(query.get('fps'));
  const times = frames ? Array.from({ length: frames }, (_, i) => i / fps) : query.get('times').split(',').map(Number);
  // A single picture unlike both its neighbors is a glitch the eye reads as a flash. Compare small copies.
  const small = Object.assign(document.createElement('canvas'), { width: 18, height: 32 }), look = small.getContext('2d', { willReadFrequently: true });
  const seen = [], differ = (a, b) => { let sum = 0; for (let i = 0; i < a.length; i += 4) sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return sum / a.length; };
  for (const t of times) {
    show(t);
    if (frames) {
      look.drawImage(canvas, 0, 0, 18, 32); seen.push(look.getImageData(0, 0, 18, 32).data); if (seen.length > 3) seen.shift();
      if (seen.length === 3 && Math.min(differ(seen[0], seen[1]), differ(seen[1], seen[2])) > 6 + 2 * differ(seen[0], seen[2])) note(`one picture at ${(t - 1 / fps).toFixed(2)} s is unlike the ones before and after it: a flash. Look at it`);
    } else if (times.length > 5 && !query.get('clean')) { pen.font = font(44); pen.textBaseline = 'top'; pen.fillStyle = '#000a'; pen.fillRect(0, 0, 190, 64); pen.fillStyle = '#fff'; pen.fillText(`${t.toFixed(1)} s`, 16, 10); }
    const jpeg = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.95));
    const answer = await fetch(`/frame?t=${t}`, { method: 'POST', body: jpeg });
    if (!answer.ok) throw new Error(await answer.text());
  }
  await fetch('/done', { method: 'POST' });
}
