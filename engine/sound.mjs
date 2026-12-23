// Every sound in this kit is worked out here with arithmetic, so there is no recording to credit or license.
// A short names its sounds in timeline.js:  sounds: [[time, 'thud', { gain: 1 }], ...]
import fs from 'node:fs';

const RATE = 48000, TAU = Math.PI * 2;
let seed = 7;
const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
const hz = note => 440 * 2 ** ((note - 69) / 12);            // 60 is middle C
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** Each effect: `long` is its length in seconds, `make(t, m)` gives one sample, `m` is its own memory. */
const EFFECTS = {
  // a soft landing: a low drop in pitch and a little grit
  thud: () => ({ long: 0.5, make: (t, m) => {
    m.p = (m.p || 0) + TAU * (45 + 80 * Math.exp(-t * 28)) / RATE;
    m.n = (m.n || 0) * 0.86 + noise() * 0.14;
    return Math.sin(m.p) * Math.exp(-t * 11) * 0.9 + m.n * Math.exp(-t * 30) * 0.9;
  } }),
  // a push off the ground
  jump: () => ({ long: 0.45, make: (t, m) => {
    m.p = (m.p || 0) + TAU * (170 + 520 * t) / RATE;
    m.n = (m.n || 0) * 0.7 + noise() * 0.3;
    return (Math.sin(m.p) * 0.35 + m.n * 0.5 * Math.exp(-t * 14)) * Math.sin(Math.PI * clamp(t / 0.45)) ** 0.6;
  } }),
  // air going past, for a cut or something fast
  whoosh: ({ long = 0.7 }) => ({ long, make: (t, m) => {
    const swell = Math.sin(Math.PI * clamp(t / long)) ** 2;
    m.a = (m.a || 0) + (0.02 + 0.2 * swell) * (noise() - (m.a || 0));
    m.b = (m.b || 0) + 0.012 * (m.a - (m.b || 0));
    return (m.a - m.b) * swell * 1.7;
  } }),
  // a small wooden tick, for a number that counts
  tick: ({ note = 84 }) => ({ long: 0.09, make: t =>
    (Math.sin(TAU * hz(note) * t) + 0.4 * Math.sin(TAU * hz(note) * 2.7 * t)) * Math.exp(-t * 70) * 0.5 * clamp(t / 0.002) }),
  // a bell, for something found or shown
  chime: ({ note = 79, long = 1.8 }) => ({ long, make: t =>
    [1, 2.76, 5.4].reduce((s, k, i) => s + Math.sin(TAU * hz(note) * k * t) * Math.exp(-t * (2.4 + i * 3)) / (1 + i * 1.6), 0) * 0.35 * clamp(t / 0.003) }),
  // a slow climb
  rise: ({ long = 4, note = 45 }) => ({ long, make: (t, m) => {
    const k = t / long; let s = 0;
    [0, 0.08, 12, 12.1, 19].forEach((d, i) => { m[i] = (m[i] || 0) + TAU * hz(note + d + 12 * k) / RATE; s += Math.sin(m[i]) / (1 + i * 0.5); });
    return s * 0.22 * k ** 1.3 * clamp((long - t) / 0.25);
  } }),
  // a deep hit under a reveal
  boom: () => ({ long: 2.6, make: (t, m) => {
    m.p = (m.p || 0) + TAU * (36 + 60 * Math.exp(-t * 9)) / RATE;
    return Math.tanh(1.6 * Math.sin(m.p)) * Math.exp(-t * 1.7) * 0.85;
  } }),
  // one breath inside a helmet
  breath: ({ long = 1.3 }) => ({ long, make: (t, m) => {
    m.a = (m.a || 0) * 0.86 + noise() * 0.14; m.c = (m.c || 0) * 0.86 + m.a * 0.14; m.b = (m.b || 0) * 0.95 + m.c * 0.05;      // muffled: no hiss
    return (m.c - m.b) * Math.sin(Math.PI * clamp(t / long)) ** 1.5 * 0.7;
  } }),
  // a small bird
  bird: ({ note = 98 }) => ({ long: 0.48, make: (t, m) => {
    const k = (t % 0.16) / 0.16;
    m.p = (m.p || 0) + TAU * hz(note + 5 * Math.sin(k * 5)) / RATE;
    return Math.sin(m.p) * Math.sin(Math.PI * k) * 0.2;
  } }),
  // wind, the floor under an outdoor place
  wind: ({ long = 3 }) => ({ long, make: (t, m) => {
    m.a = (m.a || 0) + (0.02 + 0.012 * Math.sin(t * 1.7)) * (noise() - (m.a || 0));
    return m.a * 1.6 * clamp(t / 0.3) * clamp((long - t) / 0.3);
  } }),
};

