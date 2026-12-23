// What happens to the picture after it is drawn: soft dark where things meet, focus, and color.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const raw = (uniforms, fragmentShader) => new FullScreenQuad(new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, depthTest: false, depthWrite: false,
  vertexShader: 'in vec3 position; in vec2 uv; out vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `precision highp float; precision highp sampler2D; in vec2 at; out vec4 result;
    uniform sampler2D depthMap; uniform float near, far; uniform vec2 screen;
    float distanceAt(vec2 p) { float d = texture(depthMap, p).x; return near * far / (far - (far - near) * d); }
    ${fragmentShader}` }));

export function finish(w, h, solid, whole) {
  const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2), corners = new THREE.WebGLRenderTarget(hw, hh, { depthBuffer: false });
  const shared = { depthMap: { value: solid.depthTexture }, near: { value: 0.1 }, far: { value: 1000 }, screen: { value: new THREE.Vector2(w, h) } };

  // Contact shadows: how much of the air close to each point is filled by other things. Worked out from the depth of the picture, at half size.
  const look = raw({ ...shared, slope: { value: new THREE.Vector2() } }, `uniform vec2 slope;
    vec3 place(vec2 p) { float z = distanceAt(p); return vec3((p * 2.0 - 1.0) * slope * z, -z); }
    void main() {
      vec3 c = place(at); if (-c.z > far * 0.98) { result = vec4(1.0); return; }
      vec2 px = 1.0 / screen; vec3 r = place(at + vec2(px.x, 0.0)), l = place(at - vec2(px.x, 0.0)), u = place(at + vec2(0.0, px.y)), d = place(at - vec2(0.0, px.y));
      vec3 dx = abs(r.z - c.z) < abs(l.z - c.z) ? r - c : c - l, dy = abs(u.z - c.z) < abs(d.z - c.z) ? u - c : c - d, n = normalize(cross(dx, dy));
      float turn = 6.283 * fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))), sum = 0.0, wide = 0.055 * -c.z;
      for (int i = 0; i < 16; i++) {
        float k = (float(i) + 0.5) / 16.0, a = turn + float(i) * 2.399963; vec2 p = at + vec2(cos(a), sin(a) * screen.x / screen.y) * k * 0.085; if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) continue;
        vec3 v = place(p) - c; float m = length(v); sum += max(0.0, dot(n, v) / (m + 1e-5) - 0.12) * (1.0 - smoothstep(wide * 0.6, wide * 2.2, m));
      }
      result = vec4(clamp(1.0 - sum / 16.0 * 2.6, 0.0, 1.0)); }`);
  const join = raw({ ...shared, picture: { value: solid.texture }, corners: { value: corners.texture }, half_: { value: new THREE.Vector2(hw, hh) }, amount: { value: 1 } }, `uniform sampler2D picture; uniform sampler2D corners; uniform vec2 half_; uniform float amount;
    void main() { vec4 c = min(texture(picture, at), 7.0); float z = distanceAt(at), sum = 0.0, all = 0.0;
      for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) { vec2 p = at + vec2(x, y) / half_; float w = max(0.0, 1.0 - 14.0 * abs(distanceAt(p) - z) / z) + 0.001; sum += texture(corners, p).r * w; all += w; }
      float o = mix(1.0, sum / all, amount * (1.0 - smoothstep(0.8, 2.5, max(c.r, max(c.g, c.b))))); result = vec4(c.rgb * mix(vec3(o), vec3(1.0), (1.0 - o) * vec3(0.16, 0.08, 0.1)), 1.0); }`);

  // Focus: far from the sharp point, every point spreads into a disc. Done before smoke and specks are drawn, which have no depth of their own.
  const blurred = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
  const spread = raw({ ...shared, picture: { value: whole.texture }, focus: { value: 0 }, blur: { value: 0 } }, `uniform sampler2D picture; uniform float focus, blur;
    float soft(vec2 p) { return clamp(abs(1.0 - focus / distanceAt(p)) * blur * 1.6, 0.0, 1.0); }
    void main() { float mine = soft(at), z = distanceAt(at), all = 1.0; vec3 sum = texture(picture, at).rgb;
      for (int i = 1; i < 56; i++) { float k = sqrt(float(i) / 56.0), a = float(i) * 2.399963; vec2 p = at + vec2(cos(a), sin(a) * screen.x / screen.y) * k * 0.02; float s = soft(p); if (distanceAt(p) > z) s = min(s, mine); float w = smoothstep(k - 0.12, k + 0.12, s); sum += texture(picture, p).rgb * w; all += w; }
      result = vec4(sum / all, 1.0); }`);

  const last = raw({ ...shared, picture: { value: whole.texture }, toneMappingExposure: { value: 1 }, contrast: { value: 0.08 }, color: { value: 1.04 }, shade: { value: new THREE.Color() }, shine: { value: new THREE.Color() }, t: { value: 0 } }, `
    uniform sampler2D picture; uniform float contrast, color, t; uniform vec3 shade, shine;
    #define saturate(a) clamp(a, 0.0, 1.0)
    #include <tonemapping_pars_fragment>
    void main() {
      vec3 c = texture(picture, at).rgb;
      c = ACESFilmicToneMapping(max(c, 0.0)); c = mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(0.41666)) - 0.055, step(0.0031308, c));
      c = mix(c, c * c * (3.0 - 2.0 * c), contrast * 2.0); float y = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(y), c, color); c *= mix(shade, shine, smoothstep(0.1, 0.8, y));
      uvec2 q = uvec2(gl_FragCoord.xy); uint n = q.x * 1597334677u ^ q.y * 3812015801u ^ uint(t * 1000.0) * 2798796415u; n = (n ^ (n >> 15u)) * 2246822519u; n ^= n >> 13u;
      c += (float(n) * 2.3283064e-10 - 0.5) * 0.022 * (1.0 - 0.6 * y);
      result = vec4(clamp(c, 0.0, 1.0), 1.0); }`);

  const lens = camera => { shared.near.value = camera.near; shared.far.value = camera.far; };
  return {
    contact(renderer, camera, amount) {
      lens(camera); const tall = Math.tan(camera.fov * Math.PI / 360) / (camera.zoom || 1);
      look.material.uniforms.slope.value.set(tall * camera.aspect, tall); join.material.uniforms.amount.value = amount;
      if (amount > 0) { renderer.setRenderTarget(corners); look.render(renderer); }
      renderer.setRenderTarget(whole); join.render(renderer);
    },
    /** Gives the picture to go on with: the same one, or a copy with everything but `shot.focus` softened. */
    focus(renderer, camera, shot) {
      const f = shot.focus, u = spread.material.uniforms, amount = shot.blur ?? 0.5;
      if (f === undefined || f === null || amount <= 0) return whole;
      const p = typeof f === 'number' ? null : f.isVector3 ? f.clone() : new THREE.Vector3(...f);
      u.focus.value = p ? Math.max(0.01, -p.applyMatrix4(camera.matrixWorldInverse).z) : f; u.blur.value = amount;
      renderer.setRenderTarget(blurred); spread.render(renderer); return blurred;
    },
    color(renderer, picture, { look: l, shot, t }) {
      const u = last.material.uniforms; u.picture.value = picture.texture;
      u.toneMappingExposure.value = shot.exposure ?? l?.exposure ?? 1; u.contrast.value = l?.contrast ?? 0.08; u.color.value = l?.color ?? 1.04; u.shade.value.set(l?.shade ?? '#ffffff'); u.shine.value.set(l?.shine ?? '#ffffff'); u.t.value = t;
      for (const k of ['shade', 'shine']) u[k].value.convertLinearToSRGB();       // these are used after the picture has become ordinary color
      renderer.setRenderTarget(null); last.render(renderer);
    },
  };
}
