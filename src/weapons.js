// ============================================================
//  weapons.js – Waffen: Modelle in der Hand, Angriffe, Wirkung
// ============================================================
const SKINS = {
  katana: [{ id: 'std', name: 'Standard' }, { id: 'gold', name: 'Gold', task: 'streich' }, { id: 'neon', name: 'Neon', task: 'feuerwerk' }],
  messer: [{ id: 'std', name: 'Standard' }, { id: 'rost', name: 'Rostig', task: 'haecksler' }],
  hammer: [{ id: 'std', name: 'Standard' }, { id: 'knochen', name: 'Knochen', task: 'matsch' }],
  mp18: [{ id: 'std', name: 'Standard' }, { id: 'tarn', name: 'Tarnmuster', task: 'kopf' }],
  nagler: [{ id: 'std', name: 'Standard' }, { id: 'chrom', name: 'Chrom', task: 'nagel' }],
  flammen: [{ id: 'std', name: 'Standard' }, { id: 'hoelle', name: 'Höllenrot', task: 'grill' }],
};
const WEAPONS = [
  { id: 'katana', name: 'Katana', icon: '🗡️', kind: 'melee', power: 3, reach: 2.7, dur: 0.3, cool: 0.12, info: 'Schneidet alles sauber durch. Wischen = Hieb-Richtung, ALT = aufspießen.' },
  { id: 'messer', name: 'Messer', icon: '🔪', kind: 'melee', power: 1, reach: 1.9, dur: 0.2, cool: 0.06, info: 'Schnell. Trennt Arme ab, ALT sticht tief hinein.' },
  { id: 'hammer', name: 'Vorschlaghammer', icon: '🔨', kind: 'blunt', reach: 2.5, dur: 0.55, cool: 0.2, info: 'Zermalmt Köpfe, bricht Knochen. ALT = Bodenschlag.' },
  { id: 'mp18', name: 'Kompakt-MP 18', icon: '🔫', kind: 'gun', rate: 15, mag: 33, reload: 1.5, dmg: 14, spread: 0.022, info: 'Vollautomatisch. Viele Treffer reißen Glieder ab.' },
  { id: 'nagler', name: 'Nagelpistole', icon: '📌', kind: 'nail', rate: 5, mag: 40, reload: 1.8, dmg: 12, spread: 0.004, info: 'Nagelt Dummies an Wände, Boden und aneinander.' },
  { id: 'granate', name: 'Granaten', icon: '💣', kind: 'throw', info: 'Halten = weiter werfen. ALT = sanft rollen.' },
  { id: 'greifer', name: 'Greifer', icon: '🧲', kind: 'grab', info: 'Halten = packen und tragen. ALT = wegschleudern.' },
  { id: 'flammen', name: 'Flammenwerfer', icon: '🔥', kind: 'flame', info: 'Setzt alles in Brand. Brennende Dummies rennen schreiend.' },
];

