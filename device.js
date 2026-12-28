// الجهاز: كل طبقة مجموعة قائمة بذاتها، مركزها في وسطها، ووجهها إلى الأمام (+z).
import * as THREE from './vendor/three.module.min.js';
import { seeded } from './model.js';

export const SIZE = { w: 3.2, h: 4.7 }, WINDOW = { w: 2.76, h: 1.76, y: 1.22 };
export const KEYS = [[-.72, -.76], [.72, -.76], [-.72, -1.53], [.72, -1.53]], KEY = { w: 1.32, h: .62 };
const CORNERS = [[-1.42, 2.17], [1.42, 2.17], [-1.42, -2.17], [1.42, -2.17]];

const std = (color, roughness, metalness = 0, extra) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
export const mats = {
  shell: std('#e7e3da', .52), dark: std('#26282b', .58), rubber: std('#191a1c', .86), steel: std('#cdd2d7', .3, 1), tin: std('#dde2e6', .24, 1),
  copper: std('#b98463', .34, 1), pcb: std('#123266', .62, 0, { envMapIntensity: .5 }), cell: std('#3c4148', .42, .55), slot: std('#0c0d0e', .9),
};
export const glass = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .06, transparent: true, opacity: .1, envMapIntensity: 1.5, depthWrite: false });

const outline = (w, h, r, x = 0, y = 0, Type = THREE.Shape) => {
  const s = new Type(), l = x - w / 2, b = y - h / 2, t = y + h / 2, e = x + w / 2;
  s.moveTo(l + r, b); s.lineTo(e - r, b); s.absarc(e - r, b + r, r, -Math.PI / 2, 0); s.lineTo(e, t - r); s.absarc(e - r, t - r, r, 0, Math.PI / 2);
  s.lineTo(l + r, t); s.absarc(l + r, t - r, r, Math.PI / 2, Math.PI); s.lineTo(l, b + r); s.absarc(l + r, b + r, r, Math.PI, Math.PI * 1.5); return s;
};
/** لوح بحواف مستديرة ومشطوفة، وقد يكون فيه فتحات. */
export function plate(w, h, r, depth, { holes = [], bevel = .03 } = {}) {
  const s = outline(w - bevel * 2, h - bevel * 2, Math.max(.01, r - bevel)); s.holes = holes;
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(.001, depth - bevel * 2), bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 9 });
  g.translate(0, 0, -depth / 2 + bevel); return g;
}
const hole = (w, h, r, x, y) => outline(w, h, r, x, y, THREE.Path);
const add = (group, geometry, material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); group.add(m); return m; };

/** نص على سطح. يعيد لوحاً شفافاً عليه الكتابة وحدها. */
export function print(text, { w, h, size = .5, color = '#26282b', weight = 600, rtl = true, px = 220 }) {
  const c = document.createElement('canvas'); c.width = Math.round(w * px); c.height = Math.round(h * px);
  const g = c.getContext('2d'); let s = c.height * size; g.direction = rtl ? 'rtl' : 'ltr'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color;
  do { g.font = `${weight} ${s}px Rubik, sans-serif`; s *= .94; } while (g.measureText(text).width > c.width * .95 && s > 6);
  g.fillText(text, c.width / 2, c.height * .53);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: .6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
}

function screws(z) {
  const head = new THREE.CylinderGeometry(.105, .105, .06, 22).rotateX(Math.PI / 2), body = new THREE.CylinderGeometry(.04, .03, .5, 10).rotateX(Math.PI / 2), cut = new THREE.BoxGeometry(.15, .028, .02);
  return CORNERS.map(([x, y], i) => {
    const s = new THREE.Group(); add(s, head, mats.steel); add(s, body, mats.steel, 0, 0, -.27); const a = add(s, cut, mats.slot, 0, 0, .028), b = add(s, cut, mats.slot, 0, 0, .028); b.rotation.z = Math.PI / 2; a.renderOrder = 1;
    s.position.set(x, y, z); s.rotation.z = i * 1.3; return s;
  });
}

