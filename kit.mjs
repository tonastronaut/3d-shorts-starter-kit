// The one command of this kit.   node kit.mjs            shows what it can do
//
// How a short becomes a video: this file starts a tiny web server on your own computer, opens the short in a
// browser without a window, the browser draws one picture after another and hands them back, and ffmpeg joins
// them with the sound. Nothing leaves your computer.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { makeSound } from './engine/sound.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FPS = 30, W = 1080, H = 1920;
const [command, ...rest] = process.argv.slice(2);
const flags = rest.filter(a => a.startsWith('--')).map(a => a.slice(2));
const words = rest.filter(a => !a.startsWith('--'));

const HELP = `
  node kit.mjs check                     is everything this kit needs on this computer?
  node kit.mjs stills  same-jump         pictures from the whole short on one sheet (seconds)
  node kit.mjs stills  same-jump 2 9.5   only these moments, full size
  node kit.mjs preview same-jump         play it in your browser, with a slider
  node kit.mjs render  same-jump         the finished video, with sound
  node kit.mjs render  same-jump --draft half size, quicker
  node kit.mjs new     my-short          a new short, copied from the example
`;

// ---------------------------------------------------------------- what we need on this computer
function findBrowser() {
  const home = os.homedir(), env = process.env;
  const places = process.platform === 'win32'
    ? [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean).flatMap(p => [
        path.join(p, 'Google/Chrome/Application/chrome.exe'), path.join(p, 'Microsoft/Edge/Application/msedge.exe')])
    : process.platform === 'darwin'
      ? ['/Applications', path.join(home, 'Applications')].flatMap(p => [
          `${p}/Google Chrome.app/Contents/MacOS/Google Chrome`, `${p}/Microsoft Edge.app/Contents/MacOS/Microsoft Edge`,
          `${p}/Chromium.app/Contents/MacOS/Chromium`])
      : ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge']
          .flatMap(n => ['/usr/bin', '/usr/local/bin', '/snap/bin'].map(p => `${p}/${n}`));
  return [env.CHROME_PATH, ...places].find(p => p && fs.existsSync(p));
}
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const hasFfmpeg = () => spawnSync(FFMPEG, ['-version']).status === 0;
const INSTALL = {
  win32: 'winget install Gyan.FFmpeg      (then close this window and open a new one)',
  darwin: 'brew install ffmpeg      (Homebrew itself comes from https://brew.sh)',
}[process.platform] || 'sudo apt install ffmpeg      (or your system\'s own way of installing it)';

function check() {
  const major = Number(process.versions.node.split('.')[0]), browser = findBrowser(), ff = hasFfmpeg();
  console.log(`${major >= 18 ? 'ok     ' : 'MISSING'} Node.js ${process.versions.node}${major >= 18 ? '' : ' is too old: install the LTS version from https://nodejs.org'}`);
  console.log(browser ? `ok      browser: ${browser}` : 'MISSING Chrome or Edge: install Chrome from https://www.google.com/chrome');
  console.log(ff ? 'ok      ffmpeg' : `MISSING ffmpeg: ${INSTALL}`);
  if (major >= 18 && browser && ff) { console.log('\nAll there. Next:  node kit.mjs render same-jump'); return true; }
  console.log('\nInstall what is missing, then run  node kit.mjs check  again.');
  return false;
}
const stop = message => { console.error(`\n${message}\n`); process.exit(1); };

// ---------------------------------------------------------------- the short
async function loadShort(name) {
  if (!name) stop(`Which short? For example:  node kit.mjs ${command} same-jump`);
  name = path.basename(name.replace(/[\\/]+$/, ''));
  const dir = path.join(HERE, 'shorts', name);
  if (!fs.existsSync(path.join(dir, 'timeline.js'))) stop(`There is no short called "${name}" in the shorts folder.`);
  const timeline = (await import(pathToFileURL(path.join(dir, 'timeline.js')).href)).default;
  return { name, dir, out: path.join(HERE, 'output', name), timeline };
}

/** What can be checked about the words without looking at anything. */
function readWords({ timeline }) {
  const notes = [], captions = timeline.captions || [];
  captions.forEach(([from, to, text], i) => {
    const count = text.split(/\s+/).length, need = 0.4 + 0.2 * count;
    if (to - from < need - 0.15) notes.push(`caption "${text}" is up for ${(to - from).toFixed(1)} s; ${count} words want about ${need.toFixed(1)} s`);
    if (captions[i + 1] && captions[i + 1][0] < to) notes.push(`caption "${text}" is still up when the next one starts`);
    if (to > timeline.duration) notes.push(`caption "${text}" runs past the end of the video`);
  });
  const last = captions.at(-1);
  if (last && timeline.duration - last[1] < 0.3 && last[1] - last[0] < 2.2) notes.push('the last words are cut off quickly: hold the final picture 1.5 s or more after they have been read');
  return notes;
}

