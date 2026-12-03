// ============================================================
//  main.js – Spielablauf, Menüs, Panel, Aufgaben, Speichern, Plyon
// ============================================================
const GAME = {
  state: 'menu', paused: false, panic: false, hidden: false, q: 1, t: 0,
  opt: { ai: true, aggro: false, freeze: false, refill: true, minAlive: 5, slow: false, timeStop: false, grav: 0, press: true, shred: true, dark: false, scares: true, god: true, infAmmo: false, superJump: false },
  stats: { kills: 0, parts: 0, headshots: 0, nailed: 0, burnkills: 0, crushed: 0, shredded: 0, multiboom: 0, triple: 0, spiked: 0, heads: 0, laserkills: 0, shattered: 0, portals: 0, falkekills: 0, homeruns: 0, sniperkills: 0 },
  done: {}, light: 1, flash: 0, scareT: 200, scare: null, lastBoom: -9, boomKills: 0, refillT: 3, saveT: 10, lastPop: 0, popN: 0,
};
const GRAVS = [{ n: 'Normal', v: 1 }, { n: 'Mond', v: 0.17 }, { n: 'Schwerelos', v: 0 }, { n: 'Doppelt', v: 2 }];
const QMAX = [{ dum: 8, corpses: 6 }, { dum: 14, corpses: 10 }, { dum: 20, corpses: 14 }];
const TASKS = [
  { id: 'erster', ic: '🔪', name: 'Erster Schnitt', text: 'Trenne ein Körperteil ab.', stat: 'parts', goal: 1 },
  { id: 'streich', ic: '🗡️', name: 'Drei auf einen Streich', text: 'Triff 3 Dummies mit einem Katana-Hieb.', stat: 'triple', goal: 1, reward: ['katana', 'gold', 'Katana „Gold“'] },
  { id: 'kopf', ic: '🎯', name: 'Kopfjäger', text: '25 Kopftreffer mit der Kompakt-MP 18.', stat: 'headshots', goal: 25, reward: ['mp18', 'tarn', 'MP „Tarnmuster“'] },
  { id: 'nagel', ic: '📌', name: 'Festgenagelt', text: 'Nagle 5 Dummies an Wand oder Boden.', stat: 'nailed', goal: 5, reward: ['nagler', 'chrom', 'Nagler „Chrom“'] },
  { id: 'grill', ic: '🔥', name: 'Grillmeister', text: '10 Dummies verbrennen lassen.', stat: 'burnkills', goal: 10, reward: ['flammen', 'hoelle', 'Flammenwerfer „Höllenrot“'] },
  { id: 'matsch', ic: '🧱', name: 'Matsch', text: 'Zerquetsche 5 Dummies in der Presse.', stat: 'crushed', goal: 5, reward: ['hammer', 'knochen', 'Hammer „Knochen“'] },
  { id: 'haecksler', ic: '⚙️', name: 'Häcksler-Futter', text: 'Wirf 5 Dummies in den Häcksler.', stat: 'shredded', goal: 5, reward: ['messer', 'rost', 'Messer „Rostig“'] },
  { id: 'feuerwerk', ic: '💥', name: 'Feuerwerk', text: 'Töte 4 Dummies mit einer einzigen Explosion.', stat: 'multiboom', goal: 1, reward: ['katana', 'neon', 'Katana „Neon“'] },
  { id: 'spiess', ic: '📍', name: 'Aufgespießt', text: 'Schleudere 3 Dummies in die Spießwand.', stat: 'spiked', goal: 3 },
  { id: 'koepfe', ic: '💀', name: 'Kopfsache', text: 'Lass 20 Köpfe platzen oder rollen.', stat: 'heads', goal: 20 },
  { id: 'laser', ic: '🔆', name: 'Lichtgestalt', text: 'Erledige 20 Dummies mit Laserschwert oder Lasergewehr.', stat: 'laserkills', goal: 20, reward: ['saber', 'rot', 'Laserschwert „Rot“'] },
  { id: 'eis', ic: '❄️', name: 'Eiskalt', text: 'Lass 5 gefrorene Dummies zersplittern.', stat: 'shattered', goal: 5, reward: ['saber', 'gruen', 'Laserschwert „Grün“'] },
  { id: 'loecher', ic: '🌀', name: 'Durch die Löcher', text: 'Schick 10 Dinge durch den Loch-Werfer.', stat: 'portals', goal: 10, reward: ['saber', 'lila', 'Laserschwert „Lila“'] },
  { id: 'falke', ic: '🦅', name: 'Großkaliber', text: '15 Kills mit dem Wüstenfalke .50.', stat: 'falkekills', goal: 15, reward: ['falke', 'gold', 'Wüstenfalke „Gold“'] },
  { id: 'homerun', ic: '🏏', name: 'Home Run', text: 'Schaffe 5 Home Runs mit dem Baseballschläger.', stat: 'homeruns', goal: 5, reward: ['baseball', 'nagel', 'Schläger „Mit Nägeln“'] },
  { id: 'sniper', ic: '🔭', name: 'Scharfes Auge', text: '10 Kills mit dem Scharfschützengewehr.', stat: 'sniperkills', goal: 10, reward: ['k4', 'wueste', 'Karabiner „Wüste“'] },
  { id: 'hundert', ic: '🩸', name: 'Massaker', text: 'Töte 100 Dummies.', stat: 'kills', goal: 100 },
];

let renderer, scene, camera, hemi, sun, menuAng = 0;
const $ = (id) => document.getElementById(id);

