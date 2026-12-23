// WHAT IS SEEN. One shot per place. Each shot has its own scene and camera, and an `update(t)` that puts everything
// where it belongs t seconds after the shot began. `words` writes on the picture.
import * as THREE from 'three';
import { astronaut, clamp, cloud, craters, fill, grass, ground, lerp, many, noise, planet, puff, rough, ruler, sky, smooth, stars, stones, sun } from '/engine/things.js';
import { PUSH, airTime, at, highest, pull } from './timeline.js';

export default () => [earth(), moon(), phobos()];

const mix = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), clamp(k));

/** Puts the astronaut where it is `s` seconds after leaving the ground, with a body that crouches, reaches, tucks and lands. Gives the height. */
function jumping(figure, s, gravity) {
  const long = airTime(gravity), inAir = s > 0 && s < long, share = s / long, h = inAir ? PUSH * s - gravity * s * s / 2 : 0;
  const crouch = smooth(s, -0.35, -0.12) * (1 - smooth(s, -0.12, 0.05)), landing = smooth(s, long - 0.02, long + 0.09) * (1 - smooth(s, long + 0.12, long + 0.5));
  const tuck = inAir ? smooth(share, 0.12, 0.45) * (1 - smooth(share, 0.6, 0.95)) : 0;
  figure.position.y = h;
  figure.pose({
    bend: inAir ? 0.55 * tuck : Math.max(crouch, landing * 0.9), lifted: inAir,
    arms: 0.8 * smooth(s, -0.15, 0.2) * (1 - smooth(s, long * 0.55, long * 0.98)), spread: 0.12 + 0.25 * tuck, look: 0.18 * tuck,
  });
  return h;
}

// ---------------------------------------------------------------- Earth: a meadow in the morning
function earth() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.1, 6000);
  scene.background = sky(['#2f7fe0', '#6db4f5', '#cfe9fb', '#f6efd8', '#f6efd8']); scene.fog = new THREE.Fog('#cfe3ee', 30, 330);
  const land = (x, z) => { const d = Math.hypot(x, z); return smooth(d, 12, 90) * (9 + 13 * rough(x / 60, z / 60)) + 0.12 * noise(x / 3, z / 3) * smooth(d, 1.5, 6); };
  scene.add(ground({ radius: 9000, height: land, bump: 0.5, color: (x, z) => mix('#4c8a34', '#9cc552', 0.5 + 0.6 * rough(x / 14, z / 14)) }), grass({ height: land }));
  scene.add(many(260, new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshStandardMaterial({ roughness: 0.7 }), (i, r, d, c) => {           // flowers
    const a = r() * 6.3, out = 1 + 11 * Math.sqrt(r()), x = Math.cos(a) * out, z = 2 - Math.abs(Math.sin(a) * out);      // none right in front of the camera
    d.position.set(x, land(x, z) + 0.13 + 0.07 * r(), z); d.scale.y = 0.6; c.set(['#ffffff', '#ffd23f', '#ff7aa8'][Math.floor(r() * 3)]);
  }, 4));
  const spots = Array.from({ length: 60 }, (_, i) => { const a = Math.PI * (1.02 + 0.96 * (i * 0.618 % 1)), out = 20 + 75 * (i * 0.377 % 1); return [Math.cos(a) * out, Math.sin(a) * out]; });
  scene.add(many(60, new THREE.CylinderGeometry(0.16, 0.26, 2, 10), new THREE.MeshStandardMaterial({ color: '#7a5337', roughness: 1 }), (i, r, d) => { const [x, z] = spots[i]; d.position.set(x, land(x, z) + 0.8, z); }));
  scene.add(many(300, new THREE.IcosahedronGeometry(1, 3), new THREE.MeshStandardMaterial({ roughness: 1 }), (i, r, d, c) => {                 // leaves, five balls a tree
    const [x, z] = spots[Math.floor(i / 5)], k = i % 5;
    d.position.set(x + (r() - 0.5) * 1.9, land(x, z) + 2.2 + k * 0.5, z + (r() - 0.5) * 1.9); d.scale.setScalar(1.55 - k * 0.2 + 0.3 * r()); c.copy(mix('#3d8a3a', '#7fbf4a', r()));
  }, 6));
  const clouds = [[-15, 24, -100, 17, 2], [15, 33, -130, 22, 5], [-7, 49, -170, 26, 8]].map(([x, y, z, size, seed]) => { const c = cloud({ size, seed }); c.position.set(x, y, z); scene.add(c); return c; });
  scene.add(sun({ from: [5, 7, 6], strength: 3.0 }), fill('#bfe0ff', '#6b8a3a', 1.1));

  const you = astronaut(), measure = ruler({ tall: 2, every: 0.5 }); you.position.x = -0.28; measure.position.set(0.3, 0.04, 0.1); scene.add(you, measure);
  let best = 0;
  return {
    from: 0, to: at.moon, scene, camera, glow: 0.15,
    update(t) {
      const s = t < at.jumpAgain - 0.4 ? t - at.jump : t - at.jumpAgain, h = jumping(you, s, pull.earth);
      best = t < at.jump ? 0 : t < at.jump + airTime(pull.earth) / 2 ? h : highest(pull.earth);                       // the mark stays at the highest point
      measure.at(best); clouds.forEach((c, i) => { c.rotation.y = 0.02 * t * (i + 1); });
      const k = smooth(t, 0, 3.2);
      camera.position.set(lerp(2.6, 1.0, k), lerp(0.7, 1.1, k), lerp(10.6, 9.2, k)); camera.lookAt(0.08, 1.12, 0);
    },
    words({ label }) { label(`*${best.toFixed(1)} m*`, [0.62, best + 0.04, 0.1], { size: 84 }); },
  };
}

