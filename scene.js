// المشهد: يضع كل طبقة فوق مكانها في الصفحة، ويحركها بين الجهاز المغلق ومكانها.
import { THREE, SIZE, KEYS, KEY, buildFace, buildScreen, buildBoard, buildBack, buildDrift, createDisplay, studioLight, dispose } from './device.js';
import { clamp, smooth, mix } from './shell.js';

const FOV = 26, TALL = 10, DIST = TALL / 2 / Math.tan(FOV * Math.PI / 360); // ارتفاع الشاشة 10 وحدات عند العمق صفر
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const back = (x) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2; // يتجاوز الهدف قليلاً ثم يعود

const GROUND = { vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: `
  varying vec2 p; uniform vec2 uAt; uniform float uRatio, uTurn;
  float h(vec2 q) { q = fract(q * vec2(.1031, .1030)); q += dot(q, q.yx + 33.33); return fract((q.x + q.y) * q.x); }
  void main() {
    vec2 q = p * vec2(uRatio, 1.), a = uAt * vec2(uRatio, 1.);
    float lamp = exp(-dot(q - a, q - a) * .55), sweep = .5 + .5 * sin(q.x * .8 + q.y * 1.3 + uTurn);
    vec3 c = mix(vec3(.655, .643, .622), vec3(.80, .792, .775), lamp * .75 + sweep * .25);
    c *= 1. - .16 * smoothstep(.5, 1.9, length(q * vec2(.7, 1.)));
    gl_FragColor = vec4(c + (h(gl_FragCoord.xy) - .5) * .012, 1.);
  }` };