// ---------- Plyon-Einstellungen (blut an/aus) ----------
function applySettings(s) {
  if (!s || typeof s !== 'object') return;
  if (s.blut === false || s.blut === 'false' || s.blut === 0) BLOOD_ON = false;
  if (s.blut === true || s.blut === 'true' || s.blut === 1) BLOOD_ON = true;
}
function readSettings() {
  try { if (window.PLYON_SETTINGS) applySettings(window.PLYON_SETTINGS); } catch (e) {}
  try {
    const u = new URLSearchParams(location.search);
    if (u.get('settings')) applySettings(JSON.parse(u.get('settings')));
    if (u.get('blut') != null) applySettings({ blut: u.get('blut') });
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get('blut') != null) applySettings({ blut: h.get('blut') });
  } catch (e) {}
}
addEventListener('message', (e) => {
  const m = e.data; if (!m || typeof m !== 'object') return;
  if (m.type === 'plyon:panic') setPanic(!!m.on);
  if (m.settings && typeof m.type === 'string' && m.type.startsWith('plyon:')) applySettings(m.settings);
});
function setPanic(on) {
  GAME.panic = on; audioPanic(on);
  if (on) { resetInput(); if (document.pointerLockElement) document.exitPointerLock(); }
}

// ---------- Speichern ----------
function save() {
  writeSave({ v: 1, snd: AU.on, q: GAME.q, stats: GAME.stats, done: GAME.done, skins: WEP.skins, w: WEAPONS[WEP.cur].id, opt: { god: GAME.opt.god, aggro: GAME.opt.aggro, scares: GAME.opt.scares, infAmmo: GAME.opt.infAmmo } });
}
function load() {
  const s = loadSave(); if (!s || s.v !== 1) return false;
  if (typeof s.snd === 'boolean') AU.on = s.snd;
  if (s.q >= 0 && s.q <= 2) GAME.q = s.q;
  Object.assign(GAME.stats, s.stats || {}); Object.assign(GAME.done, s.done || {});
  if (s.skins) WEP.skins = s.skins;
  if (s.opt) Object.assign(GAME.opt, s.opt);
  GAME.savedW = typeof s.w === 'string' ? Math.max(0, weaponIndex(s.w)) : 0;
  return true;
}

// ---------- Ereignisse ----------
function pop(txt, cls = '') {
  const f = $('feed');
  if (f.children.length > 3) f.removeChild(f.firstChild);
  const d = document.createElement('div'); const s = document.createElement('span'); s.className = 'pop ' + cls; s.textContent = txt; d.appendChild(s); f.appendChild(d);
  setTimeout(() => d.remove(), 1400);
}
const KILLTXT = ['ERLEDIGT!', 'ZERLEGT!', 'AUSGESCHALTET!', 'KAPUTT!', 'TESTREIHE BEENDET!'];
const counted = new WeakMap();
function once(d, key) { let s = counted.get(d); if (!s) { s = new Set(); counted.set(d, s); } if (s.has(key)) return false; s.add(key); return true; }
function gameEvent(name, e) {
  const S = GAME.stats;
  if (GAME.state !== 'play') { if (name === 'kill' || name === 'cut') {} return; }
  switch (name) {
    case 'kill': {
      S.kills++;
      if (e.d.burning > 0 || e.by === 'flammen' || e.by === 'feuer') S.burnkills++;
      if (e.by === 'laser' || e.by === 'saber') S.laserkills = (S.laserkills || 0) + 1;
      if (e.by === 'falke') S.falkekills = (S.falkekills || 0) + 1;
      if (e.by === 'sniper') S.sniperkills = (S.sniperkills || 0) + 1;
      if (['granate', 'fass', 'gwerfer', 'rpg', 'c4'].includes(e.by) && GAME.t - GAME.lastBoom < 0.6) { GAME.boomKills++; if (GAME.boomKills >= 4) S.multiboom = Math.max(S.multiboom, 1); if (GAME.boomKills >= 2) pop(GAME.boomKills + 'x MULTI-KILL!', 'y'); }
      if (e.cause === 'kopf' && once(e.d, 'head')) { S.heads++; }
      if (!(e.cause === 'kopf' && GAME.t - (GAME.headPopT || -9) < 0.5)) pop(e.cause === 'kopf' ? 'KOPF AB!' : pick(KILLTXT));
      break;
    }
    case 'cut': S.parts++; if (GAME.t - GAME.lastPop > 0.25) { GAME.lastPop = GAME.t; pop(pick(['ZERTEILT!', 'SAUBER!', 'GLATT DURCH!', 'SCHNITT!']), 's'); } break;
    case 'rip': S.parts++; break;
    case 'slash': if (e.n >= 2) pop(e.n === 2 ? 'DOPPELT!' : e.n + 'FACH!', 'y'); if (e.n >= 3 && e.by === 'katana') S.triple = 1; break;
    case 'headshot': if (e.by === 'mp18') S.headshots++; break;
    case 'splat': if (e.pc && e.pc.anat === 2) { GAME.headPopT = GAME.t; pop('KOPF GEPLATZT!', 'y'); if (once(e.d, 'head')) S.heads++; } break;
    case 'headsmash': break;
    case 'nailed': if (e.wall && once(e.d, 'nail')) { S.nailed++; pop('FESTGENAGELT!', 'y'); } break;
    case 'crush': if (once(e.d, 'crush')) { S.crushed++; pop('ZERMATSCHT!', 'y'); } break;
    case 'shred': S.shredded++; pop('GEHÄCKSELT!', 'y'); break;
    case 'spike': if (once(e.d, 'spike')) { S.spiked++; pop('AUFGESPIESST!', 'y'); } break;
    case 'skewer': pop('AUFGESPIESST!', 's'); break;
    case 'throw': break;
    case 'boom': GAME.lastBoom = GAME.t; GAME.boomKills = 0; PLAYER.pitch += 0.015; shake(0.55); break;
    case 'shake': shake(e.a || 0.3); break;
    case 'portal': S.portals++; break;
    case 'homerun': S.homeruns++; break;
    case 'shatter': S.shattered = (S.shattered || 0) + 1; pop('ZERSPLITTERT!', 'y'); break;
    case 'recoil': PLAYER.pitch += e.a; break;
    case 'weapon': updWeaponHud(); break;
    case 'playerdead': setTimeout(() => { if (PLAYER.dead) { showOv('dead'); resetInput(); if (document.pointerLockElement) document.exitPointerLock(); } }, 1200); break;
  }
  checkTasks();
}
function checkTasks() {
  for (const t of TASKS) {
    if (GAME.done[t.id]) continue;
    if ((GAME.stats[t.stat] || 0) >= t.goal) {
      GAME.done[t.id] = true;
      $('tTitle').textContent = t.ic + ' ' + t.name;
      $('tText').textContent = t.reward ? 'Freigeschaltet: ' + t.reward[2] : t.text;
      const el = $('toast'); el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 3200);
      sfx.task(); save();
    }
  }
}
function stars() { return TASKS.filter(t => GAME.done[t.id]).length; }