// ---------------------------------------------------------------- the Moon
function moon() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 0.1, 6000);
  scene.background = new THREE.Color('#02030a'); scene.add(stars());
  const bowls = craters({ count: 420, reach: 230, biggest: 26, smallest: 0.35, clear: 2.2 });
  const land = (x, z) => { const d = Math.hypot(x, z); return bowls(x, z) + smooth(d, 60, 240) * (10 + 26 * rough(x / 80 + 4, z / 80)) + 0.05 * rough(x, z) * smooth(d, 0.8, 3); };
  scene.add(ground({ radius: 3000, reach: 420, height: land, bump: 1.6, color: (x, z, h) => mix('#5b5a58', '#9b9893', 0.5 + 0.7 * rough(x / 9, z / 9) + h * 0.05) }), stones({ height: land }));
  const from = [7, 5.5, 5];
  const home = planet({ radius: 21, air: '#5aa8ff', airStrength: 1.1, light: from, paint: (x, y, z) => {          // the Earth in the sky: cloud and sea out of noise, not a map
    const white = clamp(2.6 * rough(x * 2.2 + 0.7 * rough(x * 3, y * 6, z * 3), y * 4.4, z * 2.2 + 9, 6) + 0.12) + smooth(Math.abs(y), 0.86, 0.95);
    return (rough(x * 1.7 + 3, y * 1.7, z * 1.7) > 0.09 ? [0.25, 0.34, 0.17] : [0.03, 0.13, 0.36]).map(c => lerp(c, 0.96, clamp(white)));
  } });
  home.position.set(8, 77, -350); home.rotation.set(0.4, 0.6, 0.3);
  scene.add(home, sun({ from, color: '#fffaf0', strength: 3.6, focus: [0, 2, 0], reach: 9 }), fill('#8fa9d8', '#6d6862', 0.42));

  const you = astronaut(), measure = ruler({ tall: Math.ceil(highest(pull.moon)) + 1 }), leaving = puff({ gravity: pull.moon }), arriving = puff({ gravity: pull.moon, speed: 1.3, seed: 31 });
  you.position.x = leaving.position.x = arriving.position.x = -0.35; measure.position.set(0.42, 0, 0.1); scene.add(you, measure, leaving, arriving);
  const jump = at.moonJump - at.moon, long = airTime(pull.moon);
  let best = 0, air = 0;
  return {
    from: at.moon, to: at.phobos, scene, camera, glow: 0.3,
    update(t) {
      const s = t - jump, h = jumping(you, s, pull.moon);
      best = s < 0 ? 0 : s < long / 2 ? h : highest(pull.moon); air = clamp(s, 0, long);
      measure.at(best); leaving.at(s); arriving.at(s - long);
      const k = smooth(t, 0.2, 2.6), closer = smooth(t, 3.6, 5.6), up = smooth(s / long, 0, 0.5) * (1 - 0.8 * smooth(s / long, 0.5, 1));
      camera.position.set(lerp(-1.6, 1.3, smooth(t, 0, 5.6)), lerp(0.7, 1.0, k) + 0.5 * up, lerp(8.2, 13.2, k) - 1.6 * closer); camera.lookAt(0.12, lerp(0.95, 1.75, k) + 0.25 * up - 0.2 * closer, 0);
    },
    words({ label }, t) {
      if (t > jump) label(`*${best.toFixed(1)} m*\n${air.toFixed(1)} s`, [0.8, best + 0.02, 0.1], { size: 76 });
    },
  };
}

// ---------------------------------------------------------------- Phobos: 22 km across, with Mars filling the sky
/** The jump on Phobos, second by second. The pull gets weaker as you climb, so there is no short formula. */
const climb = (() => {
  const radius = 11100, step = 0.25, list = [0];
  for (let h = 0, v = PUSH; v > 0;) { v -= pull.phobos * (radius / (radius + h)) ** 2 * step; h += v * step; list.push(h); }
  return { seconds: (list.length - 1) * step, height: s => { const i = clamp(s / step, 0, list.length - 1.001), a = Math.floor(i); return lerp(list[a], list[a + 1], i - a); } };
})();