/** Warm chords with a light pattern of notes on top. `music.quiet` lists the stretches [from, to] where it stops. */
function music(timeline, left, right) {
  const { chords = [[45, 57, 60, 64]], bpm = 92, gain = 1, quiet = [] } = timeline.music || {};
  const beat = 60 / bpm, bar = beat * 4, total = timeline.duration;
  const add = (from, long, sample) => {                       // sample(t) gives [left, right]
    for (let i = 0; i < long * RATE; i++) {
      const at = Math.floor(from * RATE) + i;
      if (at >= left.length) return;
      const [l, r] = sample(i / RATE); left[at] += l; right[at] += r;
    }
  };
  const tone = x => Math.sin(x) + 0.35 * Math.sin(2 * x) + 0.12 * Math.sin(3 * x);
  for (let b = 0; b * bar < total; b++) {
    const chord = chords[b % chords.length], long = bar + 0.7;
    chord.forEach((note, k) => add(b * bar, long, t => {      // the pad
      const swell = clamp(t / 0.6) * clamp((long - t) / 0.7) * (k ? 0.055 : 0.13);
      return [tone(TAU * hz(note) * t) * swell, tone(TAU * hz(note) * 1.0025 * t) * swell];
    }));
    for (let s = 0; s < 8; s++) {                             // the pattern on top, with echoes that change sides
      const f = hz(chord[1 + [0, 2, 1, 2, 0, 1, 2, 1][s] % (chord.length - 1)] + 12);
      for (let echo = 0; echo < 3; echo++) {
        const side = (s + echo) % 2 ? 0.65 : 0.35, loud = 0.16 * 0.42 ** echo;
        add(b * bar + s * beat / 2 + echo * beat * 0.75, 0.9, t => {
          const v = (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * f * 2 * t)) * Math.exp(-t * 6) * clamp(t / 0.004) * loud;
          return [v * (1 - side), v * side];
        });
      }
    }
  }
  for (let i = 0; i < left.length; i++) {
    const t = i / RATE; let level = gain * clamp(t / 0.05) * clamp((total - t) / 0.9);
    for (const [a, b] of quiet) level *= t < a ? clamp((a - t) / 0.06) : t > b ? clamp((t - b) / 0.05) : 0;
    left[i] *= level; right[i] *= level;
  }
}

function save(file, left, right) {                            // a WAV file, 32-bit
  const data = Buffer.alloc(left.length * 8), head = Buffer.alloc(44);
  for (let i = 0; i < left.length; i++) { data.writeFloatLE(left[i], i * 8); data.writeFloatLE(right[i], i * 8 + 4); }
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16);
  head.writeUInt16LE(3, 20); head.writeUInt16LE(2, 22); head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 8, 28);
  head.writeUInt16LE(8, 32); head.writeUInt16LE(32, 34); head.write('data', 36); head.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([head, data]));
}

export function makeSound(timeline, musicFile, effectsFile) {
  const size = Math.ceil(timeline.duration * RATE), empty = () => [new Float32Array(size), new Float32Array(size)];
  seed = 7;                                                  // the same sound every time
  const bed = empty(), effects = empty();
  if (timeline.music !== false) music(timeline, ...bed);
  for (const [time, name, options = {}] of timeline.sounds || []) {
    if (!EFFECTS[name]) throw new Error(`There is no sound called "${name}". There are: ${Object.keys(EFFECTS).join(', ')}`);
    const { long, make } = EFFECTS[name](options), memory = {}, { gain = 1, pan = 0 } = options, start = Math.max(0, Math.round(time * RATE));
    for (let i = 0; i < long * RATE && start + i < size; i++) {
      const v = make(i / RATE, memory) * gain * clamp((long - i / RATE) / 0.02);
      effects[0][start + i] += v * Math.min(1, 1 - pan); effects[1][start + i] += v * Math.min(1, 1 + pan);
    }
  }
  save(musicFile, ...bed); save(effectsFile, ...effects);
}