// ---------- Overlays ----------
const OVS = ['start', 'how', 'pause', 'panel', 'tasks', 'weap', 'dead'];
let ovStack = [];
function showOv(id) { $(id).classList.remove('hidden'); if (!ovStack.includes(id)) ovStack.push(id); refreshPause(); }
function hideOv(id) { $(id).classList.add('hidden'); ovStack = ovStack.filter(x => x !== id); refreshPause(); }
function anyOverlay() { return ovStack.some(x => x !== 'start'); }
function refreshPause() {
  const blocking = ovStack.some(x => ['pause', 'how', 'tasks', 'dead'].includes(x)) || (GAME.state === 'play' && ovStack.includes('start'));
  GAME.paused = GAME.state === 'play' && blocking;
  INPUT.enabled = GAME.state === 'play' && !anyOverlay();
  $('hud').classList.toggle('hidden', GAME.state !== 'play');
  document.body.classList.toggle('playing', GAME.state === 'play');
  if (anyOverlay() && document.pointerLockElement) document.exitPointerLock();
  if (!INPUT.enabled) resetInput();
}
const UI = {
  onEsc(fromLock) {
    if (GAME.state !== 'play') { const top = ovStack[ovStack.length - 1]; if (top && top !== 'start') hideOv(top); return; }
    const top = ovStack[ovStack.length - 1];
    if (top && top !== 'pause') { hideOv(top); if (top === 'dead') respawn(); return; }
    if (top === 'pause') { if (!fromLock) resume(); return; }
    openPause();
  },
  togglePanel() { if (ovStack.includes('panel')) hideOv('panel'); else { renderPanel(); showOv('panel'); } },
  toggleWeapons() { if (ovStack.includes('weap')) hideOv('weap'); else { renderWeapons(); showOv('weap'); } },
  panelOpen() { return ovStack.includes('panel'); },
  nearPult() { return PLAYER.pos.distanceTo(WORLD.pult) < 2.4; },
  anyOverlay,
};
function openPause() { showOv('pause'); syncSegs(); }
function resume() { hideOv('pause'); }
function respawn() { hideOv('dead'); PLAYER.respawn(); }

