# 3D shorts starter kit

Everything our AI critic has complained about, in one file you give to your AI. And a small, working 3D short to try it on.

![Three moments from the example](example.jpg)

You do not need to know how to code. You need a computer, an AI assistant that can work with files (Claude Code, Codex,
Cursor or similar), and an evening.

**Only want the critic's notes?** They are in `3d-shorts-critic/SKILL.md`. Give your assistant that file. For Claude Code,
copy the whole folder `3d-shorts-critic` into `.claude/skills/` in your own project.

## 1. Get ready (once)

On this page, press the green **Code** button, then **Download ZIP**, and unzip it somewhere simple, like your Documents.
Then you need three free things:

| | Windows | Mac |
|---|---|---|
| **Node.js** (runs the kit) | the LTS installer from [nodejs.org](https://nodejs.org) | the same |
| **Chrome** or Edge (draws the pictures) | you probably have it | [google.com/chrome](https://www.google.com/chrome) |
| **ffmpeg** (makes the video file) | open *Terminal* and type `winget install Gyan.FFmpeg` | with [Homebrew](https://brew.sh): `brew install ffmpeg` |

On Linux, all three come from your system's package manager.

Close the terminal and open a new one, otherwise it will not find what you just installed. Now go to the folder. Type `cd`
and a space, drag the folder into the window, and press Enter. Then:

```
node kit.mjs check
```

Three times `ok` and you are ready. If something is missing, it says what to do. If you get stuck, open your assistant in
this folder and say: *"Run node kit.mjs check and help me install what is missing."*

## 2. Your first video

```
node kit.mjs render same-jump
```

After a few minutes (longer on an old laptop) the video is in `output/same-jump/same-jump.mp4`: 22 seconds, 1080 x 1920,
with captions, music and sound. How high could you jump on Earth, on the Moon, and on a very small moon of Mars?

In a hurry? Add `--draft` for a small, quick one.

## 3. Change it with one sentence

Start your assistant **in this folder** (for Claude Code: type `claude`). It reads the instructions and the critic's notes
by itself. If yours does not, say *"Read AGENTS.md first."* Then ask for something:

- *"Make a copy of same-jump called my-jump, and give the astronaut a green suit with yellow stripes."*
- *"In my-jump, replace the Moon with Jupiter's moon Io. Check the gravity."*
- *"Make the last line funnier. Give me five to choose from."*

It changes the files, looks at pictures of the result, and tells you when to watch. To look for yourself at any time:

```
node kit.mjs preview my-jump
```

This plays it in your browser with a slider, without sound.

## 4. Make your own

The kit has parts for most subjects, all made in code: skies and light by name, materials like rock, wood, metal, skin and
lava, blocks of ground cut open, water, smoke, fire, trees, buildings, and a way to sculpt animals and organs.

![The ready-made parts](engine/parts.jpg)

Your assistant knows where to find them. You just say what you want to see.

Good first ideas are about **one thing you can see**, with **one surprise**: something falling, growing, getting closer,
being compared. Faces, crowds and detailed rooms are hard; leave them for later.

> *"I want a 20 second short: what if you dropped a bowling ball into the deepest part of the sea? Read the critic's notes,
> check the facts, and tell me your plan in three sentences before you build anything."*

Then, once there is a draft:

> *"Now be the critic. Do the review from the notes on this draft, give it a number out of ten, and fix the three worst
> things."*

Do that twice. It is the most useful sentence in this kit.

**Your own voice.** Record it on your phone, put the file in your short's folder, and say: *"Use voice.m4a as the voice, and
move the captions and the pictures to match it."* The music makes room for you by itself.

**Posting it.** Watch it once on your phone with the sound on. The apps have their own rules for AI-made videos; follow them.

## If something goes wrong

- **"node" or "ffmpeg" is not recognized**: open a new terminal. If that does not help, install it again.
- **"There is no short called..."**: you are in the right folder, but the name is not in `shorts`.
- **It is very slow**: the browser is drawing without your graphics card. Use `--draft` while you work, and render properly once.
- **The picture could not be drawn**: the message below it is for your assistant. Copy it over and say *"fix this"*.
- **The assistant says it is great and it is not**: ask *"Which pictures did you actually look at?"*

## What this kit is not

It has no voice, no editor, and only two characters: an astronaut and a simple person. The Earth in the sky is made of random
clouds and land, not a map. And notes do not make an idea good. That part is yours.

## License

The kit is under the MIT license (`LICENSE`): use it, change it, share it, also for paid work. The videos you make are yours.
Two parts come from others, with their licenses beside them:

- **three.js** 0.187, in `third-party/three/`: MIT, © 2010-2026 three.js authors.
- **Inter** (the font), in `third-party/inter/`: SIL Open Font License 1.1, © 2016 The Inter Project Authors.

All pictures, music and sounds are made by the code in this folder. Nothing in here goes online or collects anything.