/** شاشة صغيرة حية على وجه الجهاز: موجة نقاط تتبع الماوس والسكرول، أو سطر تواصل. */
export function createDisplay() {
  const c = document.createElement('canvas'); c.width = 552; c.height = 352; const g = c.getContext('2d'), map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return {
    map,
    draw({ time, x, y, speed, lines, rtl }) {
      g.fillStyle = '#0b121b'; g.fillRect(0, 0, 552, 352);
      const step = 23; g.fillStyle = '#8ec9ee';
      for (let i = 0; i < 24; i++) for (let j = 0; j < 15; j++) {
        const u = i / 23, v = j / 14, near = Math.exp(-((u - x) ** 2 + (v - y) ** 2) * 14), wave = Math.sin(u * 7 + time * 1.5 + v * 2.2) * .5 + Math.sin(u * 3 - time * .9 - v * 5) * .5;
        let r = 1.3 + Math.max(0, wave) * (3 + speed * 5) + near * 6.5; if (lines) r *= .28;
        g.globalAlpha = Math.min(1, .28 + r / 9); g.beginPath(); g.arc(12 + i * step, 15 + j * step, Math.min(r, 10.5), 0, 7); g.fill();
      }
      g.globalAlpha = 1;
      if (lines) {
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = rtl ? 'rtl' : 'ltr'; g.fillStyle = '#eaf6ff';
        lines.forEach((text, i) => { let s = i ? 40 : 86; g.direction = i ? 'ltr' : g.direction; do { g.font = `${i ? 400 : 650} ${s}px Rubik, sans-serif`; s -= 2; } while (g.measureText(text).width > 500 && s > 12); g.fillText(text, 276, lines.length > 1 ? [138, 236][i] : 184); });
      }
      map.needsUpdate = true;
    },
  };
}

/** الوجه: الغطاء الأمامي وفيه النافذة والسماعة والأزرار الأربعة والبراغي. */
export function buildFace({ name, keys, display, rtl }) {
  const g = new THREE.Group(), win = hole(WINDOW.w, WINDOW.h, .12, 0, WINDOW.y);
  add(g, plate(SIZE.w, SIZE.h, .42, .14, { holes: [win, ...KEYS.map(([x, y]) => hole(KEY.w + .05, KEY.h + .05, .16, x, y))], bevel: .045 }), mats.shell);
  add(g, plate(SIZE.w, SIZE.h, .42, .34, { holes: [hole(SIZE.w - .22, SIZE.h - .22, .32, 0, 0)], bevel: .02 }), mats.shell, 0, 0, -.2);
  add(g, plate(WINDOW.w + .16, WINDOW.h + .16, .16, .04, { bevel: .008 }), mats.dark, 0, WINDOW.y, -.1);
  const show = add(g, new THREE.PlaneGeometry(WINDOW.w, WINDOW.h), new THREE.MeshBasicMaterial({ map: display.map, toneMapped: false }), 0, WINDOW.y, -.075); show.name = 'display';
  add(g, new THREE.PlaneGeometry(WINDOW.w, WINDOW.h), glass, 0, WINDOW.y, .03);
  const tag = print(name, { w: 1.5, h: .42, size: .62, color: '#33363a', rtl }); tag.position.set(rtl ? .62 : -.62, .02, .073); g.add(tag);
  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(.034, 12), mats.slot, 40), m = new THREE.Matrix4();
  for (let i = 0; i < 40; i++) dots.setMatrixAt(i, m.setPosition((rtl ? -.86 : .86) + ((i % 10) - 4.5) * .105, .02 + (Math.floor(i / 10) - 1.5) * .105, .073)); g.add(dots);
  const caps = KEYS.map(([x, y], i) => { // الأول عند بداية السطر في كل لغة
    const k = new THREE.Group(); add(k, plate(KEY.w, KEY.h, .14, .2, { bevel: .035 }), i ? mats.dark : mats.pcb);
    if (keys[i]) { const p = print(keys[i], { w: KEY.w * .9, h: KEY.h * .8, size: .5, color: '#f2f5f7', weight: 550, rtl }); p.position.z = .102; k.add(p); }
    k.position.set(rtl ? -x : x, y, .03); g.add(k); return k;
  });
  const bolts = screws(.075); bolts.forEach((s) => g.add(s));
  g.userData = { w: SIZE.w, h: SIZE.h, z: 0, caps, bolts }; return g;
}