// ---------- Panel ----------
let panelTab = 'spawn';
function spawnPoint(dist = 14) {
  camera.getWorldDirection(_wf);
  const h = raycastAll(camera.position, _wf, dist);
  let p = h ? h.p.clone() : camera.position.clone().addScaledVector(_wf, 4);
  if (h) p.addScaledVector(_wf, -0.6);
  p.y = 0;
  const B = WORLD.bounds; p.x = clamp(p.x, B.x0 + 1, B.x1 - 1); p.z = clamp(p.z, B.z0 + 1.2, B.z1 - 1);
  if (p.distanceTo(PLAYER.pos) < 1.5) p.copy(PLAYER.pos).addScaledVector(_wf.setY(0).normalize(), 2.5).setY(0);
  return p;
}
function spawnDummyAt(p, opt = {}) {
  const yaw = Math.atan2(PLAYER.pos.x - p.x, PLAYER.pos.z - p.z);
  return new Dummy(scene, p.x, p.z, yaw, opt);
}
const PANEL = {
  spawn: [
    { ic: '🧍', t: 'Dummy', s: 'dort, wo du hinschaust', a: () => spawnDummyAt(spawnPoint()) },
    { ic: '👥', t: '5 Dummies', s: 'eine kleine Gruppe', a: () => { const p = spawnPoint(); for (let i = 0; i < 5; i++) spawnDummyAt(p.clone().add(new V3(RR(-1.5, 1.5), 0, RR(-1.5, 1.5)))); } },
    { ic: '🌧️', t: 'Dummy-Regen', s: 'fallen von der Decke', a: () => { for (let i = 0; i < 8; i++) { const p = PLAYER.pos.clone().add(new V3(RR(-6, 6), 0, RR(-6, 6))); const B = WORLD.bounds; p.x = clamp(p.x, B.x0 + 1, B.x1 - 1); p.z = clamp(p.z, B.z0 + 1, B.z1 - 1); new Dummy(scene, p.x, p.z, RR(0, TAU), { y: RR(5, 7.5), drop: true }); } } },
    { ic: '🧟', t: 'Zombie-Dummy', s: 'schnell und wütend', a: () => { const d = spawnDummyAt(spawnPoint(), { look: 4 }); d.zombie = 1; d.voice = 0.7; } },
    { ic: '📦', t: 'Kiste', s: 'schwer, kann zerbrechen', a: () => { const p = spawnPoint(); new Prop('kiste', p.x, 1.5, p.z, RR(0, 3)); } },
    { ic: '🛢️', t: 'Explosives Fass', s: 'nicht drauf schießen …', a: () => { const p = spawnPoint(); new Prop('fass', p.x, 1.5, p.z, RR(0, 3)); } },
  ],
  dummy: [
    { ic: '🚶', t: 'Dummies laufen', s: 'KI an/aus', k: 'ai' },
    { ic: '😡', t: 'Greifen dich an', s: 'sonst laufen sie nur rum', k: 'aggro' },
    { ic: '🧊', t: 'Einfrieren', s: 'stehen wie Statuen', k: 'freeze' },
    { ic: '♻️', t: 'Nachschub', s: 'neue Dummies kommen rein', k: 'refill' },
    { ic: '🔢', t: 'Nachschub-Menge', s: 'so viele leben mindestens', v: 'minAlive', vals: [3, 5, 8, 12] },
    { ic: '💀', t: 'Alle umfallen', s: 'Herzstillstand für alle', a: () => DUMMIES.forEach(d => { if (!d.dead) { d.lastHitBy = 'panel'; d.die('herz'); } }), red: 1 },
    { ic: '🤯', t: 'Köpfe platzen', s: 'einer nach dem anderen', a: () => { let i = 0; DUMMIES.filter(d => !d.dead).forEach(d => setTimeout(() => { const h = d.part(2); if (h && h.alive) explodePiece(h, _u, 'panel', 1.2); }, 250 * i++)); }, red: 1 },
    { ic: '🔥', t: 'Alle anzünden', s: 'Grillfest', a: () => DUMMIES.forEach(d => { const c = d.part(1); if (c && !d.dead) ignite(c, 7); }), red: 1 },
    { ic: '🧹', t: 'Leichen wegräumen', s: 'Reste und Brocken weg', a: () => { DUMMIES.filter(d => d.dead).forEach(d => d.dispose()); for (const d of DUMMIES) for (const pc of d.pieces.slice()) if (pc.alive && pc.group !== d.coreGroup) { removePiece(pc); d.freeBones.push(pc.bone); d.pieces.splice(d.pieces.indexOf(pc), 1); d.dirty = true; } clearGibs(); clearMaggots(); clearNails(); } },
    { ic: '🧽', t: 'Blut wegwischen', s: 'Boden und Wände', a: () => clearDecals() },
    { ic: '🔄', t: 'Alles zurücksetzen', s: 'frische Halle', a: () => resetHall(), red: 1 },
  ],
  welt: [
    { ic: '🐌', t: 'Zeitlupe', s: 'alles langsam', k: 'slow' },
    { ic: '⏸️', t: 'Zeit anhalten', s: 'schneiden – dann loslassen', k: 'timeStop' },
    { ic: '🌍', t: 'Schwerkraft', s: 'Mond, schwerelos …', v: 'grav', vals: [0, 1, 2, 3], names: GRAVS.map(g => g.n) },
    { ic: '🧱', t: 'Presse', s: '40 Tonnen', k: 'press' },
    { ic: '⚙️', t: 'Häcksler', s: 'frisst alles', k: 'shred' },
    { ic: '💡', t: 'Licht aus', s: 'nur ihre Augen leuchten', k: 'dark' },
    { ic: '😱', t: 'Schockmomente', s: 'ab und zu … Überraschung', k: 'scares' },
    { ic: '🩸', t: 'Blutregen', s: 'von der Decke', a: () => { GAME.bloodRain = 6; } },
  ],
  spieler: [
    { ic: '🛡️', t: 'Unverwundbar', s: 'aus = Dummies können dich töten', k: 'god' },
    { ic: '♾️', t: 'Unendlich Munition', s: 'kein Nachladen', k: 'infAmmo' },
    { ic: '🦘', t: 'Supersprung', s: 'hoch hinaus', k: 'superJump' },
    { ic: '❤️', t: 'Heilen', s: 'volle Gesundheit', a: () => { PLAYER.hp = 100; } },
    { ic: '🏠', t: 'Zurück zum Start', s: 'an den Eingang', a: () => { PLAYER.pos.copy(WORLD.spawn); PLAYER.vel.set(0, 0, 0); } },
    { ic: '⭐', t: 'Aufgaben', s: stars() + ' / ' + TASKS.length + ' geschafft', a: () => { hideOv('panel'); renderTasks(); showOv('tasks'); } },
  ],
};
function renderPanel() {
  for (const b of $('ptabs').children) b.classList.toggle('on', b.dataset.t === panelTab);
  const body = $('pbody'); body.innerHTML = '';
  for (const it of PANEL[panelTab]) {
    const b = document.createElement('button'); b.className = 'pbtn' + (it.k ? ' tog' : '') + (it.v ? ' val' : '') + (it.red ? ' red' : '');
    const sub = it.t === 'Aufgaben' ? stars() + ' / ' + TASKS.length + ' geschafft' : it.s;
    b.innerHTML = `<i>${it.ic}</i><span>${it.t}<small>${sub}</small></span>`;
    const sync = () => {
      if (it.k) b.classList.toggle('on', !!GAME.opt[it.k]);
      if (it.v) b.dataset.v = it.names ? it.names[GAME.opt[it.v]] : GAME.opt[it.v];
    };
    sync();
    b.addEventListener('click', () => {
      sfx.ui();
      if (it.k) { GAME.opt[it.k] = !GAME.opt[it.k]; applyOpt(it.k); }
      else if (it.v) { const i = it.vals.indexOf(GAME.opt[it.v]); GAME.opt[it.v] = it.vals[(i + 1) % it.vals.length]; applyOpt(it.v); }
      else if (it.a) { it.a(); b.animate([{ background: '#5a4a10' }, { background: '#24262e' }], { duration: 400 }); }
      sync();
    });
    body.appendChild(b);
  }
}
function applyOpt(k) {
  const o = GAME.opt;
  if (k === 'grav') PHYS.gScale = GRAVS[o.grav].v;
  if (k === 'press') WORLD.press.on = o.press;
  if (k === 'shred') WORLD.shred.on = o.shred;
  if (k === 'god' || k === 'aggro' || k === 'scares' || k === 'infAmmo') save();
  if (k === 'god') $('hp').classList.toggle('hidden', o.god);
  if (k === 'scares' && o.scares) GAME.scareT = RR(60, 140);
}
function resetHall() {
  WEP.grab = null; WEP.skewer = null; releaseAll();
  for (const d of DUMMIES.slice()) d.dispose();
  for (const p of WORLD.props.slice()) p.remove();
  for (const L of LINKS.slice()) removeLink(L);
  for (const pc of PIECES.slice()) removePiece(pc);
  WEP.grenades.length = 0;
  clearProjectiles(); clearShells();
  clearDecals(); clearGibs(); clearMaggots(); clearNails(); clearSmokeFire(); FX.blood.a.length = 0;
  WORLD.shred.eaten.clear();
  spawnDefaultProps();
  spawnDefaultDummies();
  if (BLOOD_ON) oldStains();
}
function spawnDefaultDummies() {
  const spots = [[-3, -3], [4, -2], [-8, 2], [9, 1], [-2, -11], [12, -3]];
  for (const s of spots) new Dummy(scene, s[0] + RR(-0.5, 0.5), s[1] + RR(-0.5, 0.5), RR(0, TAU));
}
function oldStains() {
  for (let i = 0; i < 14; i++) addDecal(new V3(RR(-18, 18), 0.003, RR(-12, 12)), _u, RR(0.5, 1.6), 0);
  for (let i = 0; i < 5; i++) addDecal(new V3(RR(-12, -8), RR(0.4, 2.8), WORLD.bounds.z0 + 0.51), new V3(0, 0, 1), RR(0.4, 0.9), 0);
  for (let i = 0; i < 4; i++) addDecal(new V3(18.78 - 0.01, RR(0.5, 2.5), RR(-2.5, 2.5)), new V3(-1, 0, 0), RR(0.5, 1.1), 0);
}

