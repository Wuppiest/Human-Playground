// ============================================================
//  world.js – Crashtest-Halle 3: Halle, Gefahren, Requisiten, Pult
// ============================================================
const WORLD = {
  bounds: { x0: -22, x1: 22, z0: -15, z1: 15 }, H: 9,
  press: null, shred: null, spikes: null, pult: new V3(-5, 0, 11.6), props: [], crush: [], glow: null,
  spawn: new V3(0, 0, 9), spawnYaw: PI,
};

function addBox(acc, x, y, z, w, h, d, col, opt = {}) {
  const o = new Obj().box(w, h, d, x, y, z, col, { ry: opt.ry || 0, rx: opt.rx || 0, rz: opt.rz || 0, jit: opt.jit != null ? opt.jit : 0.05 });
  acc.addObj(o);
  if (opt.coll !== false) { const b = new OBB(x, y, z, w / 2, h / 2, d / 2, opt.ry || 0, opt.rx || 0, opt.rz || 0); if (opt.tag) b.tag = opt.tag; if (opt.solid === false) b.solid = false; OBBS.push(b); return b; }
  return null;
}

function buildWorld(scene) {
  const B = WORLD.bounds, H = WORLD.H;
  const W = B.x1 - B.x0, D = B.z1 - B.z0;
  const acc = new MeshAcc(), glow = new MeshAcc(), floor = new MeshAcc();
  rng = mulberry32(31);
  // ---- Boden: Betonplatten ----
  const tile = 2;
  for (let x = B.x0; x < B.x1; x += tile) for (let z = B.z0; z < B.z1; z += tile) {
    const k = 0.9 + rng() * 0.12;
    const c = new T.Color(0.34 * k, 0.35 * k, 0.37 * k);
    floor.quad(new V3(x, 0, z), new V3(x + tile, 0, z), new V3(x + tile, 0, z + tile), new V3(x, 0, z + tile), c, 0, new V3(0, 1, 0));
  }
  const fl = (x0, z0, x1, z1, col, y = 0.006) => floor.quad(new V3(x0, y, z0), new V3(x1, y, z0), new V3(x1, y, z1), new V3(x0, y, z1), COL(col), 0, new V3(0, 1, 0));
  // Crash-Bahn (Mitte)
  fl(-18, -1.6, 17, 1.6, '#2b2d33', 0.004);
  for (let x = -18; x < 17; x += 1.2) { fl(x, -1.6, x + 0.6, -1.45, '#e8c22c'); fl(x, 1.45, x + 0.6, 1.6, '#e8c22c'); }
  fl(-18, -0.45, 17, -0.35, '#8a9099', 0.008); fl(-18, 0.35, 17, 0.45, '#8a9099', 0.008);
  // gelbe Sicherheitslinien
  const ring = (x0, z0, x1, z1) => { fl(x0, z0, x1, z0 + 0.12, '#e8c22c'); fl(x0, z1 - 0.12, x1, z1, '#e8c22c'); fl(x0, z0, x0 + 0.12, z1, '#e8c22c'); fl(x1 - 0.12, z0, x1, z1, '#e8c22c'); };
  ring(11, -12, 17, -6); ring(-17, 5, -11, 11); ring(-8, 9.5, -2, 14);
  // Warnstreifen vor der Spießwand
  for (let x = -14; x < -6; x += 0.8) floor.quad(new V3(x, 0.007, -14.2), new V3(x + 0.4, 0.007, -14.2), new V3(x + 0.8, 0.007, -13.2), new V3(x + 0.4, 0.007, -13.2), COL('#e8c22c'), 0, new V3(0, 1, 0));
  const floorMesh = floor.build(VCMAT); floorMesh.receiveShadow = true; scene.add(floorMesh);

  // ---- Wände (Wellblech) ----
  const wallCol = new T.Color('#5d6470'), wallDark = new T.Color('#454b56'), trim = new T.Color('#2d3139');
  const wall = (x0, z0, x1, z1, nx, nz) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 0.6);
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      const ax = lerp(x0, x1, t0), az = lerp(z0, z1, t0), bx = lerp(x0, x1, t1), bz = lerp(z0, z1, t1);
      const c = i % 2 ? wallCol : wallDark;
      acc.quad(new V3(ax, 0, az), new V3(bx, 0, bz), new V3(bx, H, bz), new V3(ax, H, az), c, 0.04, new V3(nx, 0, nz));
    }
    // Sockel
    acc.quad(new V3(x0 + nx * 0.02, 0, z0 + nz * 0.02), new V3(x1 + nx * 0.02, 0, z1 + nz * 0.02), new V3(x1 + nx * 0.02, 1.1, z1 + nz * 0.02), new V3(x0 + nx * 0.02, 1.1, z0 + nz * 0.02), trim, 0, new V3(nx, 0, nz));
    // Fensterband (leuchtet)
    for (let i = 0; i < len / 3.2; i++) {
      const t = (i + 0.5) / (len / 3.2);
      const cx = lerp(x0, x1, t), cz = lerp(z0, z1, t), ux = (x1 - x0) / len, uz = (z1 - z0) / len;
      const a = new V3(cx - ux * 1.2 + nx * 0.03, 6.4, cz - uz * 1.2 + nz * 0.03), b = new V3(cx + ux * 1.2 + nx * 0.03, 6.4, cz + uz * 1.2 + nz * 0.03);
      glow.quad(a, b, b.clone().setY(7.6), a.clone().setY(7.6), COL('#7fa3c9'), 0, new V3(nx, 0, nz));
    }
  };
  wall(B.x0, B.z0, B.x1, B.z0, 0, 1); wall(B.x1, B.z1, B.x0, B.z1, 0, -1);
  wall(B.x0, B.z1, B.x0, B.z0, 1, 0); wall(B.x1, B.z0, B.x1, B.z1, -1, 0);
  const th = 0.5;
  addBox(acc, (B.x0 + B.x1) / 2, H / 2, B.z0 - th, W + 2, H, th * 2, '#555', { coll: true }).noRay = false;
  OBBS.length = OBBS.length; // (Wände werden unten als unsichtbare Boxen ergänzt)
  acc.pos.splice(acc.pos.length - 36 * 3); acc.nor.splice(acc.nor.length - 36 * 3); acc.col.splice(acc.col.length - 36 * 3);
  OBBS.push(new OBB((B.x0 + B.x1) / 2, H / 2, B.z1 + th, W / 2 + 1, H / 2, th));
  OBBS.push(new OBB(B.x0 - th, H / 2, 0, th, H / 2, D / 2 + 1));
  OBBS.push(new OBB(B.x1 + th, H / 2, 0, th, H / 2, D / 2 + 1));
  OBBS.push(new OBB(0, H + th, 0, W / 2 + 1, th, D / 2 + 1)); // Decke
  // Decke
  const ceil = new T.Color('#1c1f26');
  acc.quad(new V3(B.x0, H, B.z0), new V3(B.x0, H, B.z1), new V3(B.x1, H, B.z1), new V3(B.x1, H, B.z0), ceil, 0, new V3(0, -1, 0));
  // Fachwerk-Träger + Lampen
  for (let x = B.x0 + 4; x < B.x1; x += 6) {
    acc.addObj(new Obj().box(0.3, 0.5, D, x, H - 0.4, 0, '#3b414c'));
    for (let z = B.z0 + 3.5; z < B.z1 - 2; z += 7) {
      acc.addObj(new Obj().bar(new V3(x, H - 0.6, z), new V3(x, 6.6, z), 0.03, '#222'));
      acc.addObj(new Obj().cone(0.55, 0.4, x, 6.4, z, '#2f343d', { seg: 8 }));
      glow.addObj(new Obj().cyl(0.4, 0.06, x, 6.18, z, '#fff3cf', { seg: 8 }));
    }
  }
  // Rolltor (Süd)
  acc.addObj(new Obj().box(7, 5, 0.12, 6, 2.5, B.z1 - 0.06, '#7d858f', { jit: 0.03 }));
  for (let y = 0.3; y < 5; y += 0.35) acc.addObj(new Obj().box(7, 0.05, 0.05, 6, y, B.z1 - 0.14, '#5a616b'));
  acc.addObj(new Obj().box(7.4, 0.35, 0.3, 6, 5.1, B.z1 - 0.15, '#e8c22c'));

  // ---- Säulen ----
  for (const [x, z] of [[-10, -7], [10, 7], [-2, -9], [3, 6.5]]) {
    addBox(acc, x, H / 2, z, 0.7, H, 0.7, '#6b7280', { jit: 0.03 });
    for (let y = 0.2; y < 1.6; y += 0.5) acc.addObj(new Obj().box(0.72, 0.25, 0.72, x, y, z, y % 1 < 0.5 ? '#e8c22c' : '#1d1d1f', { jit: 0 }));
  }

  // ---- Crashwand (Ost-Ende der Bahn) ----
  addBox(acc, 19.6, 1.6, 0, 1.6, 3.2, 6.5, '#8a8d93', { jit: 0.08 });
  for (let z = -3; z < 3.2; z += 0.8) acc.addObj(new Obj().box(0.05, 0.6, 0.4, 18.78, 2.9, z + 0.2, '#e8c22c').box(0.05, 0.6, 0.4, 18.78, 2.9, z + 0.6, '#1d1d1f'));
  // Schlitten auf der Bahn
  addBox(acc, -15, 0.35, 0, 1.6, 0.5, 1.2, '#3a4a6a');
  acc.addObj(new Obj().box(0.8, 0.9, 0.1, -15.4, 1, 0, '#2c3a55'));

  // ---- Rampe ----
  const rampLen = 6, rampH = 1.6, ang = Math.atan2(rampH, rampLen);
  const rl = Math.hypot(rampLen, rampH);
  addBox(acc, 5 + rampLen / 2, rampH / 2 - 0.12, -8, rl, 0.25, 3, '#5f6b7a', { rz: ang, jit: 0.03 });
  addBox(acc, 5 + rampLen + 1.2, rampH / 2 - 0.05, -8, 2.4, rampH - 0.05, 3, '#4d5866');
  for (let i = 0; i < 6; i++) acc.addObj(new Obj().box(0.15, 0.02, 3, 5.5 + i, 0.15 + i * rampH / rampLen + 0.04, -8, '#e8c22c', { rz: ang }));

  // ---- Spießwand (Nord) ----
  addBox(acc, -10, 1.6, B.z0 + 0.25, 8.4, 3.2, 0.5, '#3a2a2a', { jit: 0.1 });
  const spikes = new Obj();
  for (let x = -13.6; x <= -6.4; x += 0.6) for (let y = 0.5; y <= 2.9; y += 0.6) {
    const xx = x + (Math.round(y / 0.6) % 2) * 0.3;
    if (xx > -6.2) continue;
    spikes.cone(0.06, 0.55, xx, y, B.z0 + 0.78, '#b8bec7', { rx: PI / 2, seg: 5 });
    spikes.cyl(0.07, 0.04, xx, y, B.z0 + 0.52, '#555', { rx: PI / 2, seg: 6 });
  }
  acc.addObj(spikes);
  const sz = new OBB(-10, 1.7, B.z0 + 0.85, 4.1, 1.5, 0.35); sz.ghost = true; sz.noRay = true; sz.solid = false;
  WORLD.spikes = sz;
  const spikeBack = new OBB(-10, 1.7, B.z0 + 0.62, 4.1, 1.5, 0.12); spikeBack.noRay = true; spikeBack.solid = false; spikeBack.tag = 'spikes';
  spikeBack.onTouch = (pc, s, sp) => spikeTouch(pc, s, sp);
  OBBS.push(spikeBack);
  // Schild darüber
  const sign1 = signMesh(4.2, 0.8, 128, (g, w, h) => { g.fillStyle = '#e8c22c'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d1d1f'; for (let i = -2; i < w / 40; i++) { g.beginPath(); g.moveTo(i * 40, 0); g.lineTo(i * 40 + 20, 0); g.lineTo(i * 40 + 60, h); g.lineTo(i * 40 + 40, h); g.fill(); } g.fillStyle = '#e8c22c'; g.fillRect(40, 25, w - 80, h - 50); g.fillStyle = '#1d1d1f'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'AUFPRALLTEST: SPIESSWAND', w / 2, h / 2 + 2, w - 100, 52); });
  sign1.position.set(-10, 3.7, B.z0 + 0.52); scene.add(sign1);

  // ---- Presse ----
  const px = 14, pz = -9;
  addBox(acc, px, 0.06, pz, 3.2, 0.12, 3.2, '#4b525c', { coll: false });
  addBox(acc, px - 1.5, 2.6, pz - 1.5, 0.35, 5.2, 0.35, '#c23a2a');
  addBox(acc, px + 1.5, 2.6, pz - 1.5, 0.35, 5.2, 0.35, '#c23a2a');
  addBox(acc, px - 1.5, 2.6, pz + 1.5, 0.35, 5.2, 0.35, '#c23a2a');
  addBox(acc, px + 1.5, 2.6, pz + 1.5, 0.35, 5.2, 0.35, '#c23a2a');
  addBox(acc, px, 5.35, pz, 3.6, 0.5, 3.6, '#a52f22');
  acc.addObj(new Obj().cyl(0.25, 1.6, px, 4.3, pz, '#c9ced6', { seg: 10 }));
  const ph = new Obj().box(2.7, 0.5, 2.7, 0, 0, 0, '#2f343d').box(2.75, 0.08, 2.75, 0, -0.22, 0, '#e8c22c').cyl(0.3, 1.6, 0, 0.9, 0, '#c9ced6', { seg: 10 });
  const pressMesh = new T.Mesh(objGeo(ph), VCMAT); pressMesh.castShadow = true; scene.add(pressMesh);
  const pob = new OBB(px, 3.4, pz, 1.35, 0.25, 1.35); pob.tag = 'press';
  pob.onTouch = (pc, s, sp, b) => { if (_cn.y < -0.6 && sp.y < s.r + 0.12 && b.vel.y < -0.2) WORLD.crush.push(pc); };
  OBBS.push(pob);
  WORLD.press = { mesh: pressMesh, obb: pob, x: px, z: pz, y: 3.4, on: true, t: 0, phase: 0, lastY: 3.4 };
  const sign2 = signMesh(2.4, 0.6, 96, (g, w, h) => { g.fillStyle = '#c23a2a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'PRESSE 40 t', w / 2, h / 2 + 2, w - 30, 52); });
  sign2.position.set(px, 5.35, pz + 1.81); scene.add(sign2);

  // ---- Häcksler ----
  const hx = -14, hz = 8, hw = 2.6, hh = 1.3;
  addBox(acc, hx, hh / 2, hz - hw / 2, hw + 0.2, hh, 0.2, '#3f7a3a');
  addBox(acc, hx, hh / 2, hz + hw / 2, hw + 0.2, hh, 0.2, '#3f7a3a');
  addBox(acc, hx - hw / 2, hh / 2, hz, 0.2, hh, hw, '#3f7a3a');
  addBox(acc, hx + hw / 2, hh / 2, hz, 0.2, hh, hw, '#3f7a3a');
  acc.addObj(new Obj().box(hw, 0.1, hw, hx, 0.08, hz, '#1a1210'));
  for (const s of [-1, 1]) for (let x = -1; x <= 1; x += 0.5) acc.addObj(new Obj().box(0.06, 0.06, 0.06, hx + x, hh + 0.03, hz + s * (hw / 2), '#e8c22c'));
  const rol = new Obj();
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; rol.box(0.06, 0.4, 2.3, Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0, '#b8bec7'); }
  rol.cyl(0.18, 2.35, 0, 0, 0, '#555b64', { rx: PI / 2, seg: 8 });
  const rg = objGeo(rol);
  const r1 = new T.Mesh(rg, VCMAT), r2 = new T.Mesh(rg, VCMAT);
  r1.position.set(hx - 0.45, 0.55, hz); r2.position.set(hx + 0.45, 0.55, hz); scene.add(r1, r2);
  const shz = new OBB(hx, 0.7, hz, hw / 2 - 0.1, 0.6, hw / 2 - 0.1); shz.ghost = true; shz.noRay = true; shz.solid = false;
  OBBS.push(new OBB(hx, 0.15, hz, hw / 2, 0.15, hw / 2)); // Boden im Trichter
  WORLD.shred = { r1, r2, zone: shz, on: true, x: hx, z: hz, eaten: new Set() };
  const sign3 = signMesh(2.6, 0.55, 96, (g, w, h) => { g.fillStyle = '#3f7a3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'HÄCKSLER – NICHT HINEINFALLEN', w / 2, h / 2 + 2, w - 24, 44); });
  sign3.position.set(hx, hh + 0.45, hz + hw / 2 + 0.11); scene.add(sign3);

  // ---- Pult (Panel) ----
  const pu = WORLD.pult;
  addBox(acc, pu.x, 0.5, pu.z, 1.8, 1, 0.9, '#2c313b');
  acc.addObj(new Obj().box(1.9, 0.12, 1.1, pu.x, 1.06, pu.z - 0.05, '#3a404c', { rx: -0.25 }));
  for (let i = 0; i < 6; i++) acc.addObj(new Obj().cyl(0.05, 0.05, pu.x - 0.6 + i * 0.24, 1.14, pu.z - 0.25, ['#e83a3a', '#e8c22c', '#3ae86a', '#3a8ae8'][i % 4], { seg: 6, rx: -0.25 }));
  acc.addObj(new Obj().box(1.5, 0.9, 0.08, pu.x, 1.6, pu.z + 0.35, '#1d2027'));
  const scr = signMesh(1.36, 0.76, 128, (g, w, h) => {
    g.fillStyle = '#05140c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#3ae86a'; g.font = `900 22px ${FONT}`; g.fillText('DUMMY-STEUERUNG', 14, 30);
    g.font = `700 15px ${FONT}`; ['> KI ............ AKTIV', '> AGGRESSION .... ???', '> SCHMERZ ....... JA', '> FLUCHT ....... NEIN'].forEach((s, i) => g.fillText(s, 14, 56 + i * 18));
  }, true);
  scr.position.set(pu.x, 1.6, pu.z + 0.305); scr.rotation.y = PI; scene.add(scr);
  WORLD.pultScreen = scr;

  // ---- Wand-Schilder ----
  const sign4 = signMesh(7, 1.4, 160, (g, w, h) => { g.fillStyle = '#1d2230'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8c22c'; g.fillRect(0, h - 14, w, 14); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'CRASHTEST-HALLE 3', w / 2, h / 2 - 4, w - 60, 96); });
  sign4.position.set(0, 5.2, B.z0 + 0.05); scene.add(sign4);
  const sign5 = signMesh(2.6, 1.3, 128, (g, w, h) => { g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d1d1f'; g.textAlign = 'center'; g.font = `800 30px ${FONT}`; g.fillText('TAGE OHNE', w / 2, 40); g.fillText('UNFALL:', w / 2, 74); g.fillStyle = '#c21a1a'; g.font = `900 64px ${FONT}`; g.fillText('0', w / 2, 140); });
  sign5.position.set(B.x1 - 0.05, 3, -4); sign5.rotation.y = -PI / 2; scene.add(sign5);
  const sign6 = signMesh(3.6, 0.9, 128, (g, w, h) => { g.fillStyle = '#c21a1a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'DUMMIES NICHT ANSPRECHEN', w / 2, h / 2 + 2, w - 30, 60); });
  sign6.position.set(B.x0 + 0.05, 3, 2); sign6.rotation.y = PI / 2; scene.add(sign6);

  // ---- Hängende Dummies (Deko, unheimlich) ----
  for (let i = 0; i < 5; i++) {
    const hd = new MeshAcc();
    const x = B.x1 - 1.2, z = 6 + i * 1.6, rot = R(-0.4, 0.4);
    const m = new T.Matrix4().compose(new V3(x, 5.6 - R(0, 0.5), z), new T.Quaternion().setFromEuler(new T.Euler(0, -PI / 2 + rot, R(-0.08, 0.08))), new V3(1, 1, 1));
    for (let a = 0; a < 11; a++) {
      if (i === 2 && a === 2) continue; // einer ohne Kopf
      for (const s of getAnatShells(a, i % LOOKS.length)) {
        for (let k = 0; k < s.p.length; k += 9) {
          const vs = [0, 3, 6].map(o => new V3(s.p[k + o], s.p[k + o + 1], s.p[k + o + 2]).applyMatrix4(BIND[a]).applyMatrix4(m));
          const ci = k / 3;
          hd.tri(vs[0], vs[1], vs[2], new T.Color(s.c[ci] * 0.75, s.c[ci + 1] * 0.75, s.c[ci + 2] * 0.75));
        }
      }
    }
    const top = new V3(0, 1.72, 0).applyMatrix4(m);
    hd.addObj(new Obj().bar(top, new V3(top.x, H - 0.4, top.z), 0.025, '#2a2a2a'));
    acc.pos.push(...hd.pos); acc.nor.push(...hd.nor); acc.col.push(...hd.col);
  }
  // Regal mit Ersatzteilen (Köpfe in Kisten)
  addBox(acc, -21.3, 1.2, -6, 1.2, 2.4, 4, '#4a3b2c', { jit: 0.08 });
  for (let i = 0; i < 4; i++) acc.addObj(new Obj().ico(0.12, -21.1, 2.55, -7.4 + i * 0.9, LOOKS[i].body, { d: 1, sy: 1.12 }));

  const mesh = acc.build(VCMAT); mesh.receiveShadow = true; mesh.castShadow = true; scene.add(mesh);
  const gm = glow.build(new T.MeshBasicMaterial({ vertexColors: true, fog: false })); scene.add(gm);
  WORLD.glow = gm;
  WORLD.staticMesh = mesh;
  rng = mulberry32(Date.now() & 0xffff);
}

// ---------- Spießwand ----------
function spikeTouch(pc, s, sp) {
  if (!pc.alive || pc.spiked || !pc.owner) return;
  epVel(s, _vv);
  const sp2 = _vv.length() / PHYS.dt;
  if (sp2 < 3.2 || _vv.z > 0) return;
  pc.spiked = true;
  const L = new Link('spike');
  w2l(pc, sp, _tmpL);
  attach(L.A, pc, _tmpL);
  L.B.w.set(sp.x, sp.y, WORLD.bounds.z0 + 0.95);
  L.k = 0.9; L.breakAt = 0.9;
  addLink(L);
  WORLD.newSpikes = (WORLD.newSpikes || 0) + 1;
  const d = pc.owner;
  if (d.isDummy) {
    bloodify(pc, _tmpL, 0.12, 1);
    d.addEmitter(pc, _tmpL.clone(), new V3(0, 0, 1), 4, 1);
    spawnBlood(sp, new V3(0, 0.5, 2), 24, 1.5, 1, 0);
    addDecal(new V3(sp.x, sp.y, WORLD.bounds.z0 + 0.51), new V3(0, 0, 1), RR(0.6, 1), 0);
    sfx.squish(sp, 1); sfx.crack(sp);
    if (!d.dead) d.hurt(60, 'spiess', sp);
    d.setDown(999); pc.pinned = true;
    gameEvent('spike', { d });
  }
}

// ---------- Requisiten: Kisten & Fässer ----------
const PROPTYPES = {
  kiste: { size: [0.8, 0.8, 0.8], mass: 25, build: () => { const o = new Obj().box(0.8, 0.8, 0.8, 0, 0.4, 0, '#9a6b3a', { jit: 0.08 }); for (const y of [0.06, 0.74]) o.box(0.84, 0.1, 0.84, 0, y, 0, '#6d4a26'); o.box(0.84, 0.8, 0.1, 0, 0.4, 0, '#7d5530', { ry: 0 }).box(0.1, 0.8, 0.84, 0, 0.4, 0, '#7d5530'); return o; } },
  fass: { size: [0.6, 0.9, 0.6], mass: 30, build: () => { const o = new Obj().cyl(0.3, 0.9, 0, 0.45, 0, '#c2261c', { seg: 10, jit: 0.05 }); for (const y of [0.15, 0.45, 0.75]) o.cyl(0.31, 0.05, 0, y, 0, '#7a1610', { seg: 10 }); o.cyl(0.18, 0.02, 0, 0.91, 0, '#e8c22c', { seg: 3 }); return o; } },
};
const PROPMESH = {};
function initProps(scene) {
  for (const k in PROPTYPES) {
    const inst = new T.InstancedMesh(objGeo(PROPTYPES[k].build()), VCMAT, 24);
    inst.instanceMatrix.setUsage(T.DynamicDrawUsage); inst.count = 0; inst.castShadow = true; inst.receiveShadow = true; inst.frustumCulled = false;
    scene.add(inst); PROPMESH[k] = inst;
  }
}
class Prop {
  constructor(type, x, y, z, ry = 0) {
    this.isProp = true; this.type = type; this.hp = type === 'fass' ? 30 : 80; this.fuse = 0; this.dead = false;
    const def = PROPTYPES[type];
    const pc = this.pc = new Piece(this, type);
    pc.setMass(def.mass); pc.fric = 0.7;
    const o = new Obj().box(def.size[0], def.size[1], def.size[2], 0, def.size[1] / 2, 0, '#fff');
    const sh = shellOf(o, 0, new T.Matrix4(), 0);
    const fr = { o: new V3(x, y, z), ex: new V3(Math.cos(ry), 0, -Math.sin(ry)), ey: new V3(0, 1, 0), ez: new V3(Math.sin(ry), 0, Math.cos(ry)) };
    const ol = fitPiece(pc, [sh], fr, null);
    this.ol = ol; // Mesh-Ursprung = unten-Mitte
    PIECES.push(pc); WORLD.props.push(this);
  }
  onBlast(f) { if (this.type === 'fass' && f > 0.2 && !this.fuse) this.fuse = RR(0.15, 0.4); if (this.type === 'kiste' && f > 0.75) this.breakApart(); }
  onIgnite() { if (this.type === 'fass' && !this.fuse) this.fuse = 1.4; }
  damage(n) { this.hp -= n; if (this.hp <= 0) { if (this.type === 'fass') { if (!this.fuse) this.fuse = 0.05; } else this.breakApart(); } }
  breakApart() {
    if (this.dead) return;
    const c = pieceCenter(this.pc, new V3());
    spawnGibs(c, new V3(0, 1, 0), 12, new T.Color('#9a6b3a'), 1.6, 3);
    sfx.crack(c); sfx.thud(c);
    this.remove();
  }
  explode() {
    if (this.dead) return;
    const c = pieceCenter(this.pc, new V3());
    this.remove();
    explosion(c, 5.5, 26, 'fass');
  }
  remove() { this.dead = true; removePiece(this.pc); const i = WORLD.props.indexOf(this); if (i >= 0) WORLD.props.splice(i, 1); }
  update(dt) {
    if (this.fuse > 0) { this.fuse -= dt; if (Math.random() < dt * 30) spawnFire(pieceCenter(this.pc, _vA).add(_vB.set(0, 0.5, 0)), _vC.set(0, 2, 0), 1, 1.2, 0.5); if (this.fuse <= 0) this.explode(); }
    if (this.pc.burn > 0 && this.type === 'kiste') { this.pc.burn -= dt; if (Math.random() < dt * 14) spawnFire(pieceCenter(this.pc, _vA), _vC.set(0, 0.6, 0), 1, 1.1, 0.6); }
  }
}
function syncProps() {
  const cnt = { kiste: 0, fass: 0 };
  const m = new T.Matrix4(), off = new T.Matrix4();
  for (const p of WORLD.props) {
    const inst = PROPMESH[p.type];
    off.makeTranslation(0, 0, 0);
    // Mesh ist auf "unten-Mitte" gebaut, Teil-Ursprung ebenso
    m.copy(p.pc.mat);
    inst.setMatrixAt(cnt[p.type]++, m);
  }
  for (const k in PROPMESH) { PROPMESH[k].count = cnt[k]; PROPMESH[k].instanceMatrix.needsUpdate = true; }
}
function spawnDefaultProps() {
  const P = [['kiste', 2, -12], ['kiste', 2.9, -12.2], ['kiste', 2.45, -12.1, 0.85], ['fass', -3, -12.5], ['fass', -3.7, -12.3], ['kiste', 16, 10], ['kiste', 16.9, 10.3], ['fass', 15.8, 11.2], ['fass', -17, -3], ['kiste', -18, -10], ['fass', 8, 3.5], ['kiste', -6, -4]];
  for (const p of P) new Prop(p[0], p[1], p[3] || 0, p[2], R(-0.3, 0.3));
}

// ---------- Explosion ----------
function explosion(p, radius, power, by) {
  gameEvent('boom', { p, radius });
  blastAt(p, radius, power, by);
  for (const pr of WORLD.props.slice()) {
    const c = pieceCenter(pr.pc, _vA);
    const d = c.distanceTo(p);
    if (d < radius) { pr.onBlast(1 - d / radius); addVelocity(pr.pc, _vB.subVectors(c, p).normalize().add(_vC.set(0, 0.8, 0)).multiplyScalar(power * 0.5 * (1 - d / radius))); }
  }
  spawnFire(p, _vB.set(0, 1, 0), 18, 2.6, 0.7, 1);
  for (let i = 0; i < 26; i++) spawnFire(p, _vB.set(RR(-7, 7), RR(2, 9), RR(-7, 7)), 1, 0.25, RR(0.5, 1.1), 2);
  spawnSmoke(p, 14, 2.2, 0.18, 1.6);
  addDecal(_vA.set(p.x, 0.004, p.z), _u, radius * 0.6, 1);
  sfx.boom(p, 1);
  if (typeof flashLight === 'function') flashLight(p, 1);
}

// ---------- Welt pro Frame ----------
function updWorld(dt, t, opt) {
  // Presse
  const pr = WORLD.press;
  if (pr.on) {
    pr.t += dt;
    const cyc = 4.2, k = (pr.t % cyc) / cyc;
    let y;
    if (k < 0.45) y = 3.4;
    else if (k < 0.55) { const u = (k - 0.45) / 0.1; y = 3.4 - (3.4 - 0.37) * u * u; }
    else if (k < 0.65) y = 0.37;
    else y = 0.37 + (3.4 - 0.37) * smooth((k - 0.65) / 0.35);
    if (pr.lastY > 0.4 && y <= 0.38) { sfx.thud(_vA.set(pr.x, 0.3, pr.z), 1.6); sfx.clang(_vA, 1); sfx.hiss(_vA); }
    pr.obb.vel.set(0, (y - pr.lastY) / Math.max(dt, 1e-4), 0);
    pr.lastY = y; pr.y = y;
  } else { pr.obb.vel.set(0, 0, 0); pr.y = damp(pr.y, 3.4, 2, dt); pr.lastY = pr.y; }
  pr.obb.c.y = pr.y; pr.mesh.position.set(pr.x, pr.y, pr.z);
  // Häcksler
  const sh = WORLD.shred;
  if (sh.on) { sh.r1.rotation.z += dt * 9; sh.r2.rotation.z -= dt * 9; }
  // Props
  for (const p of WORLD.props.slice()) p.update(dt);
}
// nach dem Physik-Schritt: Quetschen, Häckseln
function worldAfterPhysics() {
  const cr = WORLD.crush; WORLD.crush = [];
  for (const pc of new Set(cr)) {
    if (!pc.alive) continue;
    if (pc.owner && pc.owner.isDummy) { explodePiece(pc, _u, 'presse', 1.4); gameEvent('crush', { d: pc.owner }); }
    else if (pc.owner && pc.owner.isProp) { if (pc.owner.type === 'fass') pc.owner.explode(); else pc.owner.breakApart(); }
  }
  const sh = WORLD.shred;
  if (sh.on) {
    let grinding = false;
    for (const pc of PIECES.slice()) {
      if (!pc.alive) continue;
      const c = pieceCenter(pc, _vA);
      if (Math.abs(c.x - sh.x) < 1.2 && Math.abs(c.z - sh.z) < 1.2 && c.y < 1.15) {
        grinding = true;
        if (pc.owner && pc.owner.isDummy) {
          const d = pc.owner;
          spawnBlood(_vB.set(sh.x, 1.3, sh.z), _vC.set(0, 5, 0), 30, 1.6, 1.3, 0);
          explodePiece(pc, _vC.set(0, 1, 0), 'haecksler', 1.6);
          if (!sh.eaten.has(d)) { sh.eaten.add(d); gameEvent('shred', { d }); }
          if (BLOOD_ON) for (let i = 0; i < 3; i++) addDecal(_vB.set(sh.x + RR(-2.5, 2.5), 0.004, sh.z + RR(-2.5, 2.5)), _u, RR(0.4, 1), 0);
        } else if (pc.owner && pc.owner.isProp) { if (pc.owner.type === 'fass') pc.owner.explode(); else pc.owner.breakApart(); }
      }
    }
    if (grinding) WORLD.grindT = 0.6;
  }
  WORLD.grindT = Math.max(0, (WORLD.grindT || 0) - PHYS.dt * 4);
}