/** شاشة مشروع: صورته الأولى خلف زجاج، وفي أطرافها آذان تدخلها البراغي. */
export function buildScreen({ map, ratio }) {
  const g = new THREE.Group(), w = ratio >= 1 ? 2.86 : Math.min(2.86, 3.9 * ratio), h = w / ratio, W = w + .16, H = h + .16;
  add(g, plate(W, H, .13, .1, { bevel: .02 }), mats.dark);
  add(g, plate(W - .1, H - .1, .1, .05, { bevel: .01 }), mats.steel, 0, 0, -.07);
  add(g, new THREE.PlaneGeometry(w, h), map ? new THREE.MeshBasicMaterial({ map, toneMapped: false }) : mats.pcb, 0, 0, .0515);
  add(g, new THREE.PlaneGeometry(w, h), glass, 0, 0, .058);
  const ear = plate(.3, .24, .08, .035, { bevel: .006, holes: [hole(.1, .1, .049, 0, 0)] });
  for (const [x, y] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) add(g, ear, mats.steel, x * (W / 2 + .06), y * (H / 2 - .24), -.07);
  const flex = new THREE.CatmullRomCurve3([[0, 0, 0], [0, -.13, -.05], [0, -.27, .02], [0, -.4, -.04]].map((p) => new THREE.Vector3(...p))), strip = new THREE.PlaneGeometry(.5, 1, 1, 14), at = strip.attributes.position;
  for (let i = 0; i < at.count; i++) { const q = flex.getPoint(.5 - at.getY(i)); at.setXYZ(i, at.getX(i), q.y, q.z); } strip.computeVertexNormals();
  add(g, strip, new THREE.MeshStandardMaterial({ color: '#7c5a45', roughness: .45, metalness: .3, side: THREE.DoubleSide }), w * .22, -H / 2 + .03, -.05);
  g.userData = { w: W, h: H, z: -.24 }; return g;
}