// ---------- Aufgaben & Waffen-Menü ----------
function renderTasks() {
  const L = $('taskList'); L.innerHTML = '';
  for (const t of TASKS) {
    const v = Math.min(t.goal, GAME.stats[t.stat] || 0), done = !!GAME.done[t.id];
    const d = document.createElement('div'); d.className = 'task' + (done ? ' done' : '');
    d.innerHTML = `<span class="ti">${done ? '⭐' : t.ic}</span><div><b>${t.name}</b>${t.text}${t.reward ? `<div class="rw">Belohnung: ${t.reward[2]}</div>` : ''}<div class="bar"><i style="width:${v / t.goal * 100}%"></i></div></div><b>${v}/${t.goal}</b>`;
    L.appendChild(d);
  }
}
let THUMBS = [];
function renderWeapons() {
  const G = $('wgrid'); G.innerHTML = '';
  let lastCat = -1;
  WEAPONS.forEach((w, i) => {
    if (w.cat !== lastCat) { lastCat = w.cat; const h = document.createElement('div'); h.className = 'wcat'; h.innerHTML = `<kbd>${w.cat + 1}</kbd>${CATS[w.cat]}`; G.appendChild(h); }
    const c = document.createElement('div'); c.className = 'wcard' + (i === WEP.cur ? ' on' : '');
    c.innerHTML = `<img alt="" src="${THUMBS[i] || ''}"><b>${w.icon} ${w.name}</b><small class="wi">${w.info || ''}</small>`;
    const sk = SKINS[w.id];
    if (sk) {
      const row = document.createElement('div'); row.className = 'sk';
      for (const s of sk) {
        const unlocked = !s.task || GAME.done[s.task];
        const b = document.createElement('button'); b.textContent = (unlocked ? '' : '🔒 ') + s.name;
        if ((WEP.skins[w.id] || 'std') === s.id) b.classList.add('on'); if (!unlocked) b.classList.add('lk');
        b.addEventListener('click', (e) => { e.stopPropagation(); if (!unlocked) { const t = TASKS.find(t => t.id === s.task); pop('🔒 ' + (t ? t.name : ''), 's'); return; } WEP.skins[w.id] = s.id; if (WEP.cur === i) selectWeapon(i, true); renderWeapons(); save(); });
        row.appendChild(b);
      }
      c.appendChild(row);
    }
    c.addEventListener('click', () => { selectWeapon(i); hideOv('weap'); });
    G.appendChild(c);
  });
}
function makeThumbs() {
  const W = 192, H = 112;
  const rt = new T.WebGLRenderTarget(W, H);
  const sc = new T.Scene(); sc.add(new T.HemisphereLight('#ffffff', '#554433', 1.6)); const dl = new T.DirectionalLight('#fff', 1.6); dl.position.set(1, 2, 1); sc.add(dl);
  const cam = new T.PerspectiveCamera(30, W / H, 0.01, 20);
  const buf = new Uint8Array(W * H * 4);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  THUMBS = WEAPONS.map(w => {
    const grp = vmBuild(w.id, WEP.skins[w.id] || 'std', true);
    grp.rotation.set(0.25, -PI / 2 + 0.35, 0);
    sc.add(grp); grp.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(grp), c = box.getCenter(new V3()), s = box.getSize(new V3()).length();
    cam.position.set(c.x, c.y + s * 0.15, c.z + s * 1.75); cam.lookAt(c);
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sc, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, W, H, buf);
    const img = g.createImageData(W, H);
    for (let y = 0; y < H; y++) img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    g.clearRect(0, 0, W, H); g.putImageData(img, 0, 0);
    sc.remove(grp); grp.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    return cv.toDataURL();
  });
  renderer.setRenderTarget(null); renderer.setClearColor(0x0a0b0f, 1); rt.dispose();
}