// ---------------------------------------------------------------- the little server and the browser
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.wav': 'audio/wav', '.mp3': 'audio/mpeg' };

function serve(onPost = () => {}) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'POST') {
      const parts = []; for await (const part of req) parts.push(part);
      try { await onPost(url, Buffer.concat(parts)); res.end('ok'); } catch (error) { res.writeHead(500).end(String(error)); }
      return;
    }
    const file = path.join(HERE, decodeURIComponent(url.pathname));
    if (path.relative(HERE, file).startsWith('..') || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(done => server.listen(0, '127.0.0.1', () => done({ server, base: `http://127.0.0.1:${server.address().port}` })));
}

/** Opens the short without a window and gives every picture it draws to `onFrame(jpeg, time)`. */
async function draw(short, times, scale, onFrame) {
  const browserPath = findBrowser();
  if (!browserPath || !hasFfmpeg()) { check(); process.exit(1); }
  const notes = new Set();
  let finish, fail, count = 0, last = Date.now();
  const finished = new Promise((a, b) => { finish = a; fail = b; });
  const { server, base } = await serve(async (url, body) => {
    last = Date.now();
    if (url.pathname === '/note') { notes.add(body.toString()); return; }
    if (url.pathname === '/error') { fail(new Error(body.toString())); return; }
    if (url.pathname === '/done') { finish(); return; }
    await onFrame(body, Number(url.searchParams.get('t')));
    count++;
    const quarter = Math.max(1, Math.round(times.length / 4));
    if (times.length > 60 && count % quarter === 0) console.log(`  drawing: ${Math.round(100 * count / times.length)}%`);
  });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'shorts-kit-'));
  const query = new URLSearchParams({ short: short.name, scale, ...(times.length > 60 ? { frames: times.length, fps: FPS } : { times: times.join(',') }) });
  const browser = spawn(browserPath, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--mute-audio', '--hide-scrollbars', '--force_high_performance_gpu', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding', `${base}/engine/page.html?${query}`], { stdio: 'ignore' });
  browser.on('error', fail);
  const watch = setInterval(() => { if (Date.now() - last > 90000) fail(new Error('The browser went quiet for 90 seconds. Try again; if it happens again, close other programs that use the graphics card, or use --draft.')); }, 2000);
  try { await finished; } catch (error) { stop(`The picture could not be drawn.\n${error.message}`); }
  finally {
    clearInterval(watch); browser.kill(); server.close(); server.closeAllConnections?.();
    await new Promise(r => setTimeout(r, 400));
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the system clears its temporary folder */ }
  }
  return [...notes];
}

function run(args, input) {
  const done = spawnSync(FFMPEG, ['-hide_banner', '-y', ...args], { input, maxBuffer: 1 << 28 });
  if (done.status !== 0) stop(`ffmpeg stopped:\n${done.stderr.toString().split('\n').slice(-8).join('\n')}`);
  return done.stderr.toString();
}
const tell = notes => { if (notes.length) console.log('\nWorth a look:\n' + notes.map(n => '  - ' + n).join('\n')); };

// ---------------------------------------------------------------- the commands
async function stills() {
  const short = await loadShort(words[0]), { duration } = short.timeline;
  const asked = words.slice(1).map(Number).filter(Number.isFinite);
  const times = asked.length ? asked : Array.from({ length: 20 }, (_, i) => +(i * (duration - 0.05) / 19).toFixed(2));
  fs.mkdirSync(short.out, { recursive: true });
  const pictures = [];
  const notes = await draw(short, times, asked.length ? 1 : 0.5, (jpeg, t) => {
    pictures.push(jpeg);
    if (asked.length) { const file = path.join(short.out, `still-${t.toFixed(2)}.jpg`); fs.writeFileSync(file, jpeg); console.log(file); }
  });
  if (!asked.length) {
    const sheet = path.join(short.out, 'sheet.jpg');
    run(['-f', 'image2pipe', '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=324:-2,tile=7x3:padding=6:color=0x222222', '-frames:v', '1', '-q:v', '3', '-update', '1', sheet], Buffer.concat(pictures));
    console.log(`Look at this: ${sheet}`);
  }
  tell([...readWords(short), ...notes]);
}