function boardMap() {
  const c = document.createElement('canvas'); c.width = 640; c.height = 948; const g = c.getContext('2d'), r = seeded('board');
  g.fillStyle = '#123266'; g.fillRect(0, 0, 640, 948); g.strokeStyle = '#2b5da6'; g.lineWidth = 3; g.lineJoin = 'round';
  for (let i = 0; i < 120; i++) { let x = r() * 640, y = r() * 948; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { const d = Math.floor(r() * 8) * Math.PI / 4, l = 24 + r() * 90; x += Math.cos(d) * l; y += Math.sin(d) * l; g.lineTo(x, y); } g.stroke(); g.fillStyle = '#c8d3dd'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; return map;
}

/** اللوحة الأم: شريحة لكل خدمة. */
export function buildBoard({ names, rtl }) {
  const g = new THREE.Group(), w = 2.9, h = 4.3, r = seeded('parts'), m = new THREE.Matrix4(), chips = [];
  add(g, plate(w, h, .2, .07, { bevel: .01, holes: CORNERS.map(([x, y]) => hole(.13, .13, .064, x * .93, y * .93)) }), mats.pcb);
  add(g, new THREE.PlaneGeometry(w - .06, h - .06), new THREE.MeshStandardMaterial({ map: boardMap(), roughness: .85, envMapIntensity: .3 }), 0, 0, .0365);
  const spots = [[.68, 1.32], [.68, .14], [-.68, 1.32], [-.68, .14]].map(([x, y]) => [rtl ? x : -x, y]), pins = [];
  const list = names.slice(0, 4);
  list.forEach((n, i) => {
    const c = new THREE.Group(); add(c, plate(1.08, .82, .05, .15, { bevel: .014 }), mats.rubber);
    const p = print(n, { w: .98, h: .5, size: .56, color: '#e6ebef', rtl }); p.position.z = .077; c.add(p);
    const led = add(c, new THREE.CircleGeometry(.032, 14), new THREE.MeshBasicMaterial({ color: '#a9dcff', toneMapped: false }), -.44, .31, .0765); led.name = 'led';
    c.position.set(...spots[i], .11); g.add(c); chips.push(c);
    for (let k = 0; k < 8; k++) for (const s of [-1, 1]) pins.push([spots[i][0] + (k - 3.5) * .12, spots[i][1] + s * .44]);
  });
  const legs = new THREE.InstancedMesh(new THREE.BoxGeometry(.05, .12, .035), mats.tin, Math.max(1, pins.length)); pins.forEach(([x, y], i) => legs.setMatrixAt(i, m.makeTranslation(x, y, .055))); g.add(legs);
  const small = [], blocked = (x, y) => spots.some(([a, b]) => Math.abs(a - x) < .68 && Math.abs(b - y) < .58) || (Math.abs(x) < .62 && y < -.86 && y > -1.84) || Math.abs(x) > 1.3 || Math.abs(y) > 2;
  for (let i = 0; i < 260 && small.length < 58; i++) { const x = r() * 2.8 - 1.4, y = r() * 4.2 - 2.1; if (!blocked(x, y) && small.every(([a, b]) => Math.hypot(a - x, b - y) > .2)) small.push([x, y, r() < .5 ? 0 : Math.PI / 2]); }
  const body = new THREE.InstancedMesh(new THREE.BoxGeometry(.1, .075, .06), mats.dark, small.length), ends = new THREE.InstancedMesh(new THREE.BoxGeometry(.15, .07, .05), mats.tin, small.length);
  small.forEach(([x, y, a], i) => { m.makeRotationZ(a).setPosition(x, y, .068); body.setMatrixAt(i, m); m.setPosition(x, y, .06); ends.setMatrixAt(i, m); }); g.add(body, ends);
  add(g, new THREE.CylinderGeometry(.33, .33, .2, 34).rotateX(Math.PI / 2), mats.rubber, -.24, -1.36, .13); add(g, new THREE.TorusGeometry(.235, .075, 12, 40), mats.copper, -.24, -1.36, .22);
  for (const x of [.24, .5]) { add(g, new THREE.CylinderGeometry(.11, .11, .32, 24).rotateX(Math.PI / 2), mats.steel, x, -1.2, .19); add(g, new THREE.CylinderGeometry(.11, .11, .32, 24).rotateX(Math.PI / 2), mats.steel, x, -1.52, .19); }
  g.userData = { w, h, z: -.46, chips }; return g;
}

/** الظهر: الغطاء الخلفي ومعه البطارية. ينتظر في آخر الصفحة حتى تعود إليه الطبقات. */
export function buildBack({ label, rtl }) {
  const g = new THREE.Group();
  add(g, plate(SIZE.w, SIZE.h, .42, .12, { bevel: .045 }), mats.shell, 0, 0, -.16);
  add(g, plate(SIZE.w, SIZE.h, .42, .34, { holes: [hole(SIZE.w - .22, SIZE.h - .22, .32, 0, 0)], bevel: .02 }), mats.shell);
  add(g, plate(2.4, 3.1, .16, .2, { bevel: .05 }), mats.cell, 0, -.25, .02);
  const p = print(label, { w: 2.1, h: .5, size: .62, color: '#dfe5ea', weight: 500, rtl }); p.position.set(0, .4, .122); g.add(p);
  for (const x of [-.7, .7]) add(g, new THREE.BoxGeometry(.3, .16, .05), mats.copper, x, 1.42, .02);
  for (const [x, y] of CORNERS) { add(g, new THREE.CylinderGeometry(.13, .15, .26, 20).rotateX(Math.PI / 2), mats.shell, x, y, -.02); add(g, new THREE.CylinderGeometry(.05, .05, .27, 14).rotateX(Math.PI / 2), mats.slot, x, y, -.018); }
  g.userData = { w: SIZE.w, h: SIZE.h, z: -.62 }; return g;
}

/** قطع صغيرة تطفو في الخلفية: براغٍ وحلقات ونوابض ومقاومات. */
export function buildDrift(n) {
  const kinds = [[new THREE.CylinderGeometry(.09, .09, .05, 18), mats.steel], [new THREE.TorusGeometry(.09, .03, 10, 24), mats.copper], [new THREE.CapsuleGeometry(.055, .16, 4, 12), mats.shell], [new THREE.BoxGeometry(.16, .1, .06), mats.tin]];
  return kinds.map(([geometry, material]) => new THREE.InstancedMesh(geometry, material, n));
}

/** ضوء الاستوديو: صناديق مضيئة تنعكس على المعدن والزجاج. */
export function studioLight(renderer) {
  const s = new THREE.Scene(), box = (w, h, x, y, z, v, tint = '#ffffff') => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(v), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.background = new THREE.Color('#6d6b68'); box(9, 5, 0, 8, 3, 7); box(3, 9, -9, 1, 2, 4.5, '#eaf4ff'); box(2, 8, 9, 2, 0, 3.2); box(8, 2, 0, 1, 10, 1.6); box(14, 14, 0, -8, 0, .32, '#8a8078');
  const p = new THREE.PMREMGenerator(renderer), map = p.fromScene(s, .035).texture; p.dispose(); return map;
}

export function dispose(group) {
  group.traverse((n) => { if (!n.isMesh) return; n.geometry.dispose(); if (!Object.values(mats).includes(n.material) && n.material !== glass) { if (n.name !== 'display') n.material.map?.dispose(); n.material.dispose(); } if (n.isInstancedMesh) n.dispose(); });
  group.removeFromParent();
}
export { THREE };