// ---------- HUD ----------
function updWeaponHud() {
  const w = weaponDef();
  $('wName').textContent = w.icon + ' ' + w.name;
  $('bWeapIc').textContent = w.icon; $('bWeapNm').textContent = w.name;
}
let hudT = 0;
function updHud(dt) {
  hudT -= dt; if (hudT > 0) return; hudT = 0.1;
  const w = weaponDef();
  let a = '';
  if (w.modeName) a = '<small>' + w.modeName() + '</small>';
  else if (w.id === 'lasergun') a = '<small>' + (WEP.over ? 'ÜBERHITZT' : 'Hitze ' + Math.round((WEP.heat || 0) * 100) + '%') + '</small>';
  else if (w.id === 'c4') a = '<small>' + STUCK.filter(s => s.c4).length + ' gelegt</small>';
  else if (w.mag) a = GAME.opt.infAmmo ? '∞' : (WEP.reloadT > 0 ? '<small>LÄDT …</small>' : `${WEP.ammo[w.id]}<small> / ${w.mag}</small>`);
  else if (w.kind === 'throw') a = WEP.charge >= 0 ? '<small>' + '▮'.repeat(1 + Math.floor(Math.min(1, WEP.charge / 0.9) * 6)) + '</small>' : '<small>∞</small>';
  $('wAmmo').innerHTML = a;
  $('sKills').textContent = GAME.stats.kills; $('sParts').textContent = GAME.stats.parts; $('sStars').textContent = stars();
  $('hpBar').style.width = PLAYER.hp + '%';
  $('vign').style.opacity = PLAYER.hurtT > 0 ? Math.min(1, PLAYER.hurtT * 2) * (GAME.opt.god ? 0.35 : 1) : (!GAME.opt.god && PLAYER.hp < 35 ? 0.35 : 0);
  $('dark').style.opacity = 1 - GAME.light;
  const near = UI.nearPult() && !anyOverlay();
  const pr = $('prompt');
  if (near) { pr.classList.remove('hidden'); pr.innerHTML = INPUT.touch ? '🎛️ Tippen: Panel öffnen' : '🎛️ Panel öffnen <kbd>E</kbd>'; } else pr.classList.add('hidden');
}

// ---------- Licht & Schockmomente ----------
function flashLight(p, k) { GAME.flash = Math.max(GAME.flash, 0.18 * k); }
function updLight(dt) {
  let target = GAME.opt.dark ? 0.1 : 1;
  const sc = GAME.scare;
  if (sc) {
    sc.t += dt;
    if (sc.ph === 0) { target = Math.random() < 0.5 ? 0.15 : 1; if (sc.t > 1.3) { sc.ph = 1; sc.t = 0; sfx.powerDown(); ambienceLevel(0.04, 0); } }
    else if (sc.ph === 1) { target = 0.03; if (sc.t > 0.6 && !sc.w) { sc.w = 1; sfx.whisper(); } if (sc.t > 1.3 && !sc.hb) { sc.hb = 1; sfx.heartbeat(); setTimeout(() => sfx.heartbeat(), 700); } if (sc.t > 2.8) { sc.ph = 2; sc.t = 0; jumpScare(); } }
    else { target = 1; if (sc.t > 0.3) { GAME.scare = null; ambienceLevel(0.1, 0.05); } }
  } else if (GAME.opt.scares && GAME.state === 'play') {
    GAME.scareT -= dt;
    if (GAME.scareT <= 0) { GAME.scareT = RR(170, 320); GAME.scare = { ph: 0, t: 0 }; }
  }
  GAME.light = sc && sc.ph === 2 ? 1 : damp(GAME.light, target, sc ? 30 : 3, dt);
  GAME.flash = Math.max(0, GAME.flash - dt);
  const L = clamp(GAME.light + GAME.flash * 4, 0, 2.5);
  hemi.intensity = 1.05 * L + 0.04; sun.intensity = 1.5 * L;
  WORLD.glow.material.color.setScalar(clamp(GAME.light, 0.08, 1));
  scene.fog.color.setRGB(0.05 * L + 0.01, 0.05 * L + 0.01, 0.065 * L + 0.012);
  renderer.setClearColor(scene.fog.color, 1);
}
function jumpScare() {
  camera.getWorldDirection(_wf); _wf.y = 0; _wf.normalize();
  const p = PLAYER.pos.clone().addScaledVector(_wf, 1.5);
  const B = WORLD.bounds; p.x = clamp(p.x, B.x0 + 0.6, B.x1 - 0.6); p.z = clamp(p.z, B.z0 + 0.6, B.z1 - 0.6);
  const d = new Dummy(scene, p.x, p.z, Math.atan2(PLAYER.pos.x - p.x, PLAYER.pos.z - p.z), { look: 3 });
  d.zombie = 1; d.tilt = 0.6; d.tiltTarget = 0.6; d.voice = 0.65;
  if (BLOOD_ON) { const h = d.pieces[2]; bloodify(h, new V3(0, 0.1, 0.1), 0.25, 1); d.dirty = true; }
  sfx.sting(); sfx.scream(p, 0.6, 1.4);
  PLAYER.hurtT = 0.4;
  setTimeout(() => { if (!d.dead) d.zombie = 0; }, 9000);
}

