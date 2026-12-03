// ============================================================
//  juice.js – Treffer-Gefühl: Schnitt-Spuren, Hitstop, Zeitlupe,
//  Kamera-Wackeln, Treffer-Marker, Hülsen, Einschlag-Blitze
// ============================================================
const JU = { trauma: 0, stop: 0, slow: 0, slowK: 1, slowCool: 0, trails: [], shells: null, flashes: [], hm: null, hmT: 0, kick: new V3(), noiseT: 0 };

function initJuice(scene) {
  // Schnitt-Spuren: Bögen in der Welt (genau da, wo geschnitten wird)
  const SEG = 18;
  for (let i = 0; i < 4; i++) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array((SEG + 1) * 2 * 3), 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('color', new T.BufferAttribute(new Float32Array((SEG + 1) * 2 * 3), 3).setUsage(T.DynamicDrawUsage));
    const idx = [];
    for (let k = 0; k < SEG; k++) { const a = k * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, b, c, b, d, c); }
    g.setIndex(idx);
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 4; scene.add(m);
    JU.trails.push({ m, on: false, seg: SEG });
  }
  // Hülsen
  const so = new Obj().cyl(0.007, 0.028, 0, 0, 0, '#d9a93a', { seg: 5 });
  JU.shells = { inst: new Inst(objGeo(so), VCMAT, 80, scene), a: [] };
  JU.shells.inst.mesh.castShadow = false;
  // Einschlag-Blitze (wenige Sprites)
  const fm = FX.fire.inst.mesh.material.map;
  for (let i = 0; i < 6; i++) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: fm, color: '#fff', transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: false, fog: false }));
    s.visible = false; s.renderOrder = 6; scene.add(s); JU.flashes.push({ s, t: 0, life: 0.1, size: 1 });
  }
  JU.hm = document.getElementById('hitm');
}

// ---------- Wackeln / Hitstop / Zeitlupe ----------
function shake(a) { JU.trauma = Math.min(1, JU.trauma + a); }
function hitStop(t) { JU.stop = Math.max(JU.stop, t); }
function slowMo(t, k = 0.25) {
  if (JU.slowCool > 0 && t < 0.6) return;
  JU.slow = Math.max(JU.slow, t); JU.slowK = k; JU.slowCool = 2.5;
}
// Zeit-Faktor für die Welt (Waffen-Hand läuft normal weiter)
function juiceTime(dt) {
  if (JU.slowCool > 0) JU.slowCool -= dt;
  let k = 1;
  if (JU.stop > 0) { JU.stop -= dt; k = 0.04; }
  else if (JU.slow > 0) { JU.slow -= dt; k = lerp(1, JU.slowK, clamp(JU.slow / 0.15, 0, 1)); }
  return k;
}
function applyShake(cam, dt) {
  JU.trauma = Math.max(0, JU.trauma - dt * 1.6);
  JU.noiseT += dt * 38;
  const s = JU.trauma * JU.trauma;
  if (s > 0.0005) {
    const n = JU.noiseT;
    cam.rotation.x += (Math.sin(n * 1.1) + Math.sin(n * 2.3 + 1)) * 0.5 * 0.05 * s;
    cam.rotation.y += (Math.sin(n * 1.3 + 2) + Math.sin(n * 2.9)) * 0.5 * 0.05 * s;
    cam.rotation.z += Math.sin(n * 1.7 + 4) * 0.06 * s;
    cam.position.x += Math.sin(n * 2.1) * 0.05 * s; cam.position.y += Math.sin(n * 2.7 + 3) * 0.05 * s;
    cam.updateMatrixWorld();
  }
}

// ---------- Treffer-Marker am Fadenkreuz ----------
function hitMarker(kind = 0) {
  if (!JU.hm) return;
  JU.hm.className = 'show' + (kind === 2 ? ' kill' : kind === 1 ? ' head' : '');
  JU.hmT = kind === 2 ? 0.32 : 0.16;
  void JU.hm.offsetWidth;
}

