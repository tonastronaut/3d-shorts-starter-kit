# Ready-made parts

Pictures of all of them: `engine/parts.jpg`. Each one in use: `shorts/parts/scene.js`. One unit is one meter. Import everything from `/engine/things.js`.
Things that move (water, smoke, fire, drift, leaves, molten) run by themselves on the time of the video.

## A place in one line
`const light = look(scene, 'sunset', { focus: [0, 1, 0], reach: 6 })` gives sky, sun with shadows, soft light, edge light, haze, glow and color.
- Names: `day` `cloudy` `sunset` `night` `studio` `underground` `underwater` `space` `inside` (a body).
- `reach`: meters round `focus` that get shadows; haze and motes grow with it. Person 6, house 15, mountain 600: at least half as many meters as the picture is tall, or shadows end at a straight edge. `light.follow(point)` for a subject that travels.
- Change anything: `{ from: [-5, 3, 6], strength: 2, soft: 1.4, clouds: 0, haze: 12, sky: [top, middle, horizon, below], air: 'snow', rim: '#ff8a50', glow: 0.3 }`. Studio: `backdrop: '#c98a5a'`.
- In a shot: `focus: [x, y, z]` with `blur: 0.3` keeps that point sharp and softens the rest (good close up; may be changed in `update`). Also `exposure`, `glow`, `reflections`.

## What things are made of
`surface(kind, { color, size, bump, along, ...three.js material options })` works on any shape. `size` is the pattern in meters: about a third of the object is right for most.
rock soil sand snow ice grass leaf wood bark brick roof concrete plaster marble metal gold copper rust paint plastic rubber fabric skin flesh scales fur bone windows molten glass
- `brick` with `size: 6` and a gray is castle stone. `along: 'x'` turns the grain of wood. `paint` is for machines, cars, ships.
- `molten`: lava, melted metal, a star, a potion. `heat` 0 dark crust to 1 all liquid, `flow: [0, -0.4, 0]`, `tint`. Change later: `material.heat = 0.8`.
- `glass({ color, clear: 0.9 })`. Make see-through things few.

## Shapes
- `sculpt(p => form.join(0.1, form.egg(p, [0,1,0], [.4,.3,.8]), form.pill(p, [0,1,.7], [0,1.5,1], .15, .1)), { box: [[-1,0,-1],[1,2,2]], detail: 90, material, paint: (x,y,z) => color })`
  melts pieces into one smooth body: **animals, organs, faces, statues, tools, fruit**. Pieces: `ball(p, c, r)` `egg(p, c, [rx,ry,rz])` `pill(p, a, b, ra, rb)` `box(p, c, [w,h,d], round)` `join(soft, ...)` `cut(soft, d, hole)` `turn(p, c, [x,y,z])`. Use `Math.abs(p[0])` for left and right alike. Make parts that move as separate meshes.
- `loft(points, sizes, { material, open })`: a body along a line. `sizes`: radius, list of radii, or list of [wide, high]. **Fish, snakes, tentacles, pipes, vessels, roots, horns, cables.** `open: true` makes a tube you can film from inside.
- `sway(mesh, { push: 'x', along: 'z', amount: 0.1, length: 2, speed: 1, from, to })`: swimming, flags, seaweed.
- `cutaway({ wide, deep, thick, top: (x,z) => height, layers: [{ to: 0.4, color, stones: 0.4 }, { to: 2, color, bands: 0.8 }, { color }], hollows: [{ at: [0,-3], size: [1.5,.8], fill: 'molten' }, { path: [[0,0],[.4,-2]], wide: [.2,.3], fill: 'water', level: 0.5 }], cover: 'grass', sea: { level: 0 } })`:
  a block cut open in front, at z = 0, at any scale. **Underground, seabed, nest, pipe, tunnel, mine, skin, wall, tooth.** `block.fills[0].level = k` fills it up.
- `sliced({ radius, open: 0.3, layers: [{ to: 0.9, color }, { to: 0.5, color, kind: 'flesh' }, { material }], skin })`: a ball with a wedge out. **Planet, fruit, eye, cell, seed.**
- `boulder({ size, seed })`, `stones({ ... })`, `ground({ kind: 'sand', height: (x,z) => y, size })`, `mountains({ near, far, high, snow })`, `grass({ ... })`, `craters()`, `planet({ paint, air })`
- `trees({ kind: 'broad' | 'pine' | 'palm' | 'bare', spots: [[x,z,size]], tall })`, `forest({ count, clear, reach, behind: true, ... })`
- `building({ style: 'house' | 'tower' | 'castle' | 'temple', wide, high, deep, color, lit })`, `city({ count, clear, high, lit })`, `column({ high, radius })`
- `person({ skin, hair, shirt, trousers, robe, skirt, hat: 'hard' | 'straw' | 'cap' | 'cloth' })` (long ago: a robe, or `shirt: null` and a skirt; keep people small to middle size in the frame, never a face or legs that fill it) and `astronaut({ suit, trim })`: `.pose({ bend, arms, spread, lean, look, turn, kick, point })`, `.walk(steps)`. Use whoever belongs in the story.
- `ruler({ tall })`, `many(count, geometry, material, (i, r, d, c) => { d.position.set(...) })` for hundreds of one thing

## Without a hard edge
- `smoke({ kind: 'smoke' | 'steam' | 'ash' | 'dust' | 'ink', high, wide, lean: [0.3, 0], seconds, glow: 0.6, start, stop })`, `cloud({ size })`
- `blast({ kind, size, hot: true, flat })`: explosion, splash of dust. `sparks({ speed, spread, gravity, seconds, size, count, once, tint })`; `cold: '#cfe8ff'` for splashes of water. Both bursts: `.at(seconds since it happened)`
- `fire({ high, wide, tint })`, `fire.power = 0..1`. It lights what is near.
- `drift({ kind: 'dust' | 'snow' | 'rain' | 'bubbles' | 'plankton' | 'cells' | 'fireflies' | 'embers', box: [w,h,d], count, size })`, `rays({ wide, high })`
- `water({ waves: 0.4, length: 9, color, deep, clear })` to the horizon; `water.height(x, z)` puts a boat on it.

## A close shot, whole
```js
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.1, 6000);
look(scene, 'studio', { focus: [0, 1, 0], reach: 3, backdrop: '#7a3a4a' });
const thing = sculpt(p => form.egg(p, [0, 1, 0], [0.6, 0.8, 0.5]), { box: [[-1, 0, -1], [1, 2, 1]], material: surface('flesh') }); scene.add(thing);
return { from: 0, to: 3, scene, camera, focus: [0, 1, 0.4], blur: 0.3, update(t) { thing.rotation.y = 0.2 * t; camera.position.set(lerp(1.2, 0.4, t / 3), 1.2, 4.6); camera.lookAt(0, 0.9, 0); } };
```
The frame is narrow: with a 34 degree camera, what is 1 m wide fills it from 3 m away, and what is 6 m wide from 17 m.