// ---------- Qualität ----------
function setQuality(q, silent) {
  GAME.q = q;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, [1, 1.25, 1.5][q]));
  renderer.setSize(innerWidth, innerHeight, false);
  sun.castShadow = q > 0;
  sun.shadow.mapSize.set(q === 2 ? 1024 : 512, q === 2 ? 1024 : 512);
  if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  FXQ.blood = [260, 480, 700][q]; FXQ.decals = [160, 300, 420][q]; FXQ.gibs = [60, 100, 140][q]; FXQ.fire = [140, 240, 320][q];
  syncSegs(); if (!silent) save();
}
function syncSegs() {
  for (const b of $('segGfx').children) b.classList.toggle('on', +b.dataset.v === GAME.q);
  for (const b of $('segSnd').children) b.classList.toggle('on', (b.dataset.v === '1') === AU.on);
  $('bSnd1').textContent = AU.on ? '🔊 Ton an' : '🔇 Ton aus';
  $('bGfx1').textContent = '🖥️ Grafik: ' + ['Niedrig', 'Mittel', 'Hoch'][GAME.q];
}
const perf = { acc: 0, n: 0, t: 0, low: 0 };
function autoQuality(dt) {
  perf.acc += dt; perf.n++; perf.t += dt;
  if (perf.t > 3) {
    const avg = perf.acc / perf.n; perf.acc = 0; perf.n = 0; perf.t = 0;
    if (IS_TEST) $('fps').textContent = Math.round(1 / avg) + ' fps · ' + DUMMIES.length + ' Dummies · ' + PIECES.length + ' Teile · ' + renderer.info.render.calls + ' Draws';
    if (avg > 1 / 34 && GAME.q > 0 && GAME.state === 'play') { perf.low++; if (perf.low >= 2) { setQuality(GAME.q - 1); perf.low = 0; pop('Grafik automatisch gesenkt', 's'); } }
    else perf.low = 0;
  }
}

// ---------- Simulation ----------
let physAcc = 0;
function simulate(dt, menu) {
  const o = GAME.opt;
  const tsc = o.slow ? 0.3 : 1;
  const wdt = o.timeStop ? 0 : dt * tsc * (menu ? 1 : juiceTime(dt));
  GAME.t += dt;
  const optAI = menu ? { ai: true, aggro: false, freeze: false } : o;
  if (wdt > 0) {
    physAcc += wdt;
    let n = 0;
    while (physAcc >= PHYS.dt && n < 4) { physStep(PHYS.dt); worldAfterPhysics(); physAcc -= PHYS.dt; n++; }
    if (n >= 4) physAcc = 0;
    for (const d of DUMMIES.slice()) d.update(wdt, GAME.t, optAI, PLAYER);
    // zuckende Reste
    for (const pc of PIECES) if (pc.twitch > 0) { pc.twitch -= wdt; if (Math.random() < wdt * 6) impulseAt(pc, pieceCenter(pc, _wa), _wb.set(RR(-1, 1), RR(0.3, 1.2), RR(-1, 1)).multiplyScalar(pc.mass * 0.7)); }
    updWorld(wdt, GAME.t, o);
  } else for (const d of DUMMIES) if (d.dirty) d.rebuild();
  WEP.wdt = wdt;
  if (!menu) {
    updPlayer(dt, camera);
    updWeapons(dt, camera, PLAYER, INPUT);
    applyShake(camera, dt);
    // Zielfernrohr: Sichtfeld enger
    const fov = camera.userData.baseFov / WEP.zoomT;
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    document.body.classList.toggle('scoped', WEP.zoomT > 2.5);
  } else {
    menuAng += dt * 0.06;
    camera.position.set(Math.sin(menuAng) * 13, 4.2, Math.cos(menuAng) * 9);
    camera.lookAt(0, 1.2, 0); camera.updateMatrixWorld();
    AU.listener.p.copy(camera.position);
  }
  // Blutregen
  if (GAME.bloodRain > 0) { GAME.bloodRain -= dt; if (BLOOD_ON) for (let i = 0; i < 6; i++) spawnBlood(new V3(PLAYER.pos.x + RR(-10, 10), 8.5, PLAYER.pos.z + RR(-10, 10)), new V3(0, -2, 0), 2, 0.2, 1.3, 0); }
  updFX(wdt, GAME.t);
  if (!menu) updJuice(dt, wdt);
  for (const d of DUMMIES) d.syncBones();
  syncProps();
  const eyes = []; for (const d of DUMMIES) for (const e of d.eyes) eyes.push(e);
  updEyes(eyes, GAME.light < 0.5);
  // Leichen begrenzen, Nachschub
  const Q = QMAX[GAME.q];
  const dead = DUMMIES.filter(d => d.dead);
  if (dead.length > Q.corpses) dead.sort((a, b) => b.deadT - a.deadT)[0].dispose();
  const alive = DUMMIES.length - dead.length;
  if (!menu && o.refill && alive < o.minAlive && DUMMIES.length < Q.dum + Q.corpses) {
    GAME.refillT -= dt;
    if (GAME.refillT <= 0) { GAME.refillT = 2.5; const d = new Dummy(scene, 6 + RR(-2.5, 2.5), WORLD.bounds.z1 - 1.2, PI + RR(-0.3, 0.3)); d.state = 'wander'; d.goal.set(RR(-8, 8), 0, RR(-6, 4)); }
  }
  // Dauer-Geräusche
  let burning = 0; for (const d of DUMMIES) burning += d.burning;
  loopSet('burn', Math.min(0.4, burning * 0.05), PLAYER.pos);
  loopSet('shred', WORLD.shred.on ? 0.06 + (WORLD.grindT > 0 ? 0.5 : 0) : 0, _wa.set(WORLD.shred.x, 1, WORLD.shred.z));
  if (!menu) updLight(dt); else { GAME.light = 1; updLight(0); }
  // Speichern
  if (!menu) { GAME.saveT -= dt; if (GAME.saveT <= 0) { GAME.saveT = 10; save(); } }
}