async function render() {
  const short = await loadShort(words[0]), { timeline } = short, draft = flags.includes('draft');
  const scale = draft ? 0.5 : 1, count = Math.round(timeline.duration * FPS);
  fs.mkdirSync(short.out, { recursive: true });
  if (!findBrowser() || !hasFfmpeg()) { check(); process.exit(1); }
  const started = Date.now(), file = path.join(short.out, `${short.name}${draft ? '-draft' : ''}.mp4`), silent = path.join(short.out, 'picture-only.mp4');
  console.log(`${short.name}: ${timeline.duration} s, ${count} pictures at ${W * scale} x ${H * scale}`);

  const ff = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-vf', 'scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-crf', draft ? '23' : '18', '-preset', draft ? 'veryfast' : 'medium',
    '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', silent], { stdio: ['pipe', 'ignore', 'pipe'] });
  let trouble = ''; ff.stderr.on('data', d => { trouble += d; }); ff.stdin.on('error', () => {});
  const closed = new Promise(r => ff.on('close', r));
  const notes = await draw(short, Array.from({ length: count }, (_, i) => i / FPS), scale, jpeg => new Promise((next, no) => {
    if (ff.exitCode !== null) no(new Error('ffmpeg stopped: ' + trouble)); else ff.stdin.write(jpeg, () => next());
  }));
  ff.stdin.end();
  if (await closed) stop('ffmpeg could not join the pictures:\n' + trouble);

  console.log('  sound');
  const loudness = mixSound(short, silent, file);
  fs.rmSync(silent, { force: true });
  console.log(`\nDone in ${Math.round((Date.now() - started) / 1000)} s: ${file}\n  ${timeline.duration} s, ${(fs.statSync(file).size / 1e6).toFixed(1)} MB, ${loudness}`);
  tell([...readWords(short), ...notes]);
}

/** Music and effects are made from the timeline; a recorded voice, if there is one, goes on top and the music makes room. */
function mixSound(short, picture, file) {
  const { timeline, dir, out } = short, music = path.join(out, 'music.wav'), effects = path.join(out, 'effects.wav'), mix = path.join(out, 'mix.wav');
  makeSound(timeline, music, effects);
  const voice = timeline.voice && path.join(dir, timeline.voice);
  if (voice && !fs.existsSync(voice)) stop(`The timeline names the voice "${timeline.voice}", but that file is not in ${dir}`);
  const long = timeline.duration, inputs = ['-i', music, '-i', effects, ...(voice ? ['-i', voice] : [])];
  const start = Math.round(1000 * (timeline.voiceStart || 0));
  const graph = voice
    ? `[2:a]aresample=48000,aformat=channel_layouts=stereo,highpass=f=70,loudnorm=I=-16:TP=-2:LRA=7,aresample=48000,adelay=${start}|${start},apad=whole_dur=${long},asplit[v][key];`
      + `[0:a]volume=-5dB[m0];[m0][key]sidechaincompress=threshold=0.02:ratio=6:attack=20:release=350[m];[1:a]volume=-3dB[e];[m][e][v]amix=inputs=3:normalize=0,atrim=0:${long}[a]`
    : `[0:a][1:a]amix=inputs=2:normalize=0,atrim=0:${long}[a]`;
  run([...inputs, '-filter_complex', graph, '-map', '[a]', '-c:a', 'pcm_f32le', mix]);
  const measure = args => { const text = run([...args, '-af', 'ebur128=peak=true', '-f', 'null', '-']).split('Summary:').at(-1);
    return { lufs: Number(/I:\s+(-?[\d.]+) LUFS/.exec(text)?.[1]), peak: Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(text)?.[1]) }; };
  const gain = -14 - measure(['-i', mix]).lufs;       // the phone apps play everything at about -14
  run(['-i', picture, '-i', mix, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af',
    `volume=${Number.isFinite(gain) ? gain.toFixed(2) : 0}dB,aresample=192000,alimiter=limit=0.79:level=false:attack=2:release=60,aresample=48000`,
    '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', file]);
  for (const f of [music, effects, mix]) fs.rmSync(f, { force: true });
  const now = measure(['-i', file]);
  return `loudness ${now.lufs} LUFS (aim: -14), peak ${now.peak} dB (aim: under -1)`;
}

async function preview() {
  const short = await loadShort(words[0]);
  const { base } = await serve((url, body) => { if (url.pathname === '/error') console.error(body.toString()); });
  const address = `${base}/engine/page.html?short=${encodeURIComponent(short.name)}&preview=1`;
  console.log(`Open this in your browser:\n  ${address}\nReload the page after a change. The sound is only in the rendered video. Ctrl+C stops it.`);
  if (flags.includes('no-open')) return;
  const [open, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', address.replace(/&/g, '^&')]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [address]];
  spawn(open, args, { stdio: 'ignore', windowsVerbatimArguments: true }).on('error', () => {});
}

function create() {
  const name = (words[0] || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!name) stop('Give it a name:  node kit.mjs new my-short');
  const dir = path.join(HERE, 'shorts', name);
  if (fs.existsSync(dir)) stop(`There is already a short called "${name}".`);
  fs.cpSync(path.join(HERE, 'shorts', 'same-jump'), dir, { recursive: true });
  console.log(`Made ${dir}\nIt is a copy of the example. Tell your assistant what it should become.`);
}

const COMMANDS = { check, stills, render, preview, new: create };
if (COMMANDS[command]) await COMMANDS[command](); else console.log(HELP);