// ---------- Viewmodels (Low-Poly) ----------
let NOARM = false;
// Arm: Overall-Ärmel mit Reflexstreifen + Handschuh. gy = Höhe des Griffs
function armObj(o, x = 0, gy = 0) {
  if (NOARM) return o;
  o.bar(new V3(x + 0.03, gy - 0.12, 0.42), new V3(x, gy - 0.01, 0.09), 0.085, '#26324a', true);
  o.bar(new V3(x + 0.022, gy - 0.075, 0.27), new V3(x + 0.018, gy - 0.062, 0.235), 0.09, '#d6e04a', true);
  o.cyl(0.04, 0.05, x, gy - 0.004, 0.07, '#1b1c20', { rx: PI / 2, seg: 7 });
  o.box(0.058, 0.052, 0.075, x, gy, 0.015, '#1f2024', { jit: 0.05 });
  o.box(0.05, 0.018, 0.05, x - 0.008, gy + 0.03, -0.005, '#2a2b30');
  o.box(0.018, 0.018, 0.05, x - 0.032, gy + 0.012, 0.0, '#2a2b30', { ry: 0.3 });
  return o;
}
const VMBASE = {
  katana: { s: 1, rx: 0, ry: 0, rz: 0, y: 0 },
  messer: { s: 1, rx: 0.1, ry: 0.15, rz: 0, y: 0 },
  hammer: { s: 1, rx: 0.38, ry: -0.08, rz: 0.1, y: -0.03, z: 0.06 },
  mp18: { s: 0.82, rx: 0, ry: 0.03, rz: 0, y: 0.02, z: -0.06 },
  nagler: { s: 0.78, rx: 0, ry: 0.03, rz: 0, y: 0.02, z: -0.06 },
  granate: { s: 1, rx: 0, ry: 0, rz: 0, y: 0.02 },
  greifer: { s: 0.85, rx: 0, ry: 0.03, rz: 0, y: 0.02, z: -0.05 },
  flammen: { s: 0.85, rx: 0, ry: 0.04, rz: 0, y: 0.03, z: -0.04 },
};
function vmBuild(id, skin, noArm = false) {
  NOARM = noArm;
  const o = new Obj();
  const g = new T.Group();
  let muzzle = new V3(0, 0, -0.3), glow = null;
  if (id === 'katana') {
    const blade = skin === 'gold' ? '#f2c94c' : skin === 'neon' ? '#36f3ff' : '#dfe5ec';
    const edge = skin === 'gold' ? '#fff0b0' : skin === 'neon' ? '#b6fbff' : '#ffffff';
    const wrap = skin === 'gold' ? '#2a1c08' : skin === 'neon' ? '#22113a' : '#16171b';
    armObj(o);
    for (let i = 0; i < 6; i++) o.box(0.034, 0.034, 0.04, 0, 0, -0.02 - i * 0.04, i % 2 ? wrap : '#e8e2d2', { rz: PI / 4 });
    o.cyl(0.05, 0.012, 0, 0, -0.27, skin === 'neon' ? '#ff36c8' : '#8a6a2a', { rx: PI / 2, seg: 8 });
    o.box(0.014, 0.036, 0.78, 0, 0.002, -0.68, blade, { jit: 0.02 });
    o.box(0.006, 0.01, 0.78, 0, 0.022, -0.68, edge);
    o.box(0.012, 0.03, 0.08, 0, 0.01, -1.1, blade, { rx: 0.35 });
    muzzle.set(0, 0, -1.05);
  } else if (id === 'messer') {
    const blade = skin === 'rost' ? '#8a5a3a' : '#cfd6de';
    armObj(o);
    o.box(0.03, 0.04, 0.13, 0, 0, -0.06, skin === 'rost' ? '#3a2a1a' : '#1d1e22');
    o.box(0.05, 0.05, 0.015, 0, 0, -0.13, '#55585f');
    o.box(0.01, 0.04, 0.2, 0, 0.004, -0.24, blade);
    o.box(0.008, 0.03, 0.05, 0, 0.012, -0.355, blade, { rx: 0.5 });
    muzzle.set(0, 0, -0.36);
  } else if (id === 'hammer') {
    const head = skin === 'knochen' ? '#e8e0c8' : '#5d646e';
    armObj(o);
    o.cyl(0.022, 0.8, 0, 0, -0.25, skin === 'knochen' ? '#cfc6ae' : '#8a5f34', { rx: PI / 2, seg: 6 });
    o.box(0.14, 0.14, 0.3, 0, 0.0, -0.66, head, { jit: 0.05, ry: PI / 2 });
    o.box(0.15, 0.15, 0.04, 0.16, 0.0, -0.66, skin === 'knochen' ? '#b8ae92' : '#40454d', { ry: PI / 2 });
    o.box(0.15, 0.15, 0.04, -0.16, 0.0, -0.66, skin === 'knochen' ? '#b8ae92' : '#40454d', { ry: PI / 2 });
    muzzle.set(0, 0, -0.66);
  } else if (id === 'mp18') {
    const body = skin === 'tarn' ? '#4f5a2f' : '#25272c', slide = skin === 'tarn' ? '#6b6a3a' : '#383b42';
    armObj(o, 0, -0.07);
    o.box(0.05, 0.11, 0.06, 0, -0.06, 0.0, body, { rx: 0.25 });
    o.box(0.042, 0.2, 0.05, 0, -0.2, 0.03, '#1a1b1e', { rx: 0.2 });
    o.box(0.055, 0.055, 0.24, 0, 0.03, -0.08, slide);
    o.box(0.05, 0.03, 0.2, 0, -0.01, -0.06, body);
    o.box(0.04, 0.04, 0.06, 0, 0.03, -0.23, '#1a1b1e');
    o.box(0.01, 0.015, 0.015, 0, 0.065, -0.17, '#e8c22c');
    if (skin === 'tarn') o.box(0.057, 0.02, 0.06, 0, 0.05, -0.02, '#7a6a3a');
    muzzle.set(0, 0.03, -0.27);
  } else if (id === 'nagler') {
    const c = skin === 'chrom' ? '#c9d0d8' : '#f0b21c', c2 = skin === 'chrom' ? '#8a929c' : '#1d1e22';
    armObj(o, 0, -0.08);
    o.box(0.045, 0.12, 0.06, 0, -0.07, 0.01, c2, { rx: 0.2 });
    o.box(0.012, 0.03, 0.02, 0, -0.03, -0.035, '#8a929c');
    o.box(0.07, 0.085, 0.2, 0, 0.025, -0.08, c, { jit: 0.05 });
    o.box(0.074, 0.03, 0.16, 0, 0.07, -0.08, c2);
    o.box(0.04, 0.05, 0.08, 0, 0.02, -0.21, '#3a3d44');
    o.cyl(0.012, 0.05, 0, 0.012, -0.27, '#9aa3ad', { rx: PI / 2, seg: 6 });
    o.box(0.02, 0.05, 0.22, 0.045, -0.035, -0.13, '#7d838c', { rx: -0.12 });
    for (let i = 0; i < 6; i++) o.box(0.022, 0.006, 0.006, 0.045, -0.006, -0.05 - i * 0.03, '#c9d0d8');
    o.box(0.05, 0.012, 0.012, 0, 0.074, -0.17, '#d8202a');
    muzzle.set(0, 0.012, -0.3);
  } else if (id === 'granate') {
    armObj(o);
    o.sph(0.05, 0, 0.03, -0.06, '#4a5a2a', { seg: 7, sy: 1.25 });
    o.box(0.012, 0.07, 0.02, 0.03, 0.08, -0.05, '#8a9099');
    o.torus(0.016, 0.25, -0.02, 0.1, -0.06, '#c9ced6', { seg: 8 });
    muzzle.set(0, 0.03, -0.06);
  } else if (id === 'greifer') {
    armObj(o, 0, -0.06);
    o.box(0.04, 0.1, 0.05, 0, -0.06, 0.0, '#22252b', { rx: 0.2 });
    o.box(0.07, 0.09, 0.22, 0, 0.0, -0.08, '#3a3f4a', { jit: 0.04 });
    o.cyl(0.05, 0.06, 0, 0.0, -0.22, '#22252b', { rx: PI / 2, seg: 8 });
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; o.box(0.014, 0.014, 0.12, Math.cos(a) * 0.045, Math.sin(a) * 0.045, -0.3, '#c9ced6', { rx: Math.sin(a) * 0.3, ry: -Math.cos(a) * 0.3 }); }
    glow = new Obj().sph(0.028, 0, 0, -0.27, '#5ff7ff', { seg: 6 }).box(0.074, 0.012, 0.14, 0, 0.03, -0.08, '#5ff7ff').box(0.074, 0.012, 0.14, 0, -0.03, -0.08, '#5ff7ff');
    o.cyl(0.03, 0.06, 0, 0.0, 0.05, '#5d646e', { rx: PI / 2, seg: 8 });
    muzzle.set(0, 0, -0.32);
  } else if (id === 'flammen') {
    const tank = skin === 'hoelle' ? '#5a0a0a' : '#b8261c';
    armObj(o, 0, -0.03);
    o.cyl(0.06, 0.26, 0, -0.09, -0.06, tank, { rx: PI / 2, seg: 9 });
    o.box(0.04, 0.12, 0.05, 0, -0.04, 0.05, '#1d1e22');
    o.cyl(0.018, 0.3, 0, 0.0, -0.3, '#5d646e', { rx: PI / 2, seg: 6 });
    o.cyl(0.03, 0.05, 0, 0.0, -0.46, '#2a2c31', { rx: PI / 2, seg: 7 });
    glow = new Obj().sph(0.016, 0, -0.025, -0.47, '#ff8a2a', { seg: 5 });
    muzzle.set(0, 0, -0.5);
  }
  NOARM = false;
  const base = VMBASE[id] || { s: 1, rx: 0, ry: 0, rz: 0, y: 0 };
  const inner = new T.Group(); g.add(inner);
  if (!noArm) { inner.scale.setScalar(base.s); inner.rotation.set(base.rx, base.ry, base.rz); inner.position.set(0, base.y || 0, base.z || 0); }
  const m = new T.Mesh(objGeo(o), VCMAT);
  inner.add(m);
  if (glow) { const gm = new T.Mesh(objGeo(glow), new T.MeshBasicMaterial({ vertexColors: true })); inner.add(gm); g.userData.glow = gm; }
  // Mündungsfeuer
  const fl = new T.Mesh(new T.PlaneGeometry(0.16, 0.16), new T.MeshBasicMaterial({ map: FX.fire.inst.mesh.material.map, color: '#ffd27a', transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
  fl.position.copy(muzzle); fl.visible = false; inner.add(fl);
  g.userData.flash = fl; g.userData.muzzle = muzzle;
  return g;
}

// ---------- Zustand ----------
const WEP = {
  cur: 0, vm: null, vmScene: null, vmCam: null, swing: null, cool: 0, sw: 0, ammo: {}, reloadT: 0, fireAcc: 0,
  charge: -1, grab: null, skewer: null, flame: false, grenades: [], gMesh: [], held: false, altHeld: false, alt: false,
  slashDir: 0, lastDirs: [[1, -0.35], [-1, -0.25], [0.15, -1], [1, 0.45]], bob: 0, sway: new V3(), skins: {}, flashT: 0, kick: 0, beam: null,
};

function initWeapons(scene) {
  WEP.vmScene = new T.Scene();
  WEP.vmCam = new T.PerspectiveCamera(62, 1, 0.01, 10);
  WEP.vmScene.add(new T.HemisphereLight('#dfe8ff', '#3a3028', 1.4));
  const dl = new T.DirectionalLight('#fff4e0', 1.6); dl.position.set(0.5, 1, 0.6); WEP.vmScene.add(dl);
  WEP.holder = new T.Group(); WEP.vmScene.add(WEP.holder);
  WEP.roll = new T.Group(); WEP.holder.add(WEP.roll);
  WEP.swingG = new T.Group(); WEP.roll.add(WEP.swingG);
  for (const w of WEAPONS) if (w.mag) WEP.ammo[w.id] = w.mag;
  const gg = objGeo(new Obj().sph(0.06, 0, 0, 0, '#4a5a2a', { seg: 7, sy: 1.25 }).box(0.015, 0.06, 0.02, 0.035, 0.06, 0, '#8a9099'));
  for (let i = 0; i < 8; i++) { const m = new T.Mesh(gg, VCMAT); m.visible = false; m.castShadow = true; scene.add(m); WEP.gMesh.push(m); }
  const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.BufferAttribute(new Float32Array(3 * 24), 3));
  WEP.beam = new T.Line(bg, new T.LineBasicMaterial({ color: '#5ff7ff', transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false }));
  WEP.beam.frustumCulled = false; WEP.beam.visible = false; scene.add(WEP.beam);
  selectWeapon(0, true);
}
function weaponDef() { return WEAPONS[WEP.cur]; }
function selectWeapon(i, instant = false) {
  releaseAll();
  WEP.cur = (i + WEAPONS.length) % WEAPONS.length;
  const w = WEAPONS[WEP.cur];
  if (WEP.vm) { WEP.swingG.remove(WEP.vm); WEP.vm.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  WEP.vm = vmBuild(w.id, WEP.skins[w.id] || 'std');
  WEP.swingG.add(WEP.vm);
  WEP.sw = instant ? 0 : 1; WEP.swing = null; WEP.cool = 0.2; WEP.reloadT = 0; WEP.charge = -1;
  if (!instant) sfx.ui();
  gameEvent('weapon', { w });
}
function releaseAll() {
  if (WEP.grab) { removeLink(WEP.grab.link); WEP.grab = null; }
  if (WEP.skewer) { removeLink(WEP.skewer.link); WEP.skewer = null; }
  WEP.flame = false; loopSet('flame', 0); loopSet('grab', 0);
  if (WEP.beam) WEP.beam.visible = false;
}

// ---------- Hilfen ----------
const _wa = new V3(), _wb = new V3(), _wc = new V3(), _wd = new V3(), _wf = new V3(), _wr = new V3(), _wu = new V3();
function camVecs(cam) { cam.getWorldDirection(_wf); _wr.set(1, 0, 0).applyQuaternion(cam.quaternion); _wu.set(0, 1, 0).applyQuaternion(cam.quaternion); }
function muzzleWorld(cam, out) {
  camVecs(cam);
  const m = WEP.vm.userData.muzzle;
  return out.copy(cam.position).addScaledVector(_wr, 0.2 + m.x).addScaledVector(_wu, -0.17 + m.y).addScaledVector(_wf, 0.45 - m.z * 0.8);
}

// ---------- Eingaben (vom Spieler-Code) ----------
// primary(down/up), alt(down/up), dir = Wisch-Richtung [x,y] oder null
function weaponPress(down, dir) {
  WEP.held = down;
  const w = weaponDef();
  if (down) {
    if (w.kind === 'melee' || w.kind === 'blunt') startSwing(dir);
    else if (w.kind === 'throw') { WEP.charge = 0; }
    else if (w.kind === 'nail' || w.kind === 'gun') { WEP.fireAcc = 1; }
    else if (w.kind === 'grab') tryGrab();
  } else {
    if (w.kind === 'throw' && WEP.charge >= 0) { throwGrenade(clamp(WEP.charge / 0.9, 0, 1)); WEP.charge = -1; }
    if (w.kind === 'grab' && WEP.grab) { removeLink(WEP.grab.link); WEP.grab = null; WEP.beam.visible = false; loopSet('grab', 0); }
  }
}
function weaponAlt(down) {
  WEP.altHeld = down;
  if (!down) return;
  const w = weaponDef();
  if (w.id === 'katana') { if (WEP.skewer) flingSkewer(); else startSwing(null, 'stab'); }
  else if (w.id === 'messer') startSwing(null, 'stab');
  else if (w.id === 'hammer') startSwing([0, -1], 'slam');
  else if (w.kind === 'throw') throwGrenade(-1);
  else if (w.kind === 'grab') { if (WEP.grab) throwGrabbed(); else forcePush(); }
  else if (w.kind === 'gun' || w.kind === 'nail') reload();
  else if (w.kind === 'flame') { WEP.flameBurst = 0.35; }
}
function reload() {
  const w = weaponDef(); if (!w.mag || WEP.reloadT > 0 || WEP.ammo[w.id] >= w.mag) return;
  WEP.reloadT = w.reload; sfx.reload();
}

function startSwing(dir, mode = 'slash') {
  const w = weaponDef();
  if (WEP.swing || WEP.cool > 0 || WEP.sw > 0.3) return;
  if (!dir) { dir = WEP.lastDirs[WEP.slashDir % WEP.lastDirs.length]; WEP.slashDir++; }
  const l = Math.hypot(dir[0], dir[1]) || 1;
  const dur = mode === 'stab' ? (w.id === 'messer' ? 0.18 : 0.26) : mode === 'slam' ? 0.65 : w.dur;
  WEP.swing = { t: 0, dur, dir: [dir[0] / l, dir[1] / l], mode, hit: false };
  sfx.whoosh(w.kind === 'blunt' || mode === 'slam');
}

// ---------- Nahkampf: Schnitt-Ebene ----------
function doSlash(cam, w, dir) {
  camVecs(cam);
  const S = _wa.copy(_wr).multiplyScalar(dir[0]).addScaledVector(_wu, dir[1]).normalize();
  const n = _wb.crossVectors(_wf, S).normalize();
  const o = cam.position;
  const cand = [];
  for (const pc of PIECES) {
    if (!pc.alive) continue;
    const c = pieceCenter(pc, _wc);
    const v = _wd.subVectors(c, o), dist = v.length();
    if (dist - pc.rad * 0.6 > w.reach) continue;
    const along = v.dot(_wf);
    if (along < 0.15) continue;
    const dn = v.dot(n);
    if (Math.abs(dn) > pc.rad) continue;
    const vp = v.addScaledVector(n, -dn); const ang = vp.angleTo(_wf);
    if (ang > 1.35) continue;
    cand.push({ pc, dist });
  }
  cand.sort((a, b) => a.dist - b.dist);
  const hitD = new Set(); let cuts = 0, struck = 0;
  const sv = S.clone();
  for (const c of cand) {
    const pc = c.pc;
    if (!pc.alive) continue;
    const owner = pc.owner;
    if (owner && owner.isDummy) {
      const r = cutPiece(pc, n, o, w.power, w.id);
      if (r) { cuts++; hitD.add(owner); addVelocity(r.front, sv.clone().multiplyScalar(1.6)); addVelocity(r.back, sv.clone().multiplyScalar(2.4)); }
      else { hitD.add(owner); impulseAt(pc, pieceCenter(pc, _wc), sv.clone().multiplyScalar(pc.mass * 1.8)); }
      if (!owner.dead) owner.stun(0.6);
      struck++;
    } else if (owner && owner.isProp) {
      impulseAt(pc, pieceCenter(pc, _wc), sv.clone().multiplyScalar(30)); owner.damage(w.power * 12); sfx.thud(_wc); struck++;
    }
    if (struck > 14) break;
  }
  if (!struck) {
    const h = raycastAll(o, _wf, w.reach * 0.9, { skip: () => true });
    if (h && !h.pc) { spawnBlood(h.p, h.n.clone().multiplyScalar(2), 6, 1.5, 1, 2); sfx.clang(h.p, 0.6); }
  }
  if (hitD.size) gameEvent('slash', { n: hitD.size, cuts, by: w.id });
}
function doStab(cam, w) {
  camVecs(cam);
  const h = raycastAll(cam.position, _wf, w.reach);
  if (!h) return;
  if (h.pc && h.pc.owner && h.pc.owner.isDummy) {
    const pc = h.pc, d = pc.owner;
    const thr = h.pOut && h.pOut.distanceTo(h.p) < 0.6 ? h.pOut : null;
    woundAt(pc, h.p, _wf, 0.07, w.id, w.id === 'katana' ? 40 : 32, thr);
    sfx.squish(h.p, 1);
    if (w.id === 'katana') {
      // aufspießen: Dummy hängt an der Klinge
      const L = new Link('grab');
      updateFrame(pc); attach(L.A, pc, w2l(pc, h.p, new V3()));
      L.k = 0.35; L.B.w.copy(h.p);
      addLink(L);
      WEP.skewer = { link: L, d, dist: Math.max(0.9, h.t) };
      d.setDown(999); d.grabbed = 1;
      gameEvent('skewer', { d });
    } else {
      impulseAt(pc, h.p, _wf.clone().multiplyScalar(18));
      if (!d.dead) d.stun(0.4);
    }
  } else if (h.pc && h.pc.owner && h.pc.owner.isProp) { h.pc.owner.damage(20); impulseAt(h.pc, h.p, _wf.clone().multiplyScalar(40)); sfx.thud(h.p); }
  else { spawnBlood(h.p, h.n.clone().multiplyScalar(2), 5, 1, 1, 2); sfx.clang(h.p, 0.5); }
}
function flingSkewer() {
  if (!WEP.skewer) return;
  const s = WEP.skewer; const d = s.d;
  removeLink(s.link); WEP.skewer = null;
  camVecs(WEP.cam);
  const v = _wf.clone().multiplyScalar(9).add(new V3(0, 3, 0));
  for (const pc of d.pieces) if (pc.alive && pc.group === s.link.A.pc?.group) addVelocity(pc, v);
  for (const pc of d.pieces) if (pc.alive) addVelocity(pc, v.clone().multiplyScalar(0.6));
  if (!d.dead) d.setDown(3);
  d.grabbed = 0;
  sfx.whoosh(1);
}
function doHammer(cam, w, slam) {
  camVecs(cam);
  if (slam) {
    const h = raycastAll(cam.position, _wf, 3.2);
    const p = h ? h.p : cam.position.clone().addScaledVector(_wf, 2).setY(0);
    const P = p.clone(); P.y = Math.max(0.05, P.y);
    blastAt(P, 2.3, 9, 'hammer', true);
    for (const pc of PIECES.slice()) { if (!pc.alive || !pc.owner?.isDummy) continue; const c = pieceCenter(pc, _wc); if (c.distanceTo(P) < 0.45 && c.y < 0.5) explodePiece(pc, _u, 'hammer', 1); }
    spawnSmoke(P, 6, 1, 0.35, 0.6); sfx.thud(P, 2); sfx.crack(P);
    addDecal(_wd.set(P.x, 0.004, P.z), _u, 1.2, 1);
    gameEvent('shake', { a: 0.5 });
    return;
  }
  // bestes Ziel im Kegel
  let best = null, bd = 1e9;
  for (const pc of PIECES) {
    if (!pc.alive) continue;
    const c = pieceCenter(pc, _wc), v = _wd.subVectors(c, cam.position), dist = v.length();
    if (dist - pc.rad * 0.5 > w.reach) continue;
    const ang = v.angleTo(_wf); if (ang > 0.45) continue;
    const score = dist + ang * 2;
    if (score < bd) { bd = score; best = pc; }
  }
  if (!best) { const h = raycastAll(cam.position, _wf, w.reach); if (h && !h.pc) { sfx.clang(h.p, 1); spawnBlood(h.p, h.n, 8, 2, 1, 2); } return; }
  const pc = best, d = pc.owner, c = pieceCenter(pc, new V3());
  const J = _wf.clone().multiplyScalar(14).add(new V3(0, 4, 0));
  if (d && d.isDummy) {
    if (pc.anat === 2) { explodePiece(pc, _wf, 'hammer', 1.4); gameEvent('headsmash', { d }); }
    else {
      woundAt(pc, c, _wf, 0.1, 'hammer', 40);
      if (pc.alive && pc.anat >= 3 && Math.random() < 0.5) dismember(pc);
      sfx.crack(c); sfx.thud(c, 1.4);
      for (const q of d.pieces) if (q.alive && q.group === pc.group) addVelocity(q, J.clone().multiplyScalar(pc === q ? 0.9 : 0.55));
      if (!d.dead) d.setDown(RR(2.5, 3.5));
      if (BLOOD_ON) { const hd = d.part(2); if (hd) spawnBlood(pieceCenter(hd, _wd), _wf.clone().multiplyScalar(2).setY(1), 12, 1, 1, 0); }
    }
  } else if (d && d.isProp) { addVelocity(pc, J); d.damage(50); sfx.thud(c, 1.4); sfx.crack(c); }
}

// ---------- Schießen ----------
function fireBullet(cam, w) {
  camVecs(cam);
  const dir = _wa.copy(_wf).addScaledVector(_wr, RR(-w.spread, w.spread)).addScaledVector(_wu, RR(-w.spread, w.spread)).normalize();
  const mz = muzzleWorld(cam, new V3());
  const h = raycastAll(cam.position, dir, 120);
  const end = h ? h.p : cam.position.clone().addScaledVector(dir, 120);
  if (w.kind === 'gun') { addTracer(mz, end); sfx.shot(mz, 0); }
  else sfx.nail(mz);
  WEP.flashT = 0.05; WEP.kick = Math.min(1, WEP.kick + (w.kind === 'gun' ? 0.35 : 0.5));
  gameEvent('recoil', { a: w.kind === 'gun' ? 0.006 : 0.012 });
  if (!h) return;
  if (h.pc) {
    const pc = h.pc, owner = pc.owner;
    if (owner && owner.isDummy) {
      const thr = h.pOut && h.pOut.distanceTo(h.p) < 0.5 ? h.pOut : null;
      const head = pc.anat === 2;
      if (w.kind === 'nail') nailHit(pc, h, dir, w);
      else {
        woundAt(pc, h.p, dir, 0.05, w.id, w.dmg, thr);
        impulseAt(pc, h.p, dir.clone().multiplyScalar(head ? 7 : 5));
        if (!owner.dead) owner.stun(0.25);
        if (head) gameEvent('headshot', { d: owner, by: w.id });
        if (thr && BLOOD_ON) { // Blut an die Wand dahinter
          spawnBlood(thr, dir.clone().multiplyScalar(7), 6, 0.5, 1, 0);
        }
      }
    } else if (owner && owner.isProp) {
      owner.damage(w.dmg); impulseAt(pc, h.p, dir.clone().multiplyScalar(6)); sfx.thud(h.p, 0.6);
      if (w.kind === 'nail') addNail(pc, h.p, dir);
    }
  } else {
    if (w.kind === 'nail') { addNail(null, h.p.clone().addScaledVector(h.n, 0.01), dir); sfx.ping(h.p); }
    else { spawnBlood(h.p, h.n.clone().multiplyScalar(2.5), 5, 1.2, 1, 2); addDecal(h.p, h.n, 0.07, 2); if (Math.random() < 0.3) sfx.ping(h.p); }
  }
}
function nailHit(pc, h, dir, w) {
  const d = pc.owner;
  woundAt(pc, h.p, dir, 0.035, 'nagler', w.dmg, null);
  const nail = addNail(pc, h.p, dir);
  // dahinter etwas? Dann festnageln
  const start = (h.pOut || h.p).clone().addScaledVector(dir, 0.005);
  const h2 = raycastAll(start, dir, 1.25, { skip: (q) => q === pc });
  if (h2) {
    const L = new Link('nail');
    updateFrame(pc);
    const lp = w2l(pc, h.pOut ? h.pOut.clone().lerp(h.p, 0.5) : h.p, new V3());
    attach(L.A, pc, lp);
    if (h2.pc) { updateFrame(h2.pc); attach(L.B, h2.pc, w2l(h2.pc, h2.p, new V3())); }
    else L.B.w.copy(h2.p);
    L.k = 0.85; L.breakAt = 1.2; L.rest = h2.pc ? 0.02 : 0;
    addLink(L);
    pc.pinned = true;
    addNail(h2.pc || null, h2.p, dir);
    sfx.ping(h2.p);
    if (!h2.pc) { d.pinned++; if (!d.dead && d.pinned === 1) d.setDown(RR(1, 2)); gameEvent('nailed', { d, wall: !!(h2.obb || h2.n.y < 0.5) }); }
    else gameEvent('nailed2', { d });
  } else impulseAt(pc, h.p, dir.clone().multiplyScalar(4));
}

// ---------- Granaten ----------
function throwGrenade(power) {
  const cam = WEP.cam; camVecs(cam);
  if (WEP.grenades.length >= 8) return;
  const roll = power < 0;
  const sp = roll ? 4 : 6 + power * 11;
  const v = _wf.clone().multiplyScalar(sp).addScaledVector(_wu, roll ? 0.5 : 2);
  const p = cam.position.clone().addScaledVector(_wf, 0.5).addScaledVector(_wr, 0.15).addScaledVector(_wu, -0.1);
  WEP.grenades.push({ p, v, t: 0, fuse: 2.3, spin: new V3(RR(-8, 8), RR(-8, 8), RR(-8, 8)), rot: new T.Euler(), beep: 0 });
  WEP.swing = { t: 0, dur: 0.3, dir: [0, 1], mode: 'throw', hit: true };
  sfx.whoosh();
}
function updGrenades(dt) {
  const G = WEP.grenades;
  dt = WEP.wdt != null ? WEP.wdt : dt;
  for (let i = G.length - 1; i >= 0; i--) {
    const g = G[i]; g.t += dt;
    g.v.y -= PHYS.g * PHYS.gScale * dt; g.p.addScaledVector(g.v, dt);
    g.rot.x += g.spin.x * dt; g.rot.y += g.spin.y * dt; g.rot.z += g.spin.z * dt;
    if (g.p.y < 0.06) { g.p.y = 0.06; if (g.v.y < -1.5) sfx.clang(g.p, 0.4); g.v.y *= -0.35; g.v.x *= 0.7; g.v.z *= 0.7; g.spin.multiplyScalar(0.7); }
    for (const b of OBBS) { if (b.ghost) continue; const d = sphereOBB(g.p, 0.07, b); if (d > 0) { g.p.addScaledVector(_cn, d); const vn = g.v.dot(_cn); if (vn < 0) { g.v.addScaledVector(_cn, -1.4 * vn); g.v.multiplyScalar(0.75); if (vn < -2) sfx.clang(g.p, 0.4); } } }
    for (const pc of PIECES) { if (!pc.alive) continue; const c = pieceCenter(pc, _wc); const dd = c.distanceTo(g.p); if (dd < 0.18 + pc.rad * 0.5) { const nrm = _wd.subVectors(g.p, c).normalize(); const vn = g.v.dot(nrm); if (vn < 0) { g.v.addScaledVector(nrm, -1.3 * vn); g.v.multiplyScalar(0.6); } } }
    g.beep -= dt;
    if (g.beep <= 0) { g.beep = g.fuse - g.t < 0.8 ? 0.12 : 0.4; sfx.beep(g.p); }
    if (g.t > g.fuse) { G.splice(i, 1); explosion(g.p.clone().setY(Math.max(0.2, g.p.y)), 5.5, 24, 'granate'); }
  }
  for (let i = 0; i < WEP.gMesh.length; i++) {
    const m = WEP.gMesh[i], g = G[i];
    m.visible = !!g; if (g) { m.position.copy(g.p); m.rotation.copy(g.rot); }
  }
}

// ---------- Greifer ----------
function tryGrab() {
  const cam = WEP.cam; camVecs(cam);
  if (WEP.grab) return;
  // großzügig zielen: Strahl, sonst Kegel
  let h = raycastAll(cam.position, _wf, 22);
  let pc = h && h.pc ? h.pc : null, wp = h && h.pc ? h.p : null;
  if (!pc) {
    let bd = 1e9;
    for (const q of PIECES) { if (!q.alive) continue; const c = pieceCenter(q, _wc), v = _wd.subVectors(c, cam.position), dist = v.length(); if (dist > 22) continue; const ang = v.angleTo(_wf); if (ang > 0.12) continue; if (dist + ang * 20 < bd) { bd = dist + ang * 20; pc = q; wp = c.clone(); } }
  }
  if (!pc) { sfx.empty(); return; }
  const L = new Link('grab');
  updateFrame(pc); attach(L.A, pc, w2l(pc, wp, new V3()));
  L.k = 0.22; L.B.w.copy(wp); addLink(L);
  WEP.grab = { link: L, pc, dist: clamp(cam.position.distanceTo(wp), 2.2, 5) };
  if (pc.owner && pc.owner.isDummy && !pc.owner.dead) { pc.owner.setDown(999); pc.owner.grabbed = 1; sfx.scream(wp, pc.owner.voice * 1.2, 0.8); }
  sfx.ui();
}
function throwGrabbed() {
  const g = WEP.grab; if (!g) return;
  camVecs(WEP.cam);
  const v = _wf.clone().multiplyScalar(17).add(new V3(0, 2.5, 0));
  const grp = g.pc.group;
  removeLink(g.link); WEP.grab = null; WEP.beam.visible = false; loopSet('grab', 0);
  for (const pc of PIECES) if (pc.alive && pc.group === grp) setVelocity(pc, v);
  if (g.pc.owner && g.pc.owner.isDummy) { g.pc.owner.setDown(3.5); g.pc.owner.grabbed = 0; gameEvent('throw', { d: g.pc.owner }); }
  sfx.whoosh(1);
}
function forcePush() {
  const cam = WEP.cam; camVecs(cam);
  for (const pc of PIECES) {
    if (!pc.alive) continue;
    const c = pieceCenter(pc, _wc), v = _wd.subVectors(c, cam.position), dist = v.length();
    if (dist > 7) continue; if (v.angleTo(_wf) > 0.5) continue;
    const f = 1 - dist / 7;
    addVelocity(pc, _wa.copy(_wf).multiplyScalar(14 * f).add(_wb.set(0, 3 * f, 0)));
    if (pc.owner && pc.owner.isDummy) pc.owner.setDown(2.5);
  }
  sfx.whoosh(1); WEP.kick = 1;
  for (let i = 0; i < 20; i++) addTracer(muzzleWorld(cam, _wa), _wb.copy(cam.position).addScaledVector(_wf, 6).addScaledVector(_wr, RR(-2, 2)).addScaledVector(_wu, RR(-1.5, 1.5)), [0.4, 0.95, 1], 0.2);
}

// ---------- Flammenwerfer ----------
function updFlame(cam, dt, on) {
  if (!on) { if (WEP.flame) { WEP.flame = false; loopSet('flame', 0); } return; }
  WEP.flame = true; loopSet('flame', 0.55);
  camVecs(cam);
  const mz = muzzleWorld(cam, _wa);
  const burst = WEP.flameBurst > 0 ? 1.8 : 1;
  const n = Math.ceil(dt * 70 * burst);
  for (let i = 0; i < n; i++) {
    const v = _wb.copy(_wf).multiplyScalar(RR(8, 11) * burst).addScaledVector(_wr, RR(-0.9, 0.9)).addScaledVector(_wu, RR(-0.6, 0.9));
    spawnFire(_wc.copy(mz).addScaledVector(v, RR(0, 0.02)), v, 1, RR(0.7, 1.2) * burst, RR(0.45, 0.65), 0);
  }
  const range = 6.5 * burst;
  for (const pc of PIECES) {
    if (!pc.alive) continue;
    const c = pieceCenter(pc, _wc), v = _wd.subVectors(c, cam.position), dist = v.length();
    if (dist > range + pc.rad) continue;
    if (v.angleTo(_wf) > 0.2 + pc.rad / Math.max(1, dist)) continue;
    if (Math.random() < dt * 8) ignite(pc, 6);
    if (pc.owner && pc.owner.isDummy && !pc.owner.dead) pc.owner.hurt(dt * 10, 'flammen');
    if (pc.owner && pc.owner.isProp && Math.random() < dt * 3) { pc.owner.onIgnite(); ignite(pc, 5); }
  }
  // Boden versengen
  if (Math.random() < dt * 6) {
    const h = raycastAll(cam.position, _wf, range);
    if (h && !h.pc) addDecal(h.p, h.n, RR(0.4, 0.8), 1);
  }
}

// ---------- pro Frame ----------
function updWeapons(dt, cam, player, input) {
  WEP.cam = cam;
  const w = weaponDef();
  if (WEP.cool > 0) WEP.cool -= dt;
  if (WEP.sw > 0) WEP.sw = Math.max(0, WEP.sw - dt * 4);
  if (WEP.flashT > 0) WEP.flashT -= dt;
  if (WEP.flameBurst > 0) WEP.flameBurst -= dt;
  WEP.kick = Math.max(0, WEP.kick - dt * 6);
  // Nachladen
  if (WEP.reloadT > 0) { WEP.reloadT -= dt; if (WEP.reloadT <= 0) WEP.ammo[w.id] = w.mag; }
  // Dauerfeuer
  if ((w.kind === 'gun' || w.kind === 'nail') && WEP.held && WEP.reloadT <= 0 && WEP.sw <= 0) {
    WEP.fireAcc += dt * w.rate;
    while (WEP.fireAcc >= 1) {
      WEP.fireAcc -= 1;
      if (!player.opt.infAmmo && WEP.ammo[w.id] <= 0) { sfx.empty(); reload(); WEP.fireAcc = 0; break; }
      if (!player.opt.infAmmo) WEP.ammo[w.id]--;
      fireBullet(cam, w);
      if (w.kind === 'nail' && !WEP.held) break;
    }
  } else if (w.kind === 'gun' || w.kind === 'nail') WEP.fireAcc = Math.min(WEP.fireAcc, 1);
  // Granate aufladen
  if (WEP.charge >= 0) WEP.charge += dt;
  // Schwung
  if (WEP.swing) {
    const s = WEP.swing; s.t += dt;
    const k = s.t / s.dur;
    if (!s.hit && k >= (s.mode === 'slam' ? 0.55 : 0.4)) {
      s.hit = true;
      if (w.kind === 'melee') { if (s.mode === 'stab') doStab(cam, w); else doSlash(cam, w, s.dir); }
      else if (w.kind === 'blunt') doHammer(cam, w, s.mode === 'slam');
    }
    if (k >= 1) { WEP.swing = null; WEP.cool = w.cool || 0.1; }
  }
  // aufgespießt: Dummy hängt vor der Klinge
  if (WEP.skewer) {
    camVecs(cam);
    const s = WEP.skewer;
    if (!s.link.A.pc || !s.link.A.pc.alive || s.link.dead) { WEP.skewer = null; }
    else { s.link.B.w.copy(cam.position).addScaledVector(_wf, 1.25).addScaledVector(_wu, -0.25); s.d.grabbed = 0.3; if (BLOOD_ON && Math.random() < dt * 20) spawnBlood(epPos(s.link.A, _wa), _wb.set(0, -1, 0), 1, 0.3, 1, 0); }
  }
  // Greifer
  if (WEP.grab) {
    camVecs(cam);
    const g = WEP.grab;
    if (!g.pc.alive || g.link.dead) { WEP.grab = null; WEP.beam.visible = false; loopSet('grab', 0); }
    else {
      g.link.B.w.copy(cam.position).addScaledVector(_wf, g.dist);
      if (g.pc.owner && g.pc.owner.isDummy) g.pc.owner.grabbed = 0.3;
      loopSet('grab', 0.35);
      const a = muzzleWorld(cam, _wa), b = epPos(g.link.A, _wb);
      const pos = WEP.beam.geometry.attributes.position;
      for (let i = 0; i < 24; i++) {
        const t = i / 23, wob = Math.sin(t * PI) * 0.05;
        pos.setXYZ(i, lerp(a.x, b.x, t) + Math.sin(PHYS.time * 40 + i) * wob, lerp(a.y, b.y, t) + Math.cos(PHYS.time * 33 + i) * wob, lerp(a.z, b.z, t));
      }
      pos.needsUpdate = true; WEP.beam.visible = true;
    }
  }
  updFlame(cam, dt, w.kind === 'flame' && (WEP.held || WEP.flameBurst > 0));
  updGrenades(dt);
  updViewmodel(dt, cam, player);
}

// ---------- Viewmodel bewegen ----------
function updViewmodel(dt, cam, player) {
  const w = weaponDef();
  WEP.vmCam.aspect = cam.aspect; WEP.vmCam.updateProjectionMatrix();
  const sp = player.speedH;
  WEP.bob += dt * (sp > 0.5 && player.onGround ? sp * 1.6 : 0);
  const bx = Math.sin(WEP.bob) * 0.012 * Math.min(1, sp / 4), by = Math.abs(Math.cos(WEP.bob)) * 0.012 * Math.min(1, sp / 4);
  WEP.sway.x = damp(WEP.sway.x, clamp(-player.lookDX * 0.0012, -0.05, 0.05), 10, dt);
  WEP.sway.y = damp(WEP.sway.y, clamp(player.lookDY * 0.0012, -0.05, 0.05), 10, dt);
  const portrait = cam.aspect < 0.8;
  const H = WEP.holder;
  H.position.set((portrait ? 0.14 : 0.21) + bx + WEP.sway.x, -0.19 - by + WEP.sway.y - WEP.sw * 0.4, -0.44 + WEP.kick * 0.06);
  H.rotation.set(WEP.kick * 0.12, 0, 0);
  // Schwung-Animation
  const s = WEP.swing;
  const R = WEP.roll, S = WEP.swingG;
  R.rotation.set(0, 0, 0); S.rotation.set(0, 0, 0); S.position.set(0, 0, 0);
  const isMelee = w.kind === 'melee' || w.kind === 'blunt';
  if (isMelee) { S.rotation.x = 0.15; S.rotation.y = 0.12; }
  if (s) {
    const k = s.t / s.dur;
    if (s.mode === 'stab') {
      const f = k < 0.35 ? k / 0.35 : 1 - (k - 0.35) / 0.65;
      S.position.set(-0.1 * f, 0.04 * f, -0.38 * f); S.rotation.set(0, 0, 0);
    } else if (s.mode === 'throw') {
      const f = Math.sin(k * PI); S.position.set(0, 0.15 * f, -0.2 * f); S.rotation.x = -1.2 * f;
    } else {
      const ang = Math.atan2(s.dir[1], s.dir[0]);
      R.rotation.z = ang;
      const e = k < 0.15 ? -k / 0.15 * 0.25 : k < 0.6 ? smooth((k - 0.15) / 0.45) : 1;
      const sweep = lerp(1.5, -1.6, e);
      S.rotation.set(0.1, sweep, 0);
      S.position.set(-0.12, 0.05, -0.05 + Math.sin(e * PI) * -0.15);
      if (s.mode === 'slam') { R.rotation.z = -PI / 2; }
    }
  } else if (WEP.reloadT > 0) {
    const k = 1 - WEP.reloadT / w.reload; S.rotation.x = -Math.sin(k * PI) * 0.8; S.position.y = -Math.sin(k * PI) * 0.12;
  } else if (WEP.charge >= 0) {
    const k = Math.min(1, WEP.charge / 0.9); S.position.set(0.05 * k, 0.08 * k, 0.15 * k); S.rotation.x = 0.6 * k;
  } else if (WEP.skewer) { S.rotation.x = 0.35; S.position.set(-0.15, 0.05, -0.1); }
  const fl = WEP.vm.userData.flash;
  if (fl) { fl.visible = WEP.flashT > 0 && (w.kind === 'gun'); fl.rotation.z = Math.random() * TAU; fl.scale.setScalar(RR(0.8, 1.3)); fl.lookAt(WEP.vmCam.position); }
  const gl = WEP.vm.userData.glow;
  if (gl) { const s2 = w.kind === 'flame' ? (WEP.flame ? 1.6 : 1 + Math.sin(PHYS.time * 20) * 0.15) : (WEP.grab ? 1.5 : 1 + Math.sin(PHYS.time * 6) * 0.1); gl.scale.setScalar(s2); }
}