// ---------- Start ----------
function startGame() {
  audioInit();
  GAME.state = 'play';
  hideOv('start');
  PLAYER.respawn();
  if (GAME.savedW != null) { selectWeapon(GAME.savedW, true); GAME.savedW = null; }
  updWeaponHud();
  $('hp').classList.toggle('hidden', GAME.opt.god);
  refreshPause();
  if (!localStorage_seenHow()) { showOv('how'); }
}
let seenHow = false;
function localStorage_seenHow() { const s = seenHow || GAME.stats.kills > 0; seenHow = true; return s; }
function toMenu() {
  save(); GAME.state = 'menu'; ovStack = []; OVS.forEach(id => $(id).classList.add('hidden')); showOv('start'); releaseAll(); updStartScreen();
}
function updStartScreen() {
  const s = stars();
  $('startStars').innerHTML = `⭐ <b>${s}</b> / ${TASKS.length} Aufgaben &nbsp; 💀 <b>${GAME.stats.kills}</b> Dummies erledigt`;
  $('bPlayTxt').textContent = GAME.stats.kills > 0 ? 'Weiterspielen' : 'Playground';
}

function init() {
  readSettings();
  BLOOD_ON = BLOOD_ON; // (Plyon-Wert oder Standard)
  load();
  AU.on = AU.on !== false;
  const canvas = $('game');
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    if (!renderer.capabilities.isWebGL2) throw new Error('WebGL2 fehlt');
  } catch (e) { $('noGL').classList.remove('hidden'); $('start').classList.add('hidden'); return; }
  renderer.shadowMap.enabled = true; renderer.info.autoReset = false; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.outputColorSpace = T.SRGBColorSpace;
  scene = new T.Scene();
  scene.fog = new T.Fog('#0e0f14', 22, 62);
  camera = new T.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 120); camera.userData.baseFov = 70;
  scene.add(camera);
  hemi = new T.HemisphereLight('#d8e0f0', '#3a3530', 1.05); scene.add(hemi);
  sun = new T.DirectionalLight('#fff1dc', 1.5); sun.position.set(-8, 16, 6); sun.target.position.set(0, 0, 0);
  const sc = sun.shadow.camera; sc.left = -24; sc.right = 24; sc.top = 18; sc.bottom = -18; sc.near = 1; sc.far = 45;
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  initFX(scene, camera, 2);
  buildWorld(scene);
  initProps(scene);
  spawnDefaultProps();
  initWeapons(scene);
  initJuice(scene);
  hooks.preSolve = () => { for (const d of DUMMIES) d.drive(); };
  PLAYER.opt = GAME.opt;
  PHYS.gScale = GRAVS[GAME.opt.grav].v;
  WORLD.spawnYaw = 0;
  spawnDefaultDummies();
  if (BLOOD_ON) oldStains();
  setQuality(GAME.q, true);
  try { makeThumbs(); } catch (e) { THUMBS = []; }
  setupInput(canvas, UI);
  wireUI();
  updStartScreen(); syncSegs();
  showOv('start');
  addEventListener('resize', onResize); onResize();
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); $('lost').classList.remove('hidden'); GAME.lost = true; });
  canvas.addEventListener('webglcontextrestored', () => { location.reload(); });
  document.addEventListener('visibilitychange', () => {
    GAME.hidden = document.hidden;
    if (document.hidden) { if (GAME.state === 'play' && !ovStack.includes('pause')) openPause(); if (AU.ctx) AU.ctx.suspend(); }
    else if (AU.ctx && !GAME.panic) AU.ctx.resume();
  });
  if (IS_TEST) $('fps').classList.remove('hidden');
  window.__dm = { GAME, PLAYER, DUMMIES, PIECES, WEP, startGame, selectWeapon, weaponPress, weaponAlt, spawnDummyAt, camera, explodePiece, cutPiece, renderer, PANEL, setPanic };
  last = performance.now();
  requestAnimationFrame(frame);
}
function onResize() {
  if (!renderer) return;
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.userData.baseFov = camera.aspect < 0.8 ? 78 : 70;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight, false);
}
function wireUI() {
  const click = (id, fn) => $(id).addEventListener('click', () => { audioInit(); sfx.ui(); fn(); });
  click('bPlay', startGame);
  click('bHow', () => showOv('how')); click('bHow2', () => showOv('how'));
  click('bTasks', () => { renderTasks(); showOv('tasks'); }); click('bTasks2', () => { renderTasks(); showOv('tasks'); });
  click('bResume', resume); click('bMenu', toMenu); click('bRespawn', respawn);
  click('bPause', openPause);
  click('bWeap', () => UI.toggleWeapons());
  click('bPanel', () => UI.togglePanel());
  $('prompt').addEventListener('click', () => UI.togglePanel());
  click('bSnd1', () => { audioSetOn(!AU.on); syncSegs(); save(); });
  click('bGfx1', () => setQuality((GAME.q + 1) % 3));
  for (const b of $('segSnd').children) b.addEventListener('click', () => { audioInit(); audioSetOn(b.dataset.v === '1'); syncSegs(); save(); });
  for (const b of $('segGfx').children) b.addEventListener('click', () => setQuality(+b.dataset.v));
  for (const b of $('ptabs').children) b.addEventListener('click', () => { sfx.ui(); panelTab = b.dataset.t; renderPanel(); });
  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => { sfx.ui(); hideOv(b.dataset.close); }));
  // Overlays dürfen nicht durch die Spielfläche greifen
  document.querySelectorAll('.ov').forEach(o => o.addEventListener('pointerdown', (e) => e.stopPropagation()));
}

let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000; last = now;
  if (!(dt > 0)) dt = 0.016; dt = Math.min(dt, 0.05);
  if (GAME.lost || GAME.hidden) return;
  if (GAME.panic) return;
  const menu = GAME.state === 'menu';
  if (!GAME.paused) simulate(dt, menu);
  if (!menu && !GAME.paused) updHud(dt);
  autoQuality(dt);
  renderer.info.reset();
  renderer.render(scene, camera);
  if (!menu) {
    renderer.autoClear = false; renderer.clearDepth();
    renderer.render(WEP.vmScene, WEP.vmCam);
    renderer.autoClear = true;
  }
}
init();