/** يعيد null إن لم يتوفر WebGL2. */
export function createScene(canvas) {
  const context = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' }); if (!context) return null;
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.02; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 1, 80); camera.position.z = DIST;
  scene.environment = studioLight(renderer); scene.environmentIntensity = .62; scene.fog = new THREE.Fog('#b9b6b0', DIST + .6, DIST + 13.5);
  const key = new THREE.DirectionalLight('#ffffff', 1.9); key.position.set(-5, 9, 10); scene.add(key);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...GROUND, uniforms: { uAt: { value: new THREE.Vector2(-.3, .4) }, uRatio: { value: 1 }, uTurn: { value: 0 } }, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); ground.renderOrder = -9; ground.frustumCulled = false; scene.add(ground);

  // خطوط التجميع: محاور البراغي الأربعة بين كل طبقة وما تحتها
  const axes = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#4d4b47', transparent: true, opacity: .42 })); axes.frustumCulled = false; scene.add(axes);
  const N = 10, drift = buildDrift(N), bits = drift.flatMap((_, k) => Array.from({ length: N }, (__, i) => { const r = (s) => { const v = Math.sin((k * 37 + i * 11 + 1) * s) * 43758.5453; return v - Math.floor(v); }; return { x: r(12.9) * 2 - 1, y: r(78.2) * 2 - 1, z: -3 - r(3.7) * 9, a: r(5.1) * 6.3, s: r(9.4) * .8 + .3, size: 1.1 + r(4.4) * 1.2, px: 0, py: 0, show: 1 }; })); drift.forEach((d) => { d.frustumCulled = false; scene.add(d); });

  const display = createDisplay(), loader = new THREE.TextureLoader(), pictures = new Map();
  let layers = [], world = TALL / innerHeight, w = innerWidth, h = innerHeight;
  const pos = V(), quat = Q(), e = new THREE.Euler(), a = { p: V(), q: Q(), s: 1 }, b = { p: V(), q: Q(), s: 1 }, m = new THREE.Matrix4(), tmp = V(), scale = V();

  const texture = (src) => {
    if (!pictures.has(src)) { const t = loader.load(src, () => api.onload?.()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; pictures.set(src, t); }
    return pictures.get(src);
  };
  /** وضع الجهاز كاملاً داخل مستطيل من الصفحة. */
  const device = (o, r, yaw, pitch, roll) => { o.p.set((r.x + r.w / 2 - w / 2) * world, (h / 2 - r.y - r.h / 2) * world, 0); o.s = Math.min(r.h / SIZE.h, r.w / (SIZE.w * 1.12)) * world; o.q.setFromEuler(e.set(pitch, yaw, roll)); return o; };

  const api = {
    get lost() { return renderer.getContext().isContextLost(); },
    resize(width, height, ratio) { w = width; h = height; world = TALL / h; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); ground.material.uniforms.uRatio.value = w / h; },
    /** يبني الطبقات بترتيبها في الصفحة، من الوجه إلى الظهر. */
    build({ name, keys, projects, services, label, rtl }) {
      layers.forEach((l) => dispose(l.group));
      const face = buildFace({ name, keys, display, rtl });
      layers = [{ id: 'face', group: face }, ...projects.map((p) => ({ id: p.id, group: buildScreen({ map: p.src && texture(p.src), ratio: p.ratio }) })), { id: 'board', group: buildBoard({ names: services, rtl }) }, { id: 'back', group: buildBack({ label, rtl }) }];
      layers.forEach((l) => { l.group.matrixAutoUpdate = true; l.born = 1; scene.add(l.group); });
    },
    land(id) { const l = layers.find((x) => x.id === id); if (l) l.born = 0; },

    /** rects بإحداثيات الشاشة الآن. open من 0 (مغلق) إلى 1، وclose كذلك في آخر الصفحة. */
    draw({ rects, clear, y, open, close, pointer, press, time, dt, speed, lines, hover, rtl, calm }) {
      const px = pointer.x / w * 2 - 1, py = pointer.y / h * 2 - 1, n = layers.length, face = layers[0].group.userData;
      ground.material.uniforms.uAt.value.set(px * .8, -py * .8); ground.material.uniforms.uTurn.value = y * .0012 + time * .05;
      key.position.set(-5 + px * 5, 9 - py * 3, 10);
      display.draw({ time, x: pointer.x / w, y: pointer.y / h, speed: Math.min(1, Math.abs(speed) / 2500), lines, rtl });
      const side = rtl ? -1 : 1, sway = Math.sin(time * .7) * .03;
      layers.forEach((l, i) => {
        const d = l.group.userData, r = rects[l.id] || rects.contact;
        const o = calm ? Math.round(open) : clamp((open - .5 - i * .035) / (.5 - n * .035)), c = calm ? Math.round(close) : clamp(close / .5 * (1 + n * .1) - (n - 1 - i) * .1);
        // في أول الصفحة جهاز مغلق، وفي آخرها يعود كذلك. وبينهما كل طبقة فوق مكانها
        const wide = calm ? 0 : c > 0 ? 1 - smooth(.5, .92, close) : smooth(.03, .5, open); // تتباعد الطبقات في مكانها قبل أن تفترق
        const shut = c > 0 ? device(a, rects.contact, px * .42 + (wide * .95 - .1) * side, py * .24 - .12 - wide * .3, 0) : device(a, rects.hero, px * .7 + (.34 + wide * .6) * side + sway, py * .4 - .16 - wide * .24 + sway * .6, .05 * side);
        shut.s *= 1 - wide * (w < h ? .5 : .3);
        const k = c > 0 ? 1 - smooth(0, 1, c) : smooth(0, 1, o);
        const mid = (r.y + r.h / 2 - h / 2) / h, up = 1 - smooth(.1, .6, Math.abs(mid));
        b.p.set((r.x + r.w / 2 - w / 2) * world, (h / 2 - r.y - r.h / 2) * world, 0); b.s = Math.min(r.w / d.w, r.h / d.h) * world;
        b.q.setFromEuler(e.set(mix(-1.02, -.1, up) + py * mix(.12, .3, up), (mix(.42, .13, up) + sway * 1.4) * side + px * mix(.2, .5, up), mix(-.2, 0, up) * side));
        if (l.id === 'back') { device(b, rects.contact, .5 * side + px * .3, -.6, 0); b.p.y -= TALL * .25; }
        pos.copy(shut.p).add(tmp.set(0, 0, (d.z + ((n - 1) / 2 - i) * wide * Math.min(1.25, 6.4 / n)) * shut.s).applyQuaternion(shut.q));
        const g = l.group, arc = Math.sin(Math.PI * k);
        g.position.lerpVectors(pos, b.p, k); g.position.z += arc * 1.6; g.quaternion.copy(shut.q).slerp(b.q, k); let s = mix(shut.s * (l.id === 'face' || l.id === 'back' ? 1 : .86), b.s, k);
        if (l.born < 1) { l.born = Math.min(1, l.born + (dt || .016) / 1.7); const f = 1 - back(clamp(l.born * 1.02)); g.position.y += f * 7; g.position.z += f * 5; g.quaternion.multiply(quat.setFromEuler(e.set(f * 4.2, f * 2.4, 0))); s *= 1 + f * .3; }
        g.scale.setScalar(s); g.visible = Math.abs(g.position.y) < TALL * .5 + 3.4 * s;
      });
      // البراغي تُفك قبل الغطاء، وتُشد بعد أن يعود
      const loose = close > 0 ? 1 - smooth(.9, 1, close) : smooth(0, .16, open);
      face.bolts.forEach((bolt, i) => { bolt.position.z = .075 + loose * (.55 + i * .05); bolt.rotation.z = i * 1.3 + loose * 14; });
      face.caps.forEach((cap, i) => { cap.position.z += ((hover === i ? -.045 : .03) - cap.position.z) * Math.min(1, (dt || .1) * 18); });
      layers.at(-2)?.group.traverse((x) => { if (x.name === 'led') x.visible = calm || Math.sin(time * 3 + x.parent.position.x * 5 + x.parent.position.y * 3) > -.4; });

      // محاور التجميع بين الطبقات المنفصلة
      const pts = []; for (let i = 0; i + 1 < n; i++) {
        const u = layers[i].group, v = layers[i + 1].group; if ((!u.visible && !v.visible) || layers[i].born < 1 || layers[i + 1].born < 1) continue;
        u.updateMatrixWorld(); v.updateMatrixWorld();
        for (const [sx, sy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const f = (g) => tmp.set(sx * (g.userData.w / 2 - .18), sy * (g.userData.h / 2 - .18), -.06).applyMatrix4(g.matrixWorld); const p = f(u).toArray(), q = f(v).toArray(); if (Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1.2) pts.push(...p, ...q); }
      }
      axes.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); axes.visible = pts.length > 0; axes.material.opacity = (w < 820 ? .2 : .42) * smooth(.5, 1, open) * (1 - smooth(0, .5, close));

      const half = TALL / 2;
      bits.forEach((t, i) => {
        const depth = 1 - t.z / DIST, spanX = half * w / h * depth * 1.1, spanY = half * depth * 1.25, fall = t.y + y / h * .5 / depth;
        const x = t.x * spanX + Math.sin(time * .2 + t.a) * .25, z = (((fall + 1) % 2 + 2) % 2 - 1) * spanY;
        const dx = x - px * spanX / 1.1, dy = z + py * spanY / 1.25, near = Math.exp(-(dx * dx + dy * dy) / 2.4) * press; // تبتعد عن الماوس
        t.px += (dx * near * .9 - t.px) * .08; t.py += (dy * near * .9 - t.py) * .08;
        // تختفي خلف النص، فيبقى مقروءاً
        const sx = ((x + t.px) / (half * w / h * depth) + 1) / 2 * w, sy = (1 - (z + t.py) / (half * depth)) / 2 * h;
        t.show += ((clear.some((r) => sx > r.x && sx < r.x + r.w && sy > r.y && sy < r.y + r.h) ? 0 : 1) - t.show) * (calm ? 1 : .2);
        m.compose(tmp.set(x + t.px, z + t.py, t.z), quat.setFromEuler(e.set(t.a + time * t.s * .3 + y * .0016 * t.s, t.a * 2 + time * t.s * .22, t.px * 2)), scale.setScalar(t.size * Math.max(.001, t.show))); drift[Math.floor(i / N)].setMatrixAt(i % N, m);
      }); drift.forEach((d) => { d.count = w < 620 ? 4 : N; d.instanceMatrix.needsUpdate = true; });
      renderer.render(scene, camera);
    },
    /** أماكن الأزرار الأربعة على الشاشة، ليوضع فوقها رابط حقيقي. */
    keyRects(rtl) {
      const g = layers[0].group; g.updateMatrixWorld();
      return KEYS.map(([at, z]) => {
        const x = rtl ? -at : at, c = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => tmp.set(x + i * KEY.w / 2, z + j * KEY.h / 2, .13).applyMatrix4(g.matrixWorld).project(camera).toArray()), xs = c.map((p) => (p[0] + 1) / 2 * w), ys = c.map((p) => (1 - p[1]) / 2 * h);
        return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
      });
    },
    onload: null,
  };
  return api;
}
