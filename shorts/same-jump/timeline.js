// WHAT IS SAID AND WHEN. Times are in seconds from the start of the video.
// The pictures are in scene.js and use the moments below, so moving a moment moves the picture, the words and the sound.

// The physics. A good standing jump on Earth lifts you half a meter. Your legs push off at the same speed everywhere;
// what changes is how hard the ground pulls you back.
// To use another world, change its number here. Then check the words below: how high, and how long, are said out loud.
export const pull = { earth: 9.81, moon: 1.62, phobos: 0.0057 };      // meters per second, each second
export const PUSH = Math.sqrt(2 * pull.earth * 0.5);         // 3.1 meters a second
export const airTime = gravity => 2 * PUSH / gravity;        // seconds until you land: 0.6 on Earth, 3.9 on the Moon
export const highest = gravity => PUSH ** 2 / (2 * gravity); // meters: 0.5 on Earth, 3.0 on the Moon

export const at = {
  jump: 0.2, jumpAgain: 1.75,
  moon: 3.0, moonJump: 3.75, moonLand: 3.75 + airTime(pull.moon),
  phobos: 8.6, phobosJump: 10.15, top: 18.2,
};

export default {
  duration: 22,
  accent: '#ffd23f',
  title: { text: 'HOW HIGH\nCAN YOU *JUMP?*', until: 2.7 },

  // [from, to, words]. *Stars* give words the accent color.
  captions: [
    [0.1, 1.6, 'Your best: *half a meter*.'],
    [1.7, 2.95, 'Now do *exactly that*...'],
    [3.1, 4.3, '...on the *Moon*.'],
    [5.2, 6.6, '*Three* meters up.'],
    [7.0, 8.5, 'Four seconds *in the air*.'],
    [8.65, 10.5, 'A little *moon of Mars*.'],
    [10.6, 11.6, '*Same jump.*'],
    [12.0, 13.2, 'You go up...'],
    [13.6, 14.9, '...and *up*...'],
    [15.7, 17.2, '...almost *a kilometer*.'],
    [17.4, 19.3, "You'll land in about *twenty minutes*."],
    [19.6, 22, 'Bring *a snack*.'],
  ],

  // A sound for everything that happens. The names are in engine/sound.mjs.
  sounds: [
    [0, 'wind', { long: 3.1, gain: 0.8 }], [0.05, 'bird', { pan: -0.5 }], [1.2, 'bird', { note: 101, pan: 0.6, gain: 0.7 }], [2.5, 'bird', { pan: 0.3, gain: 0.6 }],
    [at.jump, 'jump'], [at.jump + airTime(pull.earth), 'thud'], [at.jumpAgain, 'jump'], [at.jumpAgain + airTime(pull.earth), 'thud'],
    [at.moon - 0.35, 'whoosh', { gain: 0.8 }], [at.moonJump, 'jump', { gain: 0.9 }], [4.3, 'breath'],
    [at.moonJump + airTime(pull.moon) / 2, 'chime', { note: 76 }], [6.2, 'breath', { gain: 0.8 }], [at.moonLand, 'thud', { gain: 1.1 }],
    [at.phobos - 0.3, 'whoosh', { long: 0.9 }], [at.phobos, 'boom', { gain: 0.8 }], [9.0, 'breath'],
    [at.phobosJump, 'jump'], [at.phobosJump + 0.5, 'rise', { long: 7.5, note: 43 }], [12.1, 'breath', { gain: 0.6 }],
    ...Array.from({ length: 24 }, (_, i) => [11.6 + 6.6 * (i / 23) ** 0.85, 'tick', { note: 76 + (i % 2) * 5, gain: 0.5, pan: i % 2 ? 0.4 : -0.4 }]),
    [at.top, 'chime', { note: 81, long: 2.2 }], [at.top, 'boom', { gain: 0.7 }],
  ],
  // The music stops while you stand on Phobos and comes back when you leave it.
  music: { bpm: 96, gain: 0.9, chords: [[41, 57, 60, 64], [43, 59, 62, 67], [45, 60, 64, 67], [36, 55, 60, 64]], quiet: [[at.phobos - 0.05, at.phobosJump + 0.35]] },

  // Your own voice: put the recording in this folder, then add   voice: 'voice.m4a', voiceStart: 0.3,
};
