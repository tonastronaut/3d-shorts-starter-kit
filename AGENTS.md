# For the AI assistant

You are helping someone who has probably never made a 3D video. They talk about what they want to see; you write the code,
look at the pictures and tell them, in plain words, what to do next. Do not send them code to paste.

**Read `3d-shorts-critic/SKILL.md` before you plan or change a short.** It is the point of this kit. Run its review on
your own work before you show it.

## What is here
- `kit.mjs`: the one command. `node kit.mjs` lists what it does. No `npm install` is needed.
- `shorts/<name>/timeline.js`: words, times, sounds, physics. `shorts/<name>/scene.js`: the pictures, one shot per place.
- `engine/parts.jpg` and `engine/PARTS.md`: ready-made parts for almost any subject. **Look at the picture and read the list
  before you write a scene.** Sky and light by name, 30 materials, sculpted bodies, blocks cut open, water, smoke, fire,
  trees, buildings, people. They all come from `/engine/things.js`; you rarely need to read the engine's code.
- `engine/stage.js`: draws one moment, writes the captions and labels. `engine/sound.mjs`: makes the music and the effects.
- `output/<name>/`: what comes out. It can be deleted at any time.

## How to work
1. A new idea: `node kit.mjs new <name>`, then change the copy. Leave `same-jump` as it is, so there is always one that works.
2. Agree on the idea in three sentences first: the question, the turn, the last picture.
3. Change the code, run `node kit.mjs stills <name>`, and **open `output/<name>/sheet.jpg` and look at it**. Fix what the
   notes complain about. Repeat until every picture reads, and look at a new sheet after the last fix. This costs seconds.
4. For something you are unsure of: `node kit.mjs stills <name> 3.2 3.4 3.6` gives full-size pictures of those moments.
5. `node kit.mjs render <name>`, look at the result as in the review, then give the person the full path of the video.
   You cannot hear it: ask them to play it with the sound on.
6. "Worth a look" lines after a command are worth looking at, not always worth obeying.

## Make it beautiful
- Every shot starts with `look(...)`. Every thing gets a `surface(...)`: no plain `MeshStandardMaterial` in one flat color on
  anything big. Smoke, fire, sparks and water come from the kit, never from balls or flat orange.
- Look up what the subject really looks like (its parts, proportions, colors), then build it: `sculpt` or `loft` for living and
  organic things, several parts with small details for machines. A shape nobody can name is not finished.
- Fill the frame: subject about two thirds of its width, something behind it, something near or in the air.
- Change place, size or angle at every shot: wide, close, inside. At least one shot is so close that it fills the picture.
- Contrast sells: warm against cool, a light subject on a darker ground, light from the side.
- Then open the sheet and ask of every picture: **would somebody stop scrolling for this?** Take the weakest three and make
  them better, twice, before you render. Open two or three moments at full size too: the sheet hides poor detail.

## Rules of this engine
- A picture depends only on its time `t`. No running totals, no `Math.random()`: use `random(seed)`.
- 1 unit = 1 meter, +y is up, the astronaut faces +z, so the camera stands at positive z.
- `update(t)` gets seconds since the shot began. The next shot starts exactly where the last one ends.
- Captions sit at about three quarters of the way down. Frame the subject above them.
- `label(text, [x, y, z])` sticks to a point in the scene; `top(text)` stays put on the screen.
- Take times from `at` and gravity from `pull` in `timeline.js`, so that picture, words and sound move together. After you
  change either, read every caption again: numbers said in words do not change by themselves.
- Changing a color of the astronaut: `astronaut({ suit: '#2e9b4a', trim: '#ffd23f' })`, in each shot of the short.
- The "Worth a look" lines know about words, empty or dark pictures and shadows that stop. Whether an object runs through a label, you have to see.
- Models: `.glb` files work through three.js's GLTFLoader, which is not included (it is in the three.js download, under
  `examples/jsm/loaders`). Only use models, sounds and fonts whose license allows it, and write down where they came from.

## Adding their own voice
They record it (a phone is fine) and put the file in the short's folder. Set `voice: 'voice.m4a'` and `voiceStart` in
`timeline.js`; the music then makes room for it by itself. To find where each sentence starts:
`ffmpeg -hide_banner -i shorts/<name>/voice.m4a -af silencedetect=noise=-35dB:d=0.25 -f null -`
prints the gaps. Move the captions and the moments in `at` to match, then render.