// ---------- Schnitt-Spur ----------
// o = Kamera, F = Blickrichtung, S = Schwung-Richtung (beides Welt, normiert)
function addSlashTrail(o, F, S, reach, col, dur, opt = {}) {
  let tr = JU.trails.find(t => !t.on) || JU.trails[0];
  tr.on = true; tr.t = 0; tr.dur = dur; tr.o = o.clone(); tr.F = F.clone(); tr.S = S.clone();
  tr.r0 = opt.r0 || 0.55; tr.r1 = reach; tr.col = col; tr.A = opt.arc || 1.15; tr.w = opt.width || 0.16;
  tr.N = new V3().crossVectors(F, S).normalize();
  tr.delay = opt.delay || 0; tr.down = opt.down || 0; tr.spin = opt.spin || 0;
  tr.m.visible = true;
  return tr;
}
function updTrails(dt) {
  for (const tr of JU.trails) {
    if (!tr.on) continue;
    tr.t += dt;
    const k = (tr.t - tr.delay) / tr.dur;
    if (k > 2.2) { tr.on = false; tr.m.visible = false; continue; }
    const pos = tr.m.geometry.attributes.position, col = tr.m.geometry.attributes.color;
    const A = tr.spin ? PI : tr.A;
    const head = lerp(-A, A, smooth(clamp(k, 0, 1)));
    const fade = k < 1 ? 1 : Math.max(0, 1 - (k - 1) / 1.2);
    for (let i = 0; i <= tr.seg; i++) {
      const a = lerp(-A, A, i / tr.seg);
      const ca = Math.cos(a), sa = Math.sin(a);
      const dx = tr.F.x * ca + tr.S.x * sa, dy = tr.F.y * ca + tr.S.y * sa - tr.down, dz = tr.F.z * ca + tr.S.z * sa;
      const behind = head - a;
      let I = behind < 0 ? 0 : Math.exp(-behind * 1.6) * fade;
      if (k < 0) I = 0;
      // Band quer zur Schlag-Ebene (sonst sieht man es nur als Strich)
      const o = tr.o, r = tr.r1 * 0.8, N = tr.N;
      const w = tr.w * (0.35 + 0.65 * Math.min(1, I * 1.4)) * (tr.spin ? 1.6 : 1);
      const px = o.x + dx * r, py = o.y + dy * r, pz = o.z + dz * r;
      const ux = N.x + dx * 0.35, uy = N.y + dy * 0.35, uz = N.z + dz * 0.35;
      pos.setXYZ(i * 2, px - ux * w, py - uy * w, pz - uz * w);
      pos.setXYZ(i * 2 + 1, px + ux * w, py + uy * w, pz + uz * w);
      col.setXYZ(i * 2, tr.col[0] * I * 0.9, tr.col[1] * I * 0.9, tr.col[2] * I * 0.9);
      col.setXYZ(i * 2 + 1, tr.col[0] * I * 0.9, tr.col[1] * I * 0.9, tr.col[2] * I * 0.9);
    }
    pos.needsUpdate = true; col.needsUpdate = true;
  }
}

// ---------- Hülsen ----------
function ejectShell(p, v, big = 1) {
  const A = JU.shells.a; if (A.length >= 80) A.shift();
  A.push({ p: p.clone(), v: v.clone(), r: new V3(RR(0, 6), RR(0, 6), RR(0, 6)), w: new V3(RR(-20, 20), RR(-20, 20), RR(-20, 20)), t: 0, s: big, rest: false, snd: 0 });
}
function updShells(dt) {
  const A = JU.shells.a, I = JU.shells.inst;
  let n = 0;
  for (let i = A.length - 1; i >= 0; i--) { if ((A[i].t += dt) > 14) A.splice(i, 1); }
  for (const s of A) {
    if (!s.rest) {
      s.v.y -= 9.81 * dt; s.p.addScaledVector(s.v, dt); s.r.addScaledVector(s.w, dt);
      if (s.p.y < 0.008) {
        s.p.y = 0.008;
        if (s.v.y < -0.8) { if (s.snd++ < 2) sfx.tink(s.p); s.v.y *= -0.4; s.v.x *= 0.6; s.v.z *= 0.6; s.w.multiplyScalar(0.5); }
        else { s.v.set(0, 0, 0); s.rest = true; s.r.x = PI / 2; }
      }
    }
    _q.setFromEuler(_e.set(s.r.x, s.r.y, s.r.z)); _s.setScalar(s.s);
    _m.compose(s.p, _q, _s); I.set(n++, _m);
  }
  I.done(n);
}
function clearShells() { JU.shells.a.length = 0; JU.shells.inst.done(0); }

// ---------- Einschlag-Blitz ----------
function impactFlash(p, color = '#ffffff', size = 0.35, life = 0.07) {
  let f = JU.flashes.find(x => !x.s.visible) || JU.flashes.reduce((a, b) => (a.t / a.life > b.t / b.life ? a : b));
  f.s.visible = true; f.s.position.copy(p); f.s.material.color.set(color); f.t = 0; f.life = life; f.size = size;
}
function updFlashes(dt) {
  for (const f of JU.flashes) {
    if (!f.s.visible) continue;
    f.t += dt; const k = f.t / f.life;
    if (k >= 1) { f.s.visible = false; continue; }
    f.s.scale.setScalar(f.size * (0.6 + k * 0.8)); f.s.material.opacity = 1 - k;
  }
}

function updJuice(dt, wdt) {
  updTrails(dt);
  updShells(wdt);
  updFlashes(dt);
  if (JU.hmT > 0) { JU.hmT -= dt; if (JU.hmT <= 0 && JU.hm) JU.hm.className = ''; }
}