function phobos() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 0.1, 9000), R = 400;     // the little moon at 1:28: the view from the top is the real one
  scene.background = new THREE.Color('#02020a'); scene.add(stars({ seed: 8, far: 6000 }));
  const bowls = craters({ count: 620, reach: 520, biggest: 62, smallest: 0.5, clear: 2.4, seed: 21 });
  const land = (x, z) => { const d = Math.hypot(x, z); return bowls(x, z) + smooth(d, 14, 120) * 16 * rough(x / 90, z / 90) + 0.06 * rough(x, z) * smooth(d, 0.8, 3); };
  scene.add(ground({ radius: R, reach: R * 1.45, rings: 420, around: 460, height: land, bump: 1.6, color: (x, z, h) => mix('#6b5a50', '#b39a86', 0.45 + 0.8 * rough(x / 12, z / 12) + h * 0.025) }));
  scene.add(stones({ count: 700, biggest: 0.4, color: '#94806f', seed: 14, height: (x, z) => land(x, z) - (x * x + z * z) / (2 * R) }));
  const from = [6, 5, 3.2];
  const mars = planet({ radius: 1300, detail: 2048, air: '#ff9d5c', airStrength: 0.75, relief: 2.5, light: from, paint: (x, y, z) => {
    const swirl = rough(x * 2.4, y * 2.4, z * 2.4, 6), dark = smooth(rough(x * 1.5 + 5, y * 2.6 + 2, z * 1.5, 6) + 0.2 * swirl, 0.02, 0.24), fine = rough(x * 14, y * 14, z * 14, 4), ice = smooth(Math.abs(y) + 0.05 * swirl, 0.9, 0.93);
    return [[0.83, 0.42], [0.42, 0.22], [0.22, 0.15]].map(([plain, rock]) => clamp(lerp(lerp(plain, rock, dark) * (0.96 + 0.32 * swirl + 0.3 * fine), 0.95, ice)));
  } });
  mars.position.set(-330, 560, -3560); mars.rotation.set(0.35, 2.2, 0.35);
  const light = sun({ from, color: '#fff4e6', strength: 3.7, reach: 6 }); scene.add(mars, light, fill('#ffb58a', '#5a3a2a', 0.65));

  const you = astronaut(), leaving = puff({ gravity: pull.phobos, speed: 0.5, color: '#a8907e', count: 130, size: 0.026 }); scene.add(you, leaving);
  const jump = at.phobosJump - at.phobos, up = at.top - at.phobosJump;
  let seconds = 0, height = 0;
  return {
    from: at.phobos, to: Infinity, scene, camera, glow: 0.35,
    update(t) {
      const s = t - jump, k = clamp(s / up);
      // Time speeds up: the first second is real, later ones are minutes long. The clock on screen says so.
      seconds = s <= 0 ? 0 : Math.max(Math.min(s, 1.2), climb.seconds * (Math.exp(6.1 * (1 - (1 - k) ** 1.5)) - 1) / (Math.exp(6.1) - 1)) + 8 * Math.max(0, s - up);
      height = climb.height(climb.seconds - Math.abs(climb.seconds - seconds));                 // up, and then the same way down
      const free = smooth(s, 0.3, 1.8), sway = Math.max(0, s - 1);
      jumping(you, Math.min(s, 1), pull.phobos); you.position.y = 7 * Math.log(1 + height / 7) + 0.04 * Math.sin(sway * 1.3) * free; leaving.at(s * 1.5);
      if (free > 0) you.pose({ bend: 0.3 * free, lifted: true, arms: lerp(0.8, 0.42 + 0.08 * Math.sin(sway * 1.1), free), spread: lerp(0.15, 0.55, free), kick: 0.22 * free * Math.sin(sway * 1.5), look: -0.28 * smooth(s, 1.8, 3.2), turn: 0.25 * free * Math.sin(sway * 0.7) });
      you.rotation.set(0, 0.3 * smooth(s, 1, 6), -0.16 * smooth(s, 1.5, 7)); light.follow(you.position);
      // The camera starts like the other two, then goes up with you, backs off and looks down on where you were.
      const a = smooth(t, 0, 1.6), b = smooth(s, 0.4, 7.6), far = lerp(lerp(8.2, 7.2, a), 10.5, b), over = lerp(-0.04, 0.2, b), round = lerp(lerp(-0.35, 0, a), 0.22, b) - 0.03 * Math.max(0, s - 6);      // never quite still, not even at the end
      camera.fov = lerp(34, 50, b);
      camera.position.set(Math.sin(round) * Math.cos(over) * far, you.position.y + 1.05 + Math.sin(over) * far, Math.cos(round) * Math.cos(over) * far);
      camera.lookAt(0, you.position.y + lerp(0.95, 0.2, b), 0);
    },
    words({ top }, t) {
      top('PHOBOS', { alpha: smooth(t, 0.05, 0.3) * (1 - smooth(t, 1.4, 1.7)) });
      const shown = smooth(t, jump + 0.2, jump + 0.5), meters = height < 10 ? height.toFixed(1) : height < 100 ? Math.round(height) : Math.round(height / 10) * 10;
      top(`*${meters} m* up`, { size: 104, alpha: shown });
      top(`${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`, { y: 0.185, size: 64, alpha: shown });
      top('time sped up, you drawn bigger', { y: 0.228, size: 46, alpha: 0.9 * smooth(t, jump + 1.6, jump + 2) });
    },
  };
}
