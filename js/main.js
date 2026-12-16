// BURNT OUT IN OLD TOWN — vertical slice.
// Explore a rain-soaked HD-2D district in a tilted Zelda-style view; step into an
// ambush and the camera drops behind real cover for an arcade rail-gun fight.
import * as THREE from '../vendor/three.module.js';
import * as SP from './sprites.js';
import { buildWorld, updateWorldAnim, roofY } from './world.js';
import { initAudio, sfx, music, setMuted, isMuted } from './audio.js';
import * as RPG from './rpg.js';

const $ = (id) => document.getElementById(id);
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const rand = (a, b) => a + Math.random() * (b - a);

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x15112a);
scene.fog = new THREE.FogExp2(0x1b1633, 0.02);
const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 240);
scene.add(new THREE.AmbientLight(0x5a5a8a, 1.1));
scene.add(new THREE.HemisphereLight(0x6070b0, 0x281828, 0.9));
const moon = new THREE.DirectionalLight(0x9fb0ff, 0.9); moon.position.set(-30, 50, 20); scene.add(moon);
const lightPool = [];
for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xffb070, 40, 16, 1.6); scene.add(l); lightPool.push(l); }
const flashLight = new THREE.PointLight(0xffd08a, 0, 10, 1.5); scene.add(flashLight);
const fxLight = new THREE.PointLight(0xff7a30, 0, 14, 1.5); scene.add(fxLight);
const fillLight = new THREE.PointLight(0xc8c0ff, 0, 34, 1.0); scene.add(fillLight); // softly lights enemies facing you in fights

// Hand-drawn city tiles (assets/tiles); the world falls back to code-painted walls if any are missing.
const TILE_NAMES = ['brick', 'stone', 'brick-lit', 'brick-dark', 'brick-boarded', 'shop', 'asphalt', 'sidewalk', 'brick-lit-glow', 'shop-glow'];
// optional extras: each is used where present, and code-painted otherwise
const TILE_EXTRA = ['plaster-lit', 'plaster-dark', 'plaster-lit-glow', 'cobble', 'planks', 'slate', 'grime', 'iron', 'water'];
const PROP_NAMES = ['dumpster-front', 'dumpster-side', 'crate', 'fishcrates', 'barrel', 'newsstand', 'police', 'hearse',
  'ropepost', 'net', 'bollard', 'lanternpost', 'lanternpost-glow', 'pots', 'boat', 'bargeside', 'bargeside-glow', 'ferrysign'];
const WORLD_ART = ['church', 'church-glow', 'ward', 'sky'];
const tileImgs = {}, extraImgs = {};
const loadInto = (dict, key, src) => new Promise((ok) => {
  const i = new Image();
  i.onload = () => { const c = SP.canvas(i.width, i.height); c.getContext('2d').drawImage(i, 0, 0); dict[key] = c; ok(); };
  i.onerror = () => ok(); i.src = src;
});
await Promise.all([...TILE_NAMES.map((n) => loadInto(tileImgs, n, `assets/tiles/${n}.png`)),
  ...TILE_EXTRA.map((n) => loadInto(extraImgs, n, `assets/tiles/${n}.png`)), ...PROP_NAMES.map((n) => loadInto(extraImgs, 'prop:' + n, `assets/props/${n}.png`)), ...WORLD_ART.map((n) => loadInto(extraImgs, 'world:' + n, `assets/world/${n}.png`))]);
const W = buildWorld(scene, Object.keys(tileImgs).length === TILE_NAMES.length ? Object.assign(tileImgs, extraImgs) : null, extraImgs);
// night sky: a band of hand-drawn sky around the camera, beyond the fog
let sky = null;
if (extraImgs['world:sky']) {
  const t = new THREE.CanvasTexture(extraImgs['world:sky']); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.x = 4;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  const R = 200, Hh = 2 * Math.PI * R / 4 * 192 / 512;
  sky = new THREE.Mesh(new THREE.CylinderGeometry(R, R, Hh, 48, 1, true), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false, color: 0xb8b0c8 }));
  sky.userData.h = Hh; sky.renderOrder = -10; scene.add(sky);
}

// ---------------------------------------------------------------- sprites
function texFrom(c) {
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
function kit(atlas, ppm = 20) {
  const geo = new THREE.PlaneGeometry(atlas.fw / ppm, atlas.fh / ppm);
  geo.translate(0, atlas.fh / ppm / 2, 0);
  return { atlas, map: texFrom(atlas.canvas), glow: texFrom(atlas.glow), geo, h: atlas.fh / ppm };
}
// Hand-made sprite sheets (assets/sprites). Each loads its colour sheet + glow sheet;
// if one fails to load, the code-painted version is used instead.
function loadImg(src) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; }); }
async function sheetAtlas(name, meta) {
  const [img, glow] = await Promise.all([loadImg(`assets/sprites/${name}.png`), loadImg(`assets/sprites/${name}-glow.png`)]);
  const W = img.width, H = img.height, c = SP.canvas(W, H), g = SP.canvas(W, H);
  c.getContext('2d').drawImage(img, 0, 0); g.getContext('2d').drawImage(glow, 0, 0);
  const d = c.getContext('2d').getImageData(0, 0, W, H).data, mask = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) mask[i] = d[i * 4 + 3] > 0 ? 1 : 0;
  return { canvas: c, glow: g, mask, fw: meta.fw, fh: meta.fh, n: meta.n, W };
}
const ART = { cole: 2.05, zombie: 1.95, vampire: 1.9, ghoul: 1.75, wraith: 2.0, sanguine: 3.0, towns: 1.8, folk: 1.8, chapel: 1.85, drowned: 1.95, count: 3.0 }; // world height (m) of each sheet's frame
const loaded = {};
try {
  const meta = await (await fetch('assets/sprites/sprites.json')).json();
  await Promise.all(Object.keys(ART).map(async (k) => { try { loaded[k] = kit(await sheetAtlas(k, meta[k]), meta[k].fh / ART[k]); } catch (e) { console.warn('sprite', k, e); } }));
} catch (e) { console.warn('sprites.json', e); }
const KIT = {
  player: loaded.cole || kit(SP.playerAtlas()), marrow: loaded.towns || kit(SP.detectiveAtlas()), teodor: loaded.towns || kit(SP.vendorAtlas()),
  zombie: loaded.zombie || kit(SP.zombieAtlas()), ghoul: loaded.ghoul || kit(SP.ghoulAtlas()), vampire: loaded.vampire || kit(SP.vampireAtlas()),
  wraith: loaded.wraith || kit(SP.wraithAtlas()), boss: loaded.sanguine || kit(SP.bossAtlas()),
  maggie: loaded.folk || kit(SP.vendorAtlas()), finn: loaded.folk || kit(SP.ferrymanAtlas()),
  agnes: loaded.chapel || kit(SP.nunAtlas()), grub: loaded.chapel || kit(SP.ferrymanAtlas()),
};
// the Drowned has its own sheet (rise, walk A/B, raise, swipe, spit, hurt); without it, a tinted zombie
KIT.drowned = loaded.drowned || KIT.zombie;
KIT.count = loaded.count || (loaded.vampire ? kit(loaded.vampire.atlas, loaded.vampire.atlas.fh / 2.9) : kit(SP.vampireAtlas(), 36 / 2.9));
// Cole v2 sheet: walk 6 frames front (0-5), back (6-11), right (12-17); idle breathing 18-21, hurt 22, cast 23
const COLE6 = !!loaded.cole && loaded.cole.atlas.n === 24;
const DROWNED_MAP = loaded.drowned ? [1, 2, 3, 4, 6, 5] : null; // generic walkA, walkB, raise, swipe, hurt, spit -> sheet
function makeSprite(k) {
  const map = k.map.clone(), glow = k.glow.clone();
  const mat = new THREE.MeshLambertMaterial({ map, emissiveMap: glow, emissive: 0xffffff, transparent: true, alphaTest: 0.01 });
  const m = new THREE.Mesh(k.geo, mat);
  m.userData.spr = { k, map, glow, frame: -1, flip: false };
  setFrame(m, 0, false);
  scene.add(m);
  return m;
}
function setFrame(m, i, flip) {
  const s = m.userData.spr, n = s.k.atlas.n;
  if (s.frame === i && s.flip === flip) return;
  for (const t of [s.map, s.glow]) { t.repeat.x = (flip ? -1 : 1) / n; t.offset.x = (flip ? i + 1 : i) / n; }
  s.frame = i; s.flip = flip;
}
// pixel-accurate hit test on a sprite intersection; returns {ok, fy} (fy: 0 top .. 1 bottom)
function spriteHit(hit) {
  const s = hit.object.userData.spr; if (!s || !hit.uv) return { ok: true, fy: 0.5 };
  const a = s.k.atlas;
  let fx = Math.floor(hit.uv.x * a.fw); if (s.flip) fx = a.fw - 1 - fx;
  const fy = Math.floor((1 - hit.uv.y) * a.fh);
  if (fx < 0 || fy < 0 || fx >= a.fw || fy >= a.fh) return { ok: false };
  return { ok: !!a.mask[fy * a.W + s.frame * a.fw + fx], fy: fy / a.fh };
}

function iconTex(name) {
  return new THREE.TextureLoader().load(`assets/icons/${name}.png`, (t) => { t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; });
}
// soft round shadow under characters
const SHADOW_TEX = (() => { const c = SP.canvas(32, 32), g = c.getContext('2d'); const gr = g.createRadialGradient(16, 16, 2, 16, 16, 16); gr.addColorStop(0, 'rgba(0,0,0,0.85)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
const SHADOW_GEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
function makeShadow(w, d = w * 0.55) { const m = new THREE.Mesh(SHADOW_GEO, new THREE.MeshBasicMaterial({ map: SHADOW_TEX, transparent: true, depthWrite: false, opacity: 0.55 })); m.scale.set(w, 1, d); m.renderOrder = 1; scene.add(m); return m; }
const glowMat = (color, op = 1) => new THREE.SpriteMaterial({ map: W.glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op });

// ---------------------------------------------------------------- sprite effects (assets/fx: 8 rows x 4 frames)
const FX = await (async () => {
  try {
    const meta = await (await fetch('assets/fx/fx.json')).json();
    const t = await new THREE.TextureLoader().loadAsync('assets/fx/fx.png');
    t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
    return { t, meta };
  } catch (e) { console.warn('fx', e); return null; }
})();
const fxList = [];
function fx(name, pos, size = 1.2, dur = 0.4, add = false) {
  if (!FX) return; const row = FX.meta.rows.indexOf(name); if (row < 0) return;
  const R = FX.meta.rows.length, map = FX.t.clone();
  map.repeat.set(1 / 4, 1 / R); map.offset.set(0, 1 - (row + 1) / R);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
  s.scale.set(size * FX.meta.cw / FX.meta.ch, size, 1); s.position.copy(pos); s.renderOrder = 3; s.material.rotation = 0;
  scene.add(s); fxList.push({ s, map, t: 0, dur });
}
function updateFx(dt) {
  for (const f of fxList.slice()) {
    f.t += dt; const k = Math.floor(f.t / f.dur * 4);
    if (k >= 4) { scene.remove(f.s); f.s.material.dispose(); f.map.dispose(); fxList.splice(fxList.indexOf(f), 1); continue; }
    f.map.offset.x = k / 4;
  }
}

// ---------------------------------------------------------------- particles
const PN = 500;
const pGeo = new THREE.BufferGeometry();
const pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 3);
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const points = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.13, vertexColors: true, sizeAttenuation: true, fog: true }));
points.frustumCulled = false; scene.add(points);
const parts = []; for (let i = 0; i < PN; i++) { parts.push({ life: 0, v: V3(), g: 1 }); pPos[i * 3 + 1] = -999; }
let pIdx = 0;
function burst(pos, color, n, speed = 4, up = 2, grav = 9, life = 0.7) {
  const c = new THREE.Color(color);
  for (let k = 0; k < n; k++) {
    const i = pIdx = (pIdx + 1) % PN, p = parts[i];
    p.life = life * rand(0.6, 1.2); p.g = grav;
    p.v.set(rand(-1, 1), rand(0, 1) * up / Math.max(1, speed) + rand(-0.3, 0.6), rand(-1, 1)).normalize().multiplyScalar(speed * rand(0.4, 1));
    p.v.y += up * rand(0.2, 1);
    pPos[i * 3] = pos.x; pPos[i * 3 + 1] = pos.y; pPos[i * 3 + 2] = pos.z;
    const j = rand(0.75, 1.15); pCol[i * 3] = c.r * j; pCol[i * 3 + 1] = c.g * j; pCol[i * 3 + 2] = c.b * j;
  }
}
function updateParticles(dt) {
  const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
  for (let i = 0; i < PN; i++) {
    const p = parts[i]; if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) { pPos[i * 3 + 1] = -999; continue; }
    p.v.y -= p.g * dt;
    pPos[i * 3] += p.v.x * dt; pPos[i * 3 + 1] += p.v.y * dt; pPos[i * 3 + 2] += p.v.z * dt;
    if (pPos[i * 3 + 1] < 0.03) { pPos[i * 3 + 1] = 0.03; p.v.y *= -0.3; p.v.x *= 0.6; p.v.z *= 0.6; }
    // particles right in front of the lens would draw as giant squares: drop them
    const dx = pPos[i * 3] - cx, dy = pPos[i * 3 + 1] - cy, dz = pPos[i * 3 + 2] - cz;
    if (dx * dx + dy * dy + dz * dz < 2.6) { p.life = 0; pPos[i * 3 + 1] = -999; }
  }
  pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
}

// ---------------------------------------------------------------- game state
const G = {
  mode: 'title', t: 0, score: 0, hearts: 8, maxHearts: 8, will: 100,
  hasGale: false, cleared: { A: false, B: false, C: false }, objective: '',
  tonicsTaken: 0, hedgeBurned: false,
  act2: false, hasBind: false, quest: { rosary: 0 }, trail: [], level: 1, xp: 0, boons: {}, pickQueue: [], maxWill: 100, kills: {}, seen: {}, pages: {},
};
const rk = (id) => RPG.rank(G, id);
const knows = (id) => RPG.studied(G, id);
const maxAmmo = () => 6 + 2 * rk('cylinder');
const flareCost = () => 30 - 10 * rk('kindling');
const bindCost = () => 20 - (knows('bellrope') ? 10 : 0);
const bossLore = (e) => (e && e.cfg && e.cfg.kit === 'count') ? 'invitation' : 'parish';
const parryWindow = (lance, owner) => 0.32 * (1 + 0.5 * rk('wideward')) + (lance && knows(bossLore(owner)) ? 0.3 : 0);
const recallMax = () => (RPG.PAGES.some(p => knows(p.id)) ? 1 : 0) + rk('scholar') + (knows('foundry') ? 1 : 0);
function recomputeStats() { G.maxWill = 100 + 25 * rk('ironwill') + (knows('primer') ? 25 : 0); G.will = Math.min(G.will, G.maxWill); }
function gainXp(n, pos) {
  if (!n) return;
  G.xp += n;
  while (G.xp >= RPG.nextLevelXp(G)) {
    G.level++; G.pickQueue.push('LEVEL ' + G.level);
    G.hearts = Math.min(G.maxHearts, G.hearts + 2); drawHearts();
    banner('LEVEL ' + G.level, 'Choose a boon after the fight', 1.6, 'cyan'); sfx.clear();
  }
  drawLevel();
}
function drawLevel() {
  const pv = RPG.LEVELS[G.level - 1] ?? 0, nx = RPG.nextLevelXp(G);
  $('lvTxt').textContent = 'LV ' + G.level;
  $('xpFill').style.width = clamp((G.xp - pv) / (nx - pv) * 100, 0, 100) + '%';
}
const player = { pos: V3(0, 0, 46), vel: V3(), facing: 'up', heading: Math.PI, walk: 0, moving: false, turnT: 0, stopT: 0, pose: 0, poseT: 0, mesh: makeSprite(KIT.player), shadow: null };
player.shadow = makeShadow(1.1);
// a cyan silhouette of Cole that only shows where something (a car, a wall) stands in front of him
{
  const sp = player.mesh.userData.spr;
  const gm = new THREE.MeshBasicMaterial({ map: sp.map, color: 0x6ff7ff, transparent: true, opacity: 0.45, alphaTest: 0.3, depthWrite: false, depthFunc: THREE.GreaterDepth });
  player.ghost = new THREE.Mesh(player.mesh.geometry, gm); player.ghost.renderOrder = 20; player.mesh.add(player.ghost);
}

// NPCs
const npcs = [
  { name: 'Marrow', kit: KIT.marrow, pos: V3(5.4, 0, 39.5), lines: [
    'MARROW: Took you long enough, Cole.',
    'MARROW: Three blocks went dark at midnight. The dead are walking and my uniforms won\'t pass the tape.',
    'MARROW: Something put a blood ward across Main by St. Varna\'s. You\'re the wizard. Fix it.',
    'MARROW: Red sigils on the street mean an ambush. Step in and you\'ll be fighting from cover.',
  ] },
  { name: 'Teodor', kit: KIT.teodor, pos: V3(6.4, 0, 12.2), lines: [
    'TEODOR: Ah, the wizard! You smell like sulfur and rain.',
    'TEODOR: Those thorns in the alley behind me grew in one night. Something shiny is stuck in there.',
    'TEODOR: Thorns hate fire, my friend. Stand close and call your FLARE.',
  ] },
];
npcs[0].frames = loaded.towns ? [0, 1] : [0, 1]; npcs[1].frames = loaded.towns ? [2, 3] : [0, 1];
npcs[0].act2Lines = [
  'MARROW: You did it. The ward is gone and the church bells are ringing on their own.',
  'MARROW: Bad news. A black barge just tied up at the Wharf. Something called the Vesper Court wants its city back.',
  'MARROW: The church\'s back door opens onto Bell Street and the Iron Bridge. The Wharf is on the other side. Go.',
];
npcs.push(
  { name: 'Agnes', kit: KIT.agnes, frames: loaded.chapel ? [0, 1] : [0, 1], pos: V3(-24, 0, -152), lines: () => agnesLines() },
  { name: 'Maggie', kit: KIT.maggie, frames: [0, 1], pos: V3(-30.5, 0, -145.5), lines: [
    'MAGGIE: Fish? No. Nothing in that river is fit to eat tonight.',
    'MAGGIE: The drowned came up the drains in Warehouse 9 first. Then they came up everywhere.',
    'MAGGIE: Sister Agnes has been praying by the saint all night. Go see her, she\'ll want a word.',
  ] },
  { name: 'Finn', kit: KIT.finn, frames: loaded.folk ? [2, 3] : [0, 1], pos: V3(-18, 0, -131.6), lines: [
    'FINN: Evening, wizard. Want a song? I only know sad ones tonight.',
    'FINN: The Count\'s bats come in a fan, low and fast. Duck, or put up that blue shield.',
    'FINN: Going to the pier? Stay behind the crates. Everyone who stood in the open is in the river now.',
  ] },
  { name: 'Grub', kit: KIT.grub, frames: loaded.chapel ? [2, 3] : [0, 1], pos: V3(7.5, 0, -128.6), lines: [
    'GRUB: Ferry\'s shut. River\'s full of the drowned tonight, every sailor the Count ever fed to the water.',
    'GRUB: They climb up slow and spit brine. Hit \'em in the head, or chain \'em with that BIND trick and let \'em drip.',
    'GRUB: His bats come in a fan. Duck behind something, or put up that blue shield of yours.',
  ] },
);
// gold "!" over anyone with something new to say
{ const qt = iconTex('quest'); for (const n of npcs) { n.mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: qt, transparent: true, alphaTest: 0.2 })); n.mark.scale.set(0.55, 0.55, 1); n.mark.renderOrder = 4; n.mark.visible = false; scene.add(n.mark); } }
npcs.find(n => n.name === 'Agnes').news = () => G.quest.rosary === 0 || G.quest.rosary === 2;
function agnesLines() {
  const q = G.quest;
  if (q.rosary === 0) { q.rosary = 1; setObjective(); return [
    'SISTER AGNES: You\'re the wizard who put the Mother down. Bless you, and God help you.',
    'SISTER AGNES: They dragged my rosary into Warehouse 9 when they took the dockhands. It was my mother\'s.',
    'SISTER AGNES: Bring it back and I\'ll pray over your wounds. Proper prayer. It works on hearts.',
  ]; }
  if (q.rosary === 1) return ['SISTER AGNES: Warehouse 9 is up the row, past the cream warehouses. Mind the drains.'];
  if (q.rosary === 2) {
    q.rosary = 3; G.maxHearts += 2; G.hearts = G.maxHearts; drawHearts(); sfx.pickup(); setObjective();
    G.pickQueue.push('A BLESSING');
    dlgAfter = () => { G.mode = 'pick'; RPG.runPicks(rpgApi, () => { G.mode = 'explore'; }); };
    return ['SISTER AGNES: My rosary! You found it.', 'She presses it to your hands and prays. Max hearts +1, fully healed, and a blessing to choose.'];
  }
  return ['SISTER AGNES: The Count came in on the black tide. He waits on the pier like a guest who expects to be fed.'];
}
for (const n of npcs) { n.frames = n.frames || [0, 1]; n.mesh = makeSprite(n.kit); n.mesh.position.copy(n.pos); n.shadow = makeShadow(1.0); n.shadow.position.set(n.pos.x, 0.07, n.pos.z); n.col = { x0: n.pos.x - 0.35, x1: n.pos.x + 0.35, z0: n.pos.z - 0.3, z1: n.pos.z + 0.3, h: 1.8 }; W.colliders.push(n.col); }
function moveNpc(n, x, z) { n.pos.set(x, 0, z); n.mesh.position.copy(n.pos); n.shadow.position.set(x, 0.07, z); Object.assign(n.col, { x0: x - 0.35, x1: x + 0.35, z0: z - 0.3, z1: z + 0.3 }); }

// tonics (explore pickups)
const TONIC_TEX = iconTex('tonic'), WISP_TEX = iconTex('wisp');
const tonics = [V3(-7.2, 0, 26), V3(27, 0, 19.6), V3(7.6, 0, -19), V3(-38.5, 0, 31), V3(48.5, 0, -40), V3(-100, 0, 70), V3(94, 0, -70), V3(6.5, 0, -100), V3(-20, 0, -140), V3(36, 0, -208)].map(p => {
  const s = new THREE.Sprite(glowMat(0xff4060, 0.9)); s.scale.set(0.9, 0.9, 1); s.position.copy(p).setY(0.6); scene.add(s);
  const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: TONIC_TEX, transparent: true, alphaTest: 0.5 })); core.scale.set(0.55, 0.55, 1);
  core.position.copy(p).setY(0.6); scene.add(core);
  return { pos: p, s, core, taken: false };
});

// sigils marking ambush zones
function sigilTex(col) {
  const c = SP.canvas(64, 64), g = c.getContext('2d');
  g.strokeStyle = col; g.lineWidth = 2;
  g.beginPath(); g.arc(32, 32, 29, 0, 7); g.stroke(); g.beginPath(); g.arc(32, 32, 21, 0, 7); g.stroke();
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, b = a + Math.PI * 2 / 3; g.beginPath(); g.moveTo(32 + Math.cos(a) * 21, 32 + Math.sin(a) * 21); g.lineTo(32 + Math.cos(b) * 21, 32 + Math.sin(b) * 21); g.stroke(); }
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.fillStyle = col; g.fillRect(32 + Math.cos(a) * 25 - 1, 32 + Math.sin(a) * 25 - 1, 3, 3); }
  return texFrom(c);
}
// hand-drawn sigils where present (red: blood zones, gold: cleared, cyan: hauntings, violet: the Count's pier)
async function sigilArt(name, fallback) { try { const t = await new THREE.TextureLoader().loadAsync(`assets/world/${name}.png`); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return t; } catch (e) { return fallback; } }
const [SIG_RED, SIG_BLUE, SIG_CYAN, SIG_VIOLET] = await Promise.all([sigilArt('sigil-red', sigilTex('#ff3050')), sigilArt('sigil-gold', sigilTex('#50d8ff')), sigilArt('sigil-cyan', sigilTex('#7fffe0')), sigilArt('sigil-violet', sigilTex('#ff3050'))]);
const ZONES = {
  A: { rect: [-22, -17, -9, 9], c: [-19.5, 0], name: 'ROOK STREET' },
  B: { rect: [17, 22, -9, 9], c: [19.5, 0], name: 'NIGHT MARKET' },
  C: { rect: [-9, 9, -41, -36], c: [0, -38.5], name: 'ST. VARNA PLAZA' },
  D: { rect: [-4, 4, -171, -166], c: [0, -168.5], name: 'THE BLACK PIER' },
};
for (const k in ZONES) {
  const z = ZONES[k];
  const m = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.MeshBasicMaterial({ map: k === 'D' ? SIG_VIOLET : SIG_RED, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(z.c[0], 0.12, z.c[1]); scene.add(m); z.sig = m;
  const pillar = new THREE.Sprite(glowMat(0xff2040, 0.35)); pillar.scale.set(6, 9, 1); pillar.position.set(z.c[0], 3, z.c[1]); scene.add(pillar); z.pillar = pillar;
  if (k === 'C' || k === 'D') { m.visible = false; pillar.visible = false; }
}

// hauntings: optional fights you can walk away from
const SIG_TEAL = SIG_CYAN;
const HAUNTS = [{ key: 'H1', pos: V3(-38.5, 0, 38.6) }, { key: 'H2', pos: V3(48.5, 0, -48.6) }, { key: 'H3', pos: V3(-49.6, 0, -129) }].map(h => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: SIG_TEAL, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.copy(h.pos).setY(0.12); scene.add(m);
  const pillar = new THREE.Sprite(glowMat(0x60ffd0, 0.3)); pillar.scale.set(3, 6, 1); pillar.position.copy(h.pos).setY(2.2); scene.add(pillar);
  const wisp = new THREE.Sprite(new THREE.SpriteMaterial({ map: WISP_TEX, transparent: true, alphaTest: 0.4 })); wisp.scale.set(1.1, 1.1, 1); wisp.position.copy(h.pos).setY(1.8); scene.add(wisp); pillar.userData.wisp = wisp;
  return { ...h, sig: m, pillar, warned: false };
});
// anchors (blood obelisks feeding the ward)
function makeAnchor(x, z) {
  const c = SP.canvas(8, 32), g = c.getContext('2d');
  g.fillStyle = '#2a0810'; g.fillRect(0, 0, 8, 32);
  g.fillStyle = '#ff2a4a'; for (let y = 2; y < 30; y += 5) { g.fillRect(2, y, 4, 1); g.fillRect(3, y + 1, 2, 2); }
  const t = texFrom(c);
  const e = SP.canvas(8, 32), ge = e.getContext('2d'); ge.drawImage(c, 0, 0); ge.fillStyle = 'rgba(0,0,0,0.85)'; ge.fillRect(0, 0, 8, 32);
  ge.fillStyle = '#ff2a4a'; for (let y = 2; y < 30; y += 5) { ge.fillRect(2, y, 4, 1); ge.fillRect(3, y + 1, 2, 2); }
  const mat = new THREE.MeshLambertMaterial({ map: t, emissiveMap: texFrom(e), emissive: 0xffffff });
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 3.4, 0.9), mat); m.position.set(x, 1.7, z); m.rotation.y = Math.PI / 4; scene.add(m);
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(1.9, 16, 10), new THREE.MeshBasicMaterial({ color: 0xff2040, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
  bubble.position.set(x, 1.8, z); scene.add(bubble);
  const glow = new THREE.Sprite(glowMat(0xff2040, 0.8)); glow.scale.set(5, 7, 1); glow.position.set(x, 2, z); scene.add(glow);
  const a = { mesh: m, bubble, glow, pos: V3(x, 0, z), hp: 14, maxHp: 14, warded: true, dead: false, spawnT: 2 };
  m.userData.anchor = a; bubble.userData.anchorBubble = a;
  W.colliders.push({ x0: x - 0.7, x1: x + 0.7, z0: z - 0.7, z1: z + 0.7, h: 3.4 });
  return a;
}
const ANCHORS = { A: makeAnchor(-50.5, 0), B: makeAnchor(50.5, 0) };

// ---------------------------------------------------------------- encounters
const ENC = {
  A: { name: 'ROOK STREET', anchor: 'A', stages: [
    { covers: [{ p: [-22.6, -0.8], l: [-50, -1], start: 1 }, { p: [-22.4, 6.9], l: [-50, 2.5] }],
      perches: [[-43.5, 8, 9.5], [-36, 4.6, -8.6], [-47, 4.6, -8.6], [-52, 0, -4]],
      waves: [
        [['zombie', -50, -3, 0.6], ['zombie', -51, 1, 1.4], ['zombie', -49, 4, 2.2], ['ghoul', -45, -6, 4]],
        [['vampire', 0, 0, 0], ['zombie', -52, -2, 0.8], ['zombie', -52, 3, 2], ['ghoul', -47, 6, 3], ['vampire', 1, 0, 5]],
      ] },
    { covers: [{ p: [-36.8, 3.4], l: [-56, 2] }, { p: [-31.4, -7.7], l: [-56, -3] }],
      perches: [[-54.4, 1.4, -3], [-60.4, 10, 2], [-49, 0, 6.5], [-50, 4.6, -8.6]],
      waves: [
        [['wraith', -52, 0, 0.4], ['zombie', -51, -4, 1], ['zombie', -51, 4, 1.8], ['ghoul', -48, -6, 3]],
        [['vampire', 0, 0, 0], ['vampire', 1, 0, 2.5], ['ghoul', -50, 5, 1], ['zombie', -52, 0, 2.5]],
        'anchor',
      ] },
  ] },
  B: { name: 'NIGHT MARKET', anchor: 'B', stages: [
    { covers: [{ p: [22.6, -0.5], l: [50, 0], start: 1 }, { p: [22.6, -7.0], l: [50, -3] }],
      perches: [[42, 4.6, 8.6], [36, 4.6, -8.6], [48, 0, 3], [34.2, 1.55, -1]],
      waves: [
        [['ghoul', 48, -3, 0.5], ['ghoul', 47, 4, 1.3], ['zombie', 50, 0, 1.8], ['zombie', 49, -5, 2.6]],
        [['vampire', 3, 0, 0], ['wraith', 50, 2, 1], ['ghoul', 47, -6, 2], ['vampire', 0, 0, 3.5]],
      ] },
    { covers: [{ p: [35.4, 4.2], l: [56, 2] }, { p: [35.6, -7.4], l: [56, -2] }],
      perches: [[54.4, 1.4, 3], [60.4, 10, -2], [57, 4.6, -8.6], [48, 0, 5.5]],
      waves: [
        [['ghoul', 50, -4, 0.3], ['ghoul', 50, 4, 0.8], ['wraith', 51, 0, 1.8], ['zombie', 52, -2, 2.4]],
        [['vampire', 0, 0, 0], ['vampire', 1, 0, 1.5], ['zombie', 50, 3, 1], ['ghoul', 48, -5, 2.5]],
        'anchor',
      ] },
  ] },
  // Tanner's Yard: a trap. Thorns seal you in until it's done.
  Y: { name: "TANNER'S YARD", boon: true, stages: [
    { covers: [{ p: [-92, 55.4], l: [-92, 30], start: 1 }, { p: [-86, 55.5], l: [-88, 30] }],
      perches: [[-96, 7, 28.4], [-87, 7, 28.4], [-103.6, 4.6, 40], [-93, 0, 32]],
      waves: [
        [['zombie', -95, 31, 0.5], ['zombie', -89, 30, 1.2], ['ghoul', -100, 34, 2], ['zombie', -85, 32, 2.8]],
        [['vampire', 0, 0, 0], ['ghoul', -96, 31, 1], ['ghoul', -86, 31, 1.6], ['zombie', -92, 30, 2.4], ['vampire', 2, 0, 4]],
      ] },
    { covers: [{ p: [-87, 44.1], l: [-89, 22] }, { p: [-93, 38.8], l: [-94, 22] }],
      perches: [[-96, 4.6, 28.4], [-87, 4.6, 28.4], [-103.6, 4.6, 34], [-84, 0, 30]],
      waves: [
        [['wraith', -93, 30, 0.3], ['ghoul', -99, 31, 1], ['ghoul', -85, 31, 1.5], ['zombie', -90, 29.5, 2.2]],
        [['vampire', 0, 0, 0], ['vampire', 1, 0, 1.5], ['zombie', -96, 30, 1], ['zombie', -88, 30, 2], ['ghoul', -92, 29.5, 3]],
      ] },
  ] },
  // Hauntings: optional. Fight them or walk on by.
  H1: { name: 'A HAUNTING', small: true, stages: [
    { covers: [{ p: [-39.2, 40.2], l: [-39.2, 64], start: 1 }],
      perches: [[-39.6, 4.6, 52], [-37.4, 4.6, 56], [-38.5, 0, 60]],
      waves: [
        [['zombie', -38.5, 60, 0.3], ['zombie', -38, 61.5, 1.4], ['zombie', -39, 59, 2.5], ['ghoul', -50, 60, 3]],
        [['wraith', -38.5, 58, 0], ['vampire', 0, 0, 1], ['zombie', -60, 60, 2], ['ghoul', -70, 60, 3]],
      ] },
  ] },
  H2: { name: 'A HAUNTING', small: true, stages: [
    { covers: [{ p: [48.5, -50.4], l: [48.5, -76], start: 1 }],
      perches: [[47.4, 4.6, -62], [53.6, 4.6, -64], [48.5, 0, -70]],
      waves: [
        [['ghoul', 48.5, -70, 0.3], ['ghoul', 48, -72, 1], ['zombie', 49, -68, 1.6], ['zombie', 56, -72, 2.6]],
        [['vampire', 0, 0, 0], ['vampire', 1, 0, 2], ['wraith', 48.5, -70, 1], ['ghoul', 60, -72, 2.5]],
      ] },
  ] },
  // Old Ironworks: snuff three blood candles (each one is a fight) to open the foundry vault.
  I1: { name: 'BLOOD CANDLE', small: true, candle: 0, stages: [
    { covers: [{ p: [71.3, -58.3], l: [88, -80], start: 1 }],
      perches: [[76, 4.6, -91.6], [88, 4.6, -91.6], [95.6, 4.6, -80], [84, 0, -86]],
      waves: [
        [['zombie', 86, -84, 0.3], ['zombie', 90, -80, 1], ['ghoul', 80, -86, 1.8], ['zombie', 78, -88, 2.5]],
        [['vampire', 0, 0, 0], ['ghoul', 92, -86, 1], ['zombie', 84, -88, 2]],
      ] },
  ] },
  I2: { name: 'BLOOD CANDLE', small: true, candle: 1, stages: [
    { covers: [{ p: [90.7, -58.3], l: [74, -82], start: 1 }],
      perches: [[76, 4.6, -91.6], [64.4, 4.6, -80], [70, 0, -86]],
      waves: [
        [['ghoul', 70, -84, 0.3], ['ghoul', 74, -88, 0.9], ['zombie', 68, -80, 1.6], ['wraith', 78, -84, 2.4]],
        [['vampire', 0, 0, 0], ['vampire', 1, 0, 1.5], ['zombie', 70, -88, 1]],
      ] },
  ] },
  I3: { name: 'BLOOD CANDLE', small: true, candle: 2, stages: [
    { covers: [{ p: [80, -87.3], l: [80, -58], start: 1 }],
      perches: [[72, 4.6, -52.4], [88, 4.6, -52.4], [64.4, 4.6, -64]],
      waves: [
        [['zombie', 70, -60, 0.3], ['ghoul', 88, -60, 0.8], ['zombie', 80, -56, 1.4], ['ghoul', 66, -72, 2], ['zombie', 92, -62, 2.6]],
        [['vampire', 0, 0, 0], ['vampire', 1, 0, 1.2], ['wraith', 80, -58, 1.5], ['ghoul', 75, -60, 2.5]],
      ] },
  ] },
  // ---- ACT II ----
  BR: { name: 'THE IRON BRIDGE', boon: true, stages: [
    { covers: [{ p: [-2, -110.3], l: [-2, -140], start: 1 }, { p: [2, -110.4], l: [2, -140] }],
      perches: [[-8, 4.6, -133.6], [10, 4.6, -133.6], [0, 0, -130]],
      waves: [
        [['drowned', -3, -121, 0.3], ['drowned', 3, -122, 1], ['zombie', 0, -130, 1.6], ['ghoul', -2, -132, 2.4]],
        [['vampire', 0, 0, 0], ['drowned', -3, -120, 0.8], ['drowned', 3, -121, 1.5], ['ghoul', 2, -131, 2.5], ['vampire', 1, 0, 4]],
      ] },
    { covers: [{ p: [-2, -118.4], l: [-2, -145] }, { p: [2, -118.5], l: [2, -145] }],
      perches: [[-8, 4.6, -133.6], [10, 4.6, -133.6], [0, 0, -131]],
      waves: [
        [['wraith', 0, -130, 0.3], ['drowned', -3, -123, 0.8], ['drowned', 3, -123, 1.4], ['ghoul', -1, -132, 2]],
        [['vampire', 0, 0, 0], ['vampire', 1, 0, 1.5], ['drowned', -3, -123, 1], ['zombie', 1, -131, 2], ['ghoul', -2, -132, 3]],
      ] },
  ] },
  W9: { name: 'WAREHOUSE 9', boon: true, stages: [
    { covers: [{ p: [23.4, -194.2], l: [48, -196], start: 1 }, { p: [23.4, -203.2], l: [48, -200] }],
      perches: [[49.6, 4.6, -195], [35, 4.6, -211.6], [49.6, 4.6, -205], [46, 0, -199]],
      waves: [
        [['ghoul', 47, -192, 0.3], ['ghoul', 47, -207, 1], ['zombie', 48, -199, 1.6], ['drowned', 46, -210, 2.2]],
        [['vampire', 0, 0, 0], ['wraith', 46, -199, 1], ['ghoul', 47, -193, 1.8], ['zombie', 48, -205, 2.5], ['vampire', 1, 0, 3.5]],
      ] },
    { covers: [{ p: [33.2, -196], l: [50, -198] }, { p: [33.2, -204], l: [50, -202] }],
      perches: [[49.6, 4.6, -195], [35, 4.6, -211.6], [49.6, 4.6, -205], [46, 0, -199]],
      waves: [
        [['drowned', 47, -190, 0.3], ['drowned', 47, -208, 0.8], ['ghoul', 48, -199, 1.5], ['ghoul', 46, -204, 2.2]],
        [['vampire', 0, 0, 0], ['vampire', 2, 0, 1.5], ['wraith', 47, -199, 1], ['zombie', 47, -193, 2], ['zombie', 47, -206, 2.6]],
      ] },
  ] },
  H3: { name: 'A HAUNTING', small: true, stages: [
    { covers: [{ p: [-51.6, -129], l: [-90, -129], start: 1 }],
      perches: [[-80, 4.6, -133.6], [-66, 4.6, -133.6], [-90, 0, -130]],
      waves: [
        [['drowned', -70, -125, 0.3], ['drowned', -74, -125, 1], ['drowned', -80, -130, 1.8], ['zombie', -85, -131, 2.6]],
        [['vampire', 0, 0, 0], ['drowned', -66, -125, 0.8], ['drowned', -72, -125, 1.6], ['wraith', -82, -129, 2.2]],
      ] },
  ] },
  D: { name: 'THE BLACK PIER', boss: true, bossKey: 'count', stages: [
    { covers: [{ p: [-7, -176.7], l: [-2, -212] }, { p: [0, -177.7], l: [0, -212], start: 1 }, { p: [7, -176.7], l: [2, -212] }],
      perches: [[0, 2.2, -209], [-11, 1.2, -198], [11, 1.2, -198], [-13.6, 4.6, -192], [13.6, 4.6, -188]],
      waves: [['boss']] },
  ] },
  C: { name: 'ST. VARNA PLAZA', boss: true, boon: true, stages: [
    { covers: [{ p: [-8.2, -49.5], l: [-2, -71] }, { p: [0, -50.5], l: [0, -71], start: 1 }, { p: [7.8, -50.0], l: [2, -71] }],
      perches: [[0, 0.6, -70.2], [-6.1, 5.8, -71.6], [6.1, 5.8, -71.6], [0, 8.2, -70.5]],
      waves: [['boss']] },
  ] },
};

let E = null; // active encounter state
const enemies = [], bolts = [], drops = [];

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const tmpV = V3(), tmpV2 = V3();

// ---------------------------------------------------------------- HUD
const hud = {
  hearts: $('hearts'), willFill: $('willFill'), score: $('score'), combo: $('combo'), ammo: $('ammo'),
  banner: $('banner'), bannerSub: $('bannerSub'), hint: $('hint'), obj: $('objective'),
  dmg: $('dmgFlash'), shield: $('shieldFx'), float: $('floats'), reticle: $('reticle'), gun: $('gun'), hand: $('hand'),
};
const HEART = ['assets/icons/heart-empty.png', 'assets/icons/heart-half.png', 'assets/icons/heart.png'];
// first-person hands: hand-0 gun idle, hand-1 recoil, hand-2 rune hand, hand-3 shield up, hand-4 casting
const HANDS = [0, 1, 2, 3, 4].map((i) => { const im = new Image(); im.src = `assets/hud/hand-${i}.png`; return im; });
const gunImg = document.createElement('img'), handImg = document.createElement('img');
gunImg.src = HANDS[0].src; handImg.src = HANDS[2].src;
gunImg.onerror = () => { gunImg.remove(); $('gun').appendChild(SP.gunCanvas()); };
handImg.onerror = () => { handImg.remove(); $('hand').appendChild(SP.runeHandCanvas()); };
$('gun').appendChild(gunImg); $('hand').appendChild(handImg);
let castFxT = 0, recoilT = 0;
function setHand(i) { const src = HANDS[i].src; if (handImg.dataset.i !== String(i)) { handImg.dataset.i = i; handImg.src = src; } }
let lastHeartsKey = '';
function drawHearts() {
  const key = G.hearts + '/' + G.maxHearts; if (key === lastHeartsKey) return; lastHeartsKey = key;
  let h = '';
  for (let i = 0; i < G.maxHearts / 2; i++) { const v = clamp(G.hearts - i * 2, 0, 2); h += `<img src="${HEART[v]}">`; }
  hud.hearts.innerHTML = h;
}
function drawAmmo() {
  if (!E) return;
  let h = ''; for (let i = 0; i < maxAmmo(); i++) h += `<img src="assets/icons/bullet.png" class="${i < E.ammo ? 'on' : ''}">`;
  hud.ammo.innerHTML = h + (E.ammo === 0 ? (E.open ? '<b>RELOADING…</b>' : '<b>DUCK TO RELOAD</b>') : '');
}
let bannerT = 0;
function banner(text, sub = '', time = 2.2, cls = '') {
  hud.banner.textContent = text; hud.bannerSub.textContent = sub;
  $('bannerWrap').className = 'show ' + cls + (text.length > 14 ? ' long' : ''); bannerT = time;
}
let hintT = 0;
function hint(text, time = 4) { hud.hint.textContent = text; hud.hint.classList.add('show'); hintT = time; }
function floatText(pos, text, cls = '') {
  const d = document.createElement('div'); d.className = 'float ' + cls; d.textContent = text;
  hud.float.appendChild(d);
  floats.push({ el: d, pos: pos.clone(), t: 0 });
}
const floats = [];
function project(p) {
  tmpV2.copy(p).project(camera);
  const r = cv.getBoundingClientRect();
  return { x: r.left + (tmpV2.x * 0.5 + 0.5) * r.width, y: r.top + (-tmpV2.y * 0.5 + 0.5) * r.height, vis: tmpV2.z < 1 };
}
function updateFloats(dt) {
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i]; f.t += dt; f.pos.y += dt * 0.8;
    const s = project(f.pos);
    f.el.style.transform = `translate(${s.x}px,${s.y}px) translate(-50%,-50%)`;
    f.el.style.opacity = s.vis ? 1 - Math.max(0, f.t - 0.6) / 0.4 : 0;
    if (f.t > 1) { f.el.remove(); floats.splice(i, 1); }
  }
}
function addScore(n, pos, label) {
  const mult = E ? 1 + Math.min(3, Math.floor(E.combo / 5) * 0.5) : 1;
  const v = Math.round(n * mult); G.score += v;
  if (pos) floatText(pos, (label ? label + ' ' : '') + '+' + v, label ? 'big' : '');
  hud.score.textContent = String(G.score).padStart(7, '0');
}
function setObjective() {
  const n = (G.cleared.A ? 1 : 0) + (G.cleared.B ? 1 : 0);
  G.objective = n < 2 ? `Break the blood anchors (${n}/2) — Rook St. (west) and the Night Market (east)`
    : !G.cleared.C ? 'The ward is down. Enter St. Varna Plaza (north).'
    : !G.cleared.BR ? 'Go through St. Varna\'s back door and cross the Iron Bridge'
    : !G.cleared.D ? 'Find the Vesper Court\'s envoy on the Black Pier' : 'Old Town sleeps. For now.';
  if (n >= 1 && !G.cleared.C) G.objective += ' · Side: explore the long alleys off Rook St. and the Night Market';
  if (G.act2 && !G.cleared.D) { const q = G.quest.rosary; if (q === 1) G.objective += " · Side: find Sister Agnes's rosary in Warehouse 9"; if (q === 2) G.objective += ' · Side: bring the rosary to Sister Agnes'; }
  hud.obj.textContent = G.objective;
}

// ---------------------------------------------------------------- minimap
const mm = $('minimap'), mmg = mm.getContext('2d');
const MM = { x0: -142, z0: -232, w: 284, h: 326, s: 1.15 };
const mmBase = SP.canvas(Math.ceil(MM.w * MM.s), Math.ceil(MM.h * MM.s));
{
  const g = mmBase.getContext('2d');
  g.fillStyle = '#100c1e'; g.fillRect(0, 0, mmBase.width, mmBase.height);
  g.fillStyle = '#2c2840'; g.fillRect(0, 0, MM.w * MM.s, MM.h * MM.s);
  g.fillStyle = '#122040'; g.fillRect(0, (-124 - MM.z0) * MM.s, MM.w * MM.s, 16 * MM.s); g.fillRect((-20 - MM.x0) * MM.s, 0, 40 * MM.s, (-206 - MM.z0) * MM.s);
  g.fillStyle = '#2c2840'; g.fillRect((-4 - MM.x0) * MM.s, (-124 - MM.z0) * MM.s, 8 * MM.s, 16 * MM.s);
  g.fillStyle = '#4a4466';
  for (const c of W.colliders) if (!c.thin && c.h > 5) g.fillRect((c.x0 - MM.x0) * MM.s, (c.z0 - MM.z0) * MM.s, (c.x1 - c.x0) * MM.s, (c.z1 - c.z0) * MM.s);
  g.fillStyle = '#1a3050'; g.fillRect((50 - MM.x0) * MM.s, (-70 - MM.z0) * MM.s, 4 * MM.s, 61 * MM.s);
}
function mmXY(x, z) { return [60 + (x - player.pos.x) * MM.s, 60 + (z - player.pos.z) * MM.s]; }
function mmDot(x, z, col, sz = 5) { const [a, b] = mmXY(x, z); if (a < -4 || b < -4 || a > 124 || b > 124) return; mmg.fillStyle = col; mmg.fillRect(a - sz / 2, b - sz / 2, sz, sz); }
function drawMinimap() {
  mmg.fillStyle = '#100c1e'; mmg.fillRect(0, 0, 120, 120);
  mmg.drawImage(mmBase, -(player.pos.x - MM.x0) * MM.s + 60, -(player.pos.z - MM.z0) * MM.s + 60);
  const blink = Math.floor(G.t * 3) % 2;
  for (const k in ZONES) {
    if ((k === 'C' && W.props.gate.active) || (k === 'D' && !G.act2)) continue;
    mmDot(ZONES[k].c[0], ZONES[k].c[1], G.cleared[k] ? '#50d8ff' : (blink ? '#ff3050' : '#a01830'), 6);
  }
  for (const h of HAUNTS) if (!G.cleared[h.key]) mmDot(h.pos.x, h.pos.z, blink ? '#7fffe0' : '#2a8a78', 5);
  for (const c of W.props.candles) if (!c.snuffed) mmDot(c.pos.x, c.pos.z, blink ? '#ff2040' : '#801020', 4);
  for (const p of pageProps) if (!p.taken) mmDot(p.pos.x, p.pos.z, '#ffe8a0', 3);
  if (W.props.gate.active) { const [x, y] = mmXY(-9, -33); mmg.fillStyle = '#ff2040'; mmg.fillRect(x, y - 1, 18 * MM.s, 2); }
  if (W.props.vaultGate.active) { const [x, y] = mmXY(96, -76); mmg.fillStyle = '#ff2040'; mmg.fillRect(x - 1, y, 2, 8 * MM.s); }
  mmg.fillStyle = '#fff'; mmg.fillRect(58, 58, 4, 4);
  // which way the camera faces
  mmg.strokeStyle = 'rgba(255,255,255,0.7)'; mmg.lineWidth = 2; mmg.beginPath(); mmg.moveTo(60, 60); mmg.lineTo(60 - Math.sin(camYawS) * 11, 60 - Math.cos(camYawS) * 11); mmg.stroke();
}

// ---------------------------------------------------------------- input
const keys = {};
const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
const turn = { id: null, lx: 0, t: 0 }; // camera-turn drag (explore)
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (G.mode === 'explore' && (e.code === 'KeyF' || e.code === 'Enter')) interact();
  if (G.mode === 'dialog' && (e.code === 'KeyF' || e.code === 'Enter' || e.code === 'Space')) advanceDialog();
  if (G.mode === 'encounter') {
    if (e.code === 'KeyQ') armFlare();
    if (e.code === 'KeyE') castGale();
    if (e.code === 'KeyB') armBind();
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') shiftCover(-1);
    if (e.code === 'KeyD' || e.code === 'ArrowRight') shiftCover(1);
    if (e.code === 'KeyR') manualReload();
  }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });

const cv = $('c');
const inScroll = (e) => e.target && e.target.closest && e.target.closest('.scroll');
document.addEventListener('touchstart', (e) => { if (!inScroll(e)) e.preventDefault(); }, { passive: false });
document.addEventListener('touchmove', (e) => { if (!inScroll(e)) e.preventDefault(); }, { passive: false });
for (const ev of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchend', () => initAudio(), { once: true });
cv.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (paused) return;
  gest.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
  if (G.mode === 'explore') {
    if (e.clientX > innerWidth * 0.62 && turn.id === null) { turn.id = e.pointerId; turn.lx = e.clientX; turn.t = performance.now(); }
    else if (stick.id === null) {
      stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stick.x = stick.y = 0;
      $('stick').style.display = 'block'; $('stick').style.left = e.clientX + 'px'; $('stick').style.top = e.clientY + 'px';
      $('knob').style.transform = 'translate(-50%,-50%)';
    }
  } else if (G.mode === 'encounter') {
    if (e.button === 2) return;
    if (E && E.open && e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.42 && stick.id === null) { // left thumb moves, as when exploring
      stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stick.x = stick.y = 0;
      $('stick').style.display = 'block'; $('stick').style.left = e.clientX + 'px'; $('stick').style.top = e.clientY + 'px';
      $('knob').style.transform = 'translate(-50%,-50%)'; return;
    }
    aims.set(e.pointerId, { x0: e.clientX, y0: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, t0: performance.now() });
  } else if (G.mode === 'dialog') advanceDialog();
});
// Encounter touches: a tap fires exactly where the finger went down; a drag turns your view.
const aims = new Map();
// Two thumbs swiping at once opens the ring menu (like Quill and Bone).
const gest = new Map();
function gestMove(e) {
  const g = gest.get(e.pointerId); if (!g) return;
  g.cx = e.clientX; g.cy = e.clientY;
  if (gest.size < 2 || paused) return;
  const now = performance.now(); let swiped = 0;
  for (const p of gest.values()) if (p.cx !== undefined && Math.hypot(p.cx - p.x, p.cy - p.y) > 45 && now - p.t < 700) swiped++;
  const starts = [...gest.values()].map(p => p.t), together = Math.max(...starts) - Math.min(...starts) < 250;
  if (swiped >= 2 && together && (G.mode === 'explore' || G.mode === 'encounter')) openRing();
}
const LOOK_SENS = 0.0048, TAP_SLOP = 12;
function aimMove(e) {
  const a = aims.get(e.pointerId); if (!a || !E) return;
  if (!a.moved && Math.hypot(e.clientX - a.x0, e.clientY - a.y0) > TAP_SLOP) { a.moved = true; a.lx = e.clientX; a.ly = e.clientY; }
  if (a.moved && !E.rail && !E.open) {
    E.yaw = clamp(E.yaw + (e.clientX - a.lx) * LOOK_SENS, -1.45, 1.45);
    E.pitch = clamp(E.pitch - (e.clientY - a.ly) * LOOK_SENS, -0.35, 0.5);
  }
  a.lx = e.clientX; a.ly = e.clientY;
}
function aimEnd(e, cancel) {
  const a = aims.get(e.pointerId); if (!a) return;
  aims.delete(e.pointerId);
  if (!cancel && E && E.open && G.mode === 'encounter' && a.moved) { // a quick flick dodges that way
    const dx = a.lx - a.x0, dy = a.ly - a.y0;
    if (Math.hypot(dx, dy) > 36 && performance.now() - a.t0 < 380) dodge(dx, dy);
    return;
  }
  if (cancel || a.moved || !E || G.mode !== 'encounter') return;
  if (E.flareArmed) castFlare(a.x0, a.y0); else if (E.bindArmed) castBind(a.x0, a.y0); else shoot(a.x0, a.y0);
}
addEventListener('pointermove', (e) => {
  if (e.pointerId === turn.id) { if (G.mode === 'explore') camYaw -= (e.clientX - turn.lx) * 0.009; turn.lx = e.clientX; }
  if (e.pointerId === stick.id) {
    let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy;
    const L = Math.hypot(dx, dy), max = 56;
    if (L > max) { dx *= max / L; dy *= max / L; }
    stick.x = dx / max; stick.y = dy / max;
    $('knob').style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }
  aimMove(e);
  gestMove(e);
  if (flareDrag && e.pointerId === flareDrag) { hud.reticle.style.left = e.clientX + 'px'; hud.reticle.style.top = e.clientY + 'px'; hud.reticle.className = 'flare'; }
});
function endStick(e) { if (e.pointerId === turn.id) turn.id = null; if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; $('stick').style.display = 'none'; } }
addEventListener('pointerup', (e) => {
  gest.delete(e.pointerId);
  endStick(e); aimEnd(e, paused);
  if (flareDrag && e.pointerId === flareDrag) {
    flareDrag = null;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (G.mode === 'encounter' && el === cv) castFlare(e.clientX, e.clientY);
    else if (el === $('btnFlare') && flareTapDisarm && E && E.flareArmed) armFlare();
    if (hud.reticle.className === 'flare') hud.reticle.className = '';
  }
});
addEventListener('pointercancel', (e) => { gest.delete(e.pointerId); endStick(e); aimEnd(e, true); });
cv.addEventListener('contextmenu', (e) => e.preventDefault());

let flareDrag = null;
function tapBtn(el, fn) {
  let down = null;
  el.addEventListener('pointerdown', (e) => { e.stopPropagation(); down = e.pointerId; });
  el.addEventListener('pointerup', (e) => { if (down === e.pointerId) { down = null; fn(e); } });
  el.addEventListener('pointercancel', () => { down = null; });
}
function holdBtn(id, on, off) {
  const b = $(id);
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add('down'); on(e); });
  const up = (e) => { b.classList.remove('down'); off && off(e); };
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') up(e); });
}
const ctl = { cover: false, shield: false };
holdBtn('btnCover', () => { ctl.cover = true; }, () => { ctl.cover = false; });
holdBtn('btnShield', () => { ctl.shield = true; }, () => { ctl.shield = false; });
let flareTapDisarm = false;
holdBtn('btnFlare', (e) => { flareTapDisarm = !!(E && E.flareArmed); if (!flareTapDisarm) armFlare(); flareDrag = e.pointerId; try { $('btnFlare').releasePointerCapture(e.pointerId); } catch (_) {} });
holdBtn('btnGale', () => castGale());
holdBtn('btnBind', () => armBind());
holdBtn('btnL', () => shiftCover(-1));
holdBtn('btnR', () => shiftCover(1));
holdBtn('btnAct', () => interact());
holdBtn('btnBurn', () => burnHedge());
$('dialog').addEventListener('pointerdown', (e) => { e.preventDefault(); advanceDialog(); });
$('ammo').addEventListener('pointerdown', (e) => { e.stopPropagation(); manualReload(); });
function drawMute() { $('btnMute').innerHTML = `<img class="ico" src="assets/icons/${isMuted() ? 'sound-off' : 'sound-on'}.png">`; }
drawMute();
tapBtn($('btnMute'), () => { setMuted(!isMuted()); drawMute(); });
tapBtn($('btnMenu'), () => { if (G.mode === 'explore' || G.mode === 'encounter') openRing(); });
addEventListener('keydown', (e) => { if (e.code === 'Escape') { if (paused) closeRing(); else if (G.mode === 'explore' || G.mode === 'encounter') openRing(); } });

// ---------------------------------------------------------------- collisions
function blocked(x, z, r, ignoreGate) {
  for (const c of W.colliders) {
    if (c.off || (c.gate && ignoreGate)) continue;
    if (c === W.props.hedge.col && G.hedgeBurned) continue;
    if (x + r > c.x0 && x - r < c.x1 && z + r > c.z0 && z - r < c.z1) return true;
  }
  return x < -138 || x > 138 || z < -235 || z > 90;
}
// if something ended up overlapping a box, nudge it out the shortest way instead of letting it walk through
function pushOut(pos, r, ignoreGate) {
  for (let it = 0; it < 4; it++) {
    let hit = null;
    for (const c of W.colliders) {
      if (c.off || (c.gate && ignoreGate)) continue;
      if (c === W.props.hedge.col && G.hedgeBurned) continue;
      if (pos.x + r > c.x0 && pos.x - r < c.x1 && pos.z + r > c.z0 && pos.z - r < c.z1) { hit = c; break; }
    }
    if (!hit) return true;
    const o = [[hit.x0 - r - pos.x, 0], [hit.x1 + r - pos.x, 0], [0, hit.z0 - r - pos.z], [0, hit.z1 + r - pos.z]];
    o.sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]));
    pos.x += o[0][0] + Math.sign(o[0][0]) * 0.01; pos.z += o[0][1] + Math.sign(o[0][1]) * 0.01;
  }
  return false;
}
function moveCircle(pos, dx, dz, r, ignoreGate) {
  if (blocked(pos.x, pos.z, r, ignoreGate)) { if (!pushOut(pos, r, ignoreGate)) { pos.x += dx; pos.z += dz; } return; }
  if (!blocked(pos.x + dx, pos.z, r, ignoreGate)) pos.x += dx;
  if (!blocked(pos.x, pos.z + dz, r, ignoreGate)) pos.z += dz;
}

// ---------------------------------------------------------------- explore
const EXP_OFF = V3(0, 8.2, 10.8);
let expTilt = 0.42;
// explore camera yaw: drag on the right side of the screen (or Q/E) to swing the camera round Cole
let camYaw = 0, camYawS = 0;
const FACE_ANG = { down: 0, right: Math.PI / 2, up: Math.PI, left: -Math.PI / 2 };
function setFacing(f) { player.heading = camYaw + FACE_ANG[f]; player.facing = f; }
function facingFromHeading() {
  const r = player.heading - camYawS, sx = Math.sin(r), sz = Math.cos(r);
  return Math.abs(sx) > Math.abs(sz) * 1.05 ? (sx < 0 ? 'left' : 'right') : (sz < 0 ? 'up' : 'down');
}
function exploreCamTarget(outP, outQ) {
  const sy = Math.sin(camYawS), cy = Math.cos(camYawS);
  const look = V3(player.pos.x - sy * 1.5, 1.0, player.pos.z - cy * 1.5);
  const p = player.pos.clone().add(V3(sy * EXP_OFF.z, EXP_OFF.y, cy * EXP_OFF.z));
  if (outP) outP.copy(p);
  const m = new THREE.Matrix4().lookAt(p, look, V3(0, 1, 0));
  if (outQ) outQ.setFromRotationMatrix(m);
}
function segHitsBox(a, b, bx, pad) {
  // slab test: segment a->b against the building's AABB grown by pad (x/z) and its height
  let t0 = 0, t1 = 1;
  const mn = [bx.box[0] - pad, 0, bx.box[2] - pad], mx = [bx.box[1] + pad, bx.h + 0.5, bx.box[3] + pad];
  const A = [a.x, a.y, a.z], D = [b.x - a.x, b.y - a.y, b.z - a.z];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(D[i]) < 1e-6) { if (A[i] < mn[i] || A[i] > mx[i]) return false; continue; }
    let u = (mn[i] - A[i]) / D[i], v = (mx[i] - A[i]) / D[i]; if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return false;
  }
  return true;
}
function updateBuildingFade(dt) {
  const exploring = (E && E.open) || !E && (G.mode === 'explore' || G.mode === 'dialog' || G.mode === 'menu' || G.mode === 'transition' || G.mode === 'pick');
  const head = V3(player.pos.x, 1.0, player.pos.z), cam = camera.position;
  for (const b of W.buildings) {
    const u = b.userData;
    u.want = exploring && (segHitsBox(cam, head, u, 0.6) || segHitsBox(cam, cam.clone().setY(0), u, 2.2)) ? 0.18 : 1;
    u.fade = lerp(u.fade, u.want, Math.min(1, dt * 8));
    for (const m of b.material) { m.opacity = u.fade; m.depthWrite = u.fade > 0.9; }
  }
}
function nearestInteract() {
  let best = null, bd = 2.3;
  const p = player.pos;
  for (const n of npcs) { const d = n.pos.distanceTo(p); if (d < bd) { bd = d; best = { kind: 'npc', n, label: 'TALK' }; } }
  for (const ch of [W.props.chest, W.props.vaultChest]) if (!ch.opened) { const d = ch.pos.distanceTo(p); if (d < bd) { bd = d; best = { kind: 'chest', ch, label: 'OPEN' }; } }
  for (const h of HAUNTS) if (!G.cleared[h.key] && h.pos.distanceTo(p) < 3.2) best = { kind: 'haunt', h, label: 'FIGHT' };
  if (G.act2) {
    if (Math.abs(p.x) < 2.5 && Math.abs(p.z + 70.4) < 1.8) best = { kind: 'door', to: V3(0, 0, -89), face: 'up', label: 'ENTER' };
    if (Math.abs(p.x) < 2.5 && Math.abs(p.z + 88.2) < 1.8) best = { kind: 'door', to: V3(0, 0, -69.4), face: 'down', label: 'ENTER' };
  }
  W.props.candles.forEach((c, i) => { if (!c.snuffed && c.pos.distanceTo(p) < 2.6) best = { kind: 'candle', i, label: 'SNUFF' }; });
  if (W.props.vaultGate.active && Math.abs(p.x - 95) < 2.5 && Math.abs(p.z + 72) < 4.5) best = { kind: 'vault', label: 'LOOK' };
  if (W.props.gate.active && Math.abs(p.z + 33) < 2.5 && Math.abs(p.x) < 9) best = { kind: 'gate', label: 'LOOK' };
  if (!G.hedgeBurned && W.props.hedge.pos.distanceTo(p) < 3.2) best = { kind: 'hedge', label: 'LOOK' };
  return best;
}
let curInteract = null;
function interact() {
  if (G.mode !== 'explore' || !curInteract) return;
  const c = curInteract;
  if (c.kind === 'npc') startDialog(G.act2 && c.n.act2Lines ? c.n.act2Lines : typeof c.n.lines === 'function' ? c.n.lines() : c.n.lines);
  else if (c.kind === 'gate') startDialog(['A blood ward hums across Main Street, warm as a heartbeat.', 'Two anchors feed it: one west down ROOK STREET, one east in the NIGHT MARKET.']);
  else if (c.kind === 'hedge') startDialog(['Thorns, black and wet, choke the alley. They twitch when you get close.', 'Fire would clear them. Use the BURN button.']);
  else if (c.kind === 'chest') {
    const ch = c.ch; ch.opened = true; ch.lid.rotation.z = -1.1; ch.lid.position.y += 0.25; ch.lid.position.x -= 0.4;
    G.maxHearts += 2; G.hearts = G.maxHearts; drawHearts(); sfx.pickup();
    burst(ch.pos.clone().setY(1), 0xffd060, 30, 3, 3);
    if (ch === W.props.vaultChest) { G.pickQueue.push('FOUNDRY BOON'); startDialog(['You found a HEART CHARM and a forge-blessed charm!', 'Max hearts +1. Choose a boon.']); dlgAfter = () => { G.mode = 'pick'; RPG.runPicks(rpgApi, () => { G.mode = 'explore'; }); }; }
    else startDialog(['You found a HEART CHARM!', 'Max hearts +1, and you feel fully restored.']);
  }
  else if (c.kind === 'haunt') startEncounter(c.h.key);
  else if (c.kind === 'door') doorTo(c.to, c.face);
  else if (c.kind === 'candle') { sfx.mist(); startEncounter('I' + (c.i + 1)); }
  else if (c.kind === 'vault') startDialog(['A blood seal bars the foundry vault.', `Three blood candles feed it. Snuffed: ${W.props.candles.filter(x => x.snuffed).length}/3.`]);
}
function burnHedge() {
  if (G.hedgeBurned || G.will < 30) { if (G.will < 30) hint('Not enough will.', 1.5); return; }
  G.will -= 30; G.hedgeBurned = true; sfx.flare(); sfx.burn(); if (COLE6) { player.pose = 23; player.poseT = 0.7; }
  const h = W.props.hedge; fx('fire', V3(14, 1.4, 19), 4, 0.7, true);
  let k = 0;
  const iv = setInterval(() => {
    burst(V3(14 + rand(-0.4, 0.4), rand(0.3, 2.4), rand(17.3, 20.7)), Math.random() < 0.5 ? 0xff8a30 : 0xffd060, 6, 2, 3, -1, 0.8);
    fxLight.position.set(14, 1.5, 19); fxLight.intensity = 30 + Math.random() * 20;
    h.group.children.forEach(c => { c.scale.y = Math.max(0.01, 1 - k / 30); });
    if (++k > 30) { clearInterval(iv); h.group.visible = false; fxLight.intensity = 0; }
  }, 40);
}

let dlg = null, dlgAfter = null;
function startDialog(lines) { G.mode = 'dialog'; dlg = { lines, i: 0, ch: 0 }; $('dialog').classList.add('show'); showLine(); }
// dialog portraits: picked from the speaker's name at the start of the line; plain lines are Cole thinking
const FACES = { MARROW: 'marrow', TEODOR: 'teodor', 'SISTER AGNES': 'agnes', MAGGIE: 'maggie', FINN: 'finn', GRUB: 'grub', COLE: 'cole' };
function showLine() {
  dlg.ch = 0; $('dlgText').textContent = '';
  const m = /^([A-Z][A-Z .']+):/.exec(dlg.lines[dlg.i] || ''), face = m ? FACES[m[1]] : 'cole';
  const f = $('dlgFace'); if (face) { f.src = `assets/portraits/${face}.png`; f.classList.add('on'); } else f.classList.remove('on');
}
function advanceDialog() {
  if (!dlg) return;
  const line = dlg.lines[dlg.i];
  if (dlg.ch < line.length) { dlg.ch = line.length; $('dlgText').textContent = line; return; }
  dlg.i++;
  if (dlg.i >= dlg.lines.length) { dlg = null; $('dialog').classList.remove('show'); G.mode = 'explore'; if (dlgAfter) { const f = dlgAfter; dlgAfter = null; f(); } return; }
  showLine();
}
function updateDialog(dt) {
  if (!dlg) return;
  const line = dlg.lines[dlg.i];
  if (dlg.ch < line.length) {
    const before = Math.floor(dlg.ch); dlg.ch = Math.min(line.length, dlg.ch + dt * 55);
    if (Math.floor(dlg.ch) !== before && Math.floor(dlg.ch) % 3 === 0) sfx.talk();
    $('dlgText').textContent = line.slice(0, Math.floor(dlg.ch));
  }
}

function updateExplore(dt) {
  let mx = stick.x, mz = stick.y;
  if (keys.KeyW || keys.ArrowUp) mz = -1; if (keys.KeyS || keys.ArrowDown) mz = 1;
  if (keys.KeyA || keys.ArrowLeft) mx = -1; if (keys.KeyD || keys.ArrowRight) mx = 1;
  if (keys.KeyQ) camYaw -= dt * 2.2; if (keys.KeyE) camYaw += dt * 2.2;
  camYawS += (camYaw - camYawS) * Math.min(1, dt * 10);
  const L = Math.min(1, Math.hypot(mx, mz));
  // screen-relative input turned into world space by the camera's yaw
  const cyw = Math.cos(camYaw), syw = Math.sin(camYaw), wx = mx * cyw + mz * syw, wz = mz * cyw - mx * syw;
  // ease into and out of a run instead of snapping
  const want = L > 0.15 ? V3(wx, 0, wz).normalize().multiplyScalar(4.4 * L) : V3();
  player.vel.lerp(want, Math.min(1, dt * (L > 0.15 ? 11 : 15)));
  const spd = player.vel.length(), wasMoving = player.moving;
  player.moving = spd > 0.35;
  if (spd > 0.02) moveCircle(player.pos, player.vel.x * dt, player.vel.z * dt, 0.35);
  if (L > 0.15) player.heading = Math.atan2(wx, wz);
  { const nf = facingFromHeading(); if (nf !== player.facing) { player.facing = nf; player.turnT = 0.12; } }
  if (player.moving) {
    // frames advance with distance travelled (6-frame cycle, 0.42 m a frame: about 10 frames a second at full pace)
    const before = Math.floor(player.walk);
    player.walk += spd * dt / (COLE6 ? 0.42 : 0.6);
    const now = Math.floor(player.walk);
    if (now !== before && (COLE6 ? now % 3 === 0 : now % 2 === 1)) { sfx.step(); burst(V3(player.pos.x, 0.08, player.pos.z), 0x6a6474, 4, 0.7, 0.5, 3, 0.35); }
  } else { if (wasMoving) player.stopT = 0.18; player.walk = 0; }
  // pickups
  if (rosary.core.visible && rosary.pos.distanceTo(player.pos) < 1.1) {
    rosary.s.visible = rosary.core.visible = false; if (G.quest.rosary < 2) G.quest.rosary = 2;
    sfx.pickup(); banner('FOUND', "Sister Agnes's rosary", 2.2, 'gold'); hint('Bring it to Sister Agnes in the Fish Market.', 3); setObjective();
  }
  for (const t of tonics) if (!t.taken && t.pos.distanceTo(player.pos) < 1.0) {
    t.taken = true; t.s.visible = t.core.visible = false; G.hearts = Math.min(G.maxHearts, G.hearts + (knows('ledger') ? 8 : 4)); drawHearts(); sfx.pickup();
    burst(V3(t.pos.x, 0.8, t.pos.z), 0xff5070, 24, 2.5, 3); floatText(V3(t.pos.x, 1.6, t.pos.z), 'TONIC +2♥', 'heal');
  }
  // hauntings: a nudge that this one is optional
  for (const h of HAUNTS) if (!h.warned && !G.cleared[h.key] && h.pos.distanceTo(player.pos) < 6) { h.warned = true; hint('A haunting lingers here. Tap FIGHT to face it, or just walk on.', 4); }
  // sealed traps
  for (const k in SEALS) if (!G.cleared[k] && SEALS[k].test(player.pos)) { sealTrap(k); return; }
  G.trailT = (G.trailT || 0) + dt;
  if (G.trailT > 0.4) { G.trailT = 0; G.trail.push(player.pos.clone()); if (G.trail.length > 6) G.trail.shift(); }
  updateRegion();
  // zones
  for (const k in ZONES) {
    if (G.cleared[k]) continue;
    if (k === 'C' && W.props.gate.active) continue;
    if (k === 'D' && !G.act2) continue;
    const r = ZONES[k].rect, p = player.pos, inside = p.x > r[0] && p.x < r[1] && p.z > r[2] && p.z < r[3];
    if (G.zoneSkip === k) { if (!inside) G.zoneSkip = null; continue; }
    if (inside) { startEncounter(k); return; }
  }
  curInteract = nearestInteract();
  const lab = curInteract ? curInteract.label : '';
  if ($('btnAct').dataset.l !== lab) { $('btnAct').dataset.l = lab; $('btnAct').style.display = lab ? 'flex' : 'none'; const ai = { ENTER: 'door', TALK: 'lantern', OPEN: 'key', FIGHT: 'skull', SNUFF: 'candle', LOOK: 'compass' }[lab]; $('btnAct').innerHTML = (ai ? `<img src="assets/icons/${ai}.png">` : '') + lab; }
  $('btnBurn').style.display = (!G.hedgeBurned && W.props.hedge.pos.distanceTo(player.pos) < 3.2) ? 'flex' : 'none';
  G.will = Math.min(G.maxWill, G.will + dt * 10);
}
const SEALS = {
  Y: { name: "TANNER'S YARD", walls: ['tanner'], test: (p) => p.x < -82.6 && p.z > 57 && p.z < 63 },
  BR: { name: 'THE IRON BRIDGE', walls: ['bridgeS'], test: (p) => G.act2 && Math.abs(p.x) < 4 && p.z < -110.5 && p.z > -122 },
  W9: { name: 'WAREHOUSE 9', walls: ['w9'], test: (p) => G.act2 && p.z < -187.2 && p.x > 20 && p.x < 32 },
};
function sealTrap(key) {
  G.mode = 'sealing';
  sfx.ambush(); banner('SEALED IN!', SEALS[key].name, 1.6, 'red');
  $('stick').style.display = 'none'; stick.id = null; stick.x = stick.y = 0;
  for (const wn of SEALS[key].walls) {
    const s = W.props.seals[wn]; s.col.off = false; s.group.visible = true;
    let k = 0; const iv = setInterval(() => { k++; s.group.scale.y = Math.min(1, k / 10); burst(V3(rand(s.col.x0, s.col.x1), rand(0.2, 2.5), rand(s.col.z0, s.col.z1)), 0x8a1020, 4, 2, 2, 4, 0.6); if (k >= 12) clearInterval(iv); }, 40);
  }
  setTimeout(() => startEncounter(key), 1300);
}
function unseal(s) {
  let k = 10; sfx.burn();
  const iv = setInterval(() => { k--; s.group.scale.y = Math.max(0.01, k / 10); burst(V3((s.col.x0 + s.col.x1) / 2, rand(0.2, 2.5), rand(s.col.z0, s.col.z1)), 0xff8a30, 5, 2, 3, -1, 0.7); if (k <= 0) { clearInterval(iv); s.group.visible = false; s.col.off = true; } }, 60);
}
const REGIONS = [
  { name: 'BELL STREET', sub: 'Behind St. Varna', r: [-9, 9, -108, -86] }, { name: 'THE IRON BRIDGE', sub: 'Over the black river', r: [-4.5, 4.5, -124.5, -107.5] },
  { name: 'FISH MARKET', sub: 'Nothing here is fresh', r: [-40, -14, -164, -134] }, { name: 'WAREHOUSE ROW', sub: 'Mind the drains', r: [19.5, 23.5, -186, -134] },
  { name: 'WAREHOUSE 9', sub: '', r: [20, 50, -212, -186] }, { name: 'PIER LANE', sub: '', r: [-4, 4, -168, -134] }, { name: 'THE BLACK PIER', sub: 'The black barge waits', r: [-14, 14, -207, -168] },
  { name: 'WHARF ROAD', sub: 'Act II · The Wharf', r: [-140, 140, -134.5, -123.5] },
  { name: 'THE NARROWS', sub: 'A long way round', r: [-41, -36, 9, 58] }, { name: 'THE NARROWS', sub: 'A long way round', r: [-83, -36, 57, 63] },
  { name: "TANNER'S YARD", sub: 'Something stinks of old blood', r: [-105, -83, 27, 75] },
  { name: 'CANAL WALK', sub: 'Black water, no reflections', r: [46, 51, -75, -9] }, { name: 'CANAL WALK', sub: 'Black water, no reflections', r: [46, 64, -75, -69] },
  { name: 'OLD IRONWORKS', sub: 'The furnace never went out', r: [64, 105, -93, -51] },
  { name: 'BRIAR ALLEY', sub: '', r: [9, 34, 16, 22] },
  { name: 'ROOK STREET', sub: 'West of Main', r: [-60, -9, -9, 9] }, { name: 'NIGHT MARKET', sub: 'East of Main', r: [9, 60, -9, 9] },
  { name: 'ST. VARNA PLAZA', sub: '', r: [-20, 20, -75, -34] },
  { name: 'MAIN STREET', sub: 'Old Town', r: [-9, 9, -34, 52] },
];
let curRegion = null;
function updateRegion() {
  const p = player.pos;
  const r = REGIONS.find(q => p.x > q.r[0] && p.x < q.r[1] && p.z > q.r[2] && p.z < q.r[3]);
  const name = r ? r.name : null;
  if (name && name !== curRegion) { curRegion = name; if (G.t > 5) { $('area').innerHTML = `${name}<small>${r.sub}</small>`; $('area').classList.remove('show'); void $('area').offsetWidth; $('area').classList.add('show'); } }
}
function updatePlayerSprite(dt) {
  const m = player.mesh, ph = player.walk;
  const bob = player.moving ? Math.abs(Math.sin(ph * Math.PI / (COLE6 ? 3 : 1))) * (COLE6 ? 0.03 : 0.05) : 0;
  m.position.set(player.pos.x, 0.06 + bob, player.pos.z);
  m.rotation.order = 'YXZ'; m.rotation.set(-expTilt, camYawS, player.moving ? Math.sin(ph * Math.PI / (COLE6 ? 3 : 2)) * (COLE6 ? 0.015 : 0.03) : 0);
  let sx = 1, sy = 1;
  if (!player.moving && !COLE6) { const br = Math.sin(G.t * 2.4) * 0.012; sy += br; sx -= br * 0.5; } // breathing (the v2 sheet draws its own)
  if (player.turnT > 0) { player.turnT -= dt; sx *= 0.72 + 0.28 * (1 - Math.max(0, player.turnT) / 0.12); } // quick turn squash
  if (player.stopT > 0) { player.stopT -= dt; const k = Math.max(0, player.stopT) / 0.18; sy *= 1 - 0.05 * k; sx *= 1 + 0.04 * k; } // settle on stop
  if (E && E.open && E.inCover) sy *= 0.84; // crouched behind cover
  if (E && E.open && E.dodge) { // tuck and roll (squash low, tumble toward the roll)
    const k = Math.sin(Math.min(1, E.dodge.t / DODGE_TIME) * Math.PI), side = Math.sign(E.dodge.dir.x * Math.cos(camYawS) - E.dodge.dir.z * Math.sin(camYawS)) || 1;
    sy *= 1 - 0.35 * k; sx *= 1 + 0.15 * k; m.rotation.z = -side * k * 0.9; m.position.y -= 0.1 * k;
  }
  m.scale.set(sx, sy, 1);
  if (COLE6) {
    const base = player.facing === 'down' ? 0 : player.facing === 'up' ? 6 : 12;
    let fr = player.moving ? base + Math.floor(ph) % 6 : base;
    if (!player.moving && player.facing === 'down') fr = 18 + [0, 1, 2, 3, 2, 1][Math.floor(G.t * 3) % 6]; // idle breathing
    if (player.poseT > 0) { player.poseT -= dt; fr = player.pose; }
    setFrame(m, fr, player.facing === 'left' && fr >= 12 && fr < 18);
  } else {
    const seq = [0, 1, 0, 2], f = player.moving ? seq[Math.floor(ph) % 4] : 0;
    const base = player.facing === 'down' ? 0 : player.facing === 'up' ? 3 : 6;
    setFrame(m, base + f, player.facing === 'left');
  }
  player.shadow.position.set(player.pos.x, 0.07, player.pos.z); player.shadow.visible = m.visible;
  player.shadow.scale.set(1.1 - bob, 1, 0.6 - bob * 0.5);
  for (const n of npcs) {
    n.mesh.rotation.order = 'YXZ'; n.mesh.rotation.set(-expTilt, camYawS, 0);
    const alt = n.frames.length > 1 && ((G.t + n.pos.x * 0.37) % 3.4) > 2.5 ? 1 : 0;
    setFrame(n.mesh, n.frames[alt], false);
    const br = Math.sin(G.t * 2 + n.pos.z) * 0.01; n.mesh.scale.set(1 - br * 0.5, 1 + br, 1);
    if (n.mark) { n.mark.visible = n.mesh.visible && !!n.news && n.news(); n.mark.position.set(n.pos.x, 2.75 + Math.sin(G.t * 3) * 0.08, n.pos.z); }
  }
}

// ---------------------------------------------------------------- camera animation
let camAnim = null;
function animateCam(toP, toQ, dur, done) {
  camAnim = { fp: camera.position.clone(), fq: camera.quaternion.clone(), tp: toP.clone(), tq: toQ.clone(), t: 0, dur, done };
}
function updateCamAnim(dt) {
  if (!camAnim) return false;
  camAnim.t += dt / camAnim.dur;
  const k = ease(Math.min(1, camAnim.t));
  camera.position.lerpVectors(camAnim.fp, camAnim.tp, k);
  camera.position.y += Math.sin(k * Math.PI) * 2.5;
  camera.quaternion.slerpQuaternions(camAnim.fq, camAnim.tq, k);
  if (camAnim.t >= 1) { const d = camAnim.done; camAnim = null; d && d(); }
  return true;
}
function setFov(enc) {
  const a = camera.aspect;
  if (enc === 'open') camera.fov = a < 1 ? 64 : 46;
  else if (enc) { const h = 74 * Math.PI / 180; camera.fov = clamp(2 * Math.atan(Math.tan(h / 2) / a) * 180 / Math.PI, 34, 78); }
  else camera.fov = a < 1 ? 52 : 36;
  camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------- encounter core
function coverPose(cv, eyeY, outP, outQ) {
  outP.set(cv.p[0], eyeY, cv.p[1]);
  const m = new THREE.Matrix4().lookAt(outP, V3(cv.l[0], 1.9, cv.l[1]), V3(0, 1, 0));
  outQ.setFromRotationMatrix(m);
}
function sortCovers(st) {
  const c0 = st.covers[0], f = V3(c0.l[0] - c0.p[0], 0, c0.l[1] - c0.p[1]).normalize();
  const right = V3().crossVectors(f, V3(0, 1, 0));
  st.covers.sort((a, b) => (a.p[0] * right.x + a.p[1] * right.z) - (b.p[0] * right.x + b.p[1] * right.z));
}
for (const k in ENC) ENC[k].stages.forEach(st => {
  // stand a little further back so the cover stays in frame when popped up
  for (const c of st.covers) { const f = V3(c.l[0] - c.p[0], 0, c.l[1] - c.p[1]).normalize(); c.p[0] -= f.x * 0.75; c.p[1] -= f.z * 0.75; }
  sortCovers(st);
});

function newEncounterState(key, def) {
  return {
    key, def, stageI: 0, waveI: -1, coverI: 0, ammo: maxAmmo(), recall: recallMax(), slow: 0, recallT: 0, combo: 0, popY: 1.86, duckY: 0.84, eye: 1.86,
    ducked: false, duckT: 0, shieldOn: false, shieldT: 0, shieldBroken: 0, flareArmed: false, pending: [], waveT: 0,
    shift: null, rail: null, startT: G.t, shots: 0, hits: 0, heads: 0, parries: 0, taken: 0, kills: 0,
    shake: 0, yaw: 0, pitch: 0, ended: false, anchorPhase: false, boss: null, firstFight: !Object.values(G.cleared).some(Boolean), tutStep: 0, tutT: 0,
  };
}
function startEncounter(key) {
  if (isOpenFight(key)) { startOpenEncounter(key); return; }
  const def = ENC[key];
  G.mode = 'transition';
  $('stick').style.display = 'none'; stick.id = null; stick.x = stick.y = 0;
  E = newEncounterState(key, def);
  player.mesh.visible = false; $('area').classList.remove('show');
  sfx.ambush(); music(true);
  banner('AMBUSH!', def.name, 2.0, 'red');
  document.body.classList.add('enc'); document.body.classList.remove('exp');
  setFov(true);
  const st = def.stages[0], cvr = st.covers.find(c => c.start) || st.covers[0];
  E.coverI = st.covers.indexOf(cvr);
  const p = V3(), q = new THREE.Quaternion(); coverPose(cvr, E.popY, p, q);
  animateCam(p, q, 1.4, () => { G.mode = 'encounter'; startWave(0); updateCoverButtons(); });
  drawAmmo(); drawBurn();
}
function stage() { return E.os || E.def.stages[E.stageI]; }
function cover() { return stage().covers[E.coverI]; }
function coverPos() { // current ground position of the player (handles shifting)
  if (E.open) return V3(player.pos.x, 0, player.pos.z);
  if (E.shift) return E.shift.pos; const c = cover(); return V3(c.p[0], 0, c.p[1]);
}
function startWave(i) {
  E.waveI = i; E.waveT = 0; E.lastKillT = G.t;
  const w = stage().waves[i];
  if (w === 'anchor') {
    const a = ANCHORS[E.def.anchor]; a.warded = false; E.anchorPhase = true; G.seen.anchor = true;
    a.bubble.visible = false; banner('THE ANCHOR IS EXPOSED', 'Shoot it — magic hits harder', 2.2, 'red'); sfx.mist();
    return;
  }
  if (w[0] === 'boss') { E.pending = []; spawnBoss(); return; }
  E.pending = w.map(e => ({ type: e[0], a: e[1], b: e[2], at: e[3] || 0 }));
}
function updateCoverButtons() {
  const n = stage().covers.length, show = G.mode === 'encounter' && !E.rail && !E.open;
  $('btnL').style.display = show && E.coverI > 0 ? 'flex' : 'none';
  $('btnR').style.display = show && E.coverI < n - 1 ? 'flex' : 'none';
}
function shiftCover(d) {
  if (!E || G.mode !== 'encounter' || E.shift || E.rail) return;
  const n = stage().covers.length, ni = E.coverI + d;
  if (ni < 0 || ni >= n) return;
  const a = cover(), b = stage().covers[ni];
  E.shift = { from: a, to: b, t: 0, pos: V3(a.p[0], 0, a.p[1]) };
  E.coverI = ni; sfx.step(); updateCoverButtons();
}
function encounterCamera(dt) {
  const c = cover();
  let px = c.p[0], pz = c.p[1], lx = c.l[0], lz = c.l[1];
  const wantDuck = (ctl.cover || keys.Space) || !!E.shift;
  E.ducked = wantDuck;
  if (E.shift) {
    E.shift.t += dt / 0.38; const k = ease(Math.min(1, E.shift.t));
    px = lerp(E.shift.from.p[0], E.shift.to.p[0], k); pz = lerp(E.shift.from.p[1], E.shift.to.p[1], k);
    lx = lerp(E.shift.from.l[0], E.shift.to.l[0], k); lz = lerp(E.shift.from.l[1], E.shift.to.l[1], k);
    E.shift.pos.set(px, 0, pz);
    if (E.shift.t >= 1) E.shift = null;
  }
  if (E.rail) {
    const r = E.rail; r.t += dt / r.dur; const k = ease(Math.min(1, r.t));
    px = lerp(r.from.p[0], r.to.p[0], k); pz = lerp(r.from.p[1], r.to.p[1], k);
    lx = lerp(r.from.l[0], r.to.l[0], k); lz = lerp(r.from.l[1], r.to.l[1], k);
    if (r.t >= 1) { E.rail = null; updateCoverButtons(); startWave(0); }
  }
  const targetY = (E.ducked && !E.rail) ? E.duckY : E.popY;
  E.eye = lerp(E.eye, targetY, Math.min(1, dt * 14));
  const bob = E.rail ? Math.abs(Math.sin(G.t * 9)) * 0.08 : Math.sin(G.t * 1.3) * 0.015;
  camera.position.set(px, E.eye + bob, pz);
  const d = V3(lx, 1.75 - (E.popY - E.eye) * 0.3, lz).sub(camera.position).normalize();
  if (E.rail) { E.yaw = lerp(E.yaw, 0, Math.min(1, dt * 3)); E.pitch = lerp(E.pitch, 0, Math.min(1, dt * 3)); }
  const yaw = Math.atan2(d.x, d.z) - E.yaw, pitch = clamp(Math.asin(clamp(d.y, -1, 1)) + E.pitch, -0.6, 0.7);
  camera.lookAt(camera.position.x + Math.sin(yaw) * Math.cos(pitch), camera.position.y + Math.sin(pitch), camera.position.z + Math.cos(yaw) * Math.cos(pitch));
  if (E.shake > 0) { E.shake -= dt; camera.rotation.x += rand(-1, 1) * E.shake * 0.05; camera.rotation.y += rand(-1, 1) * E.shake * 0.05; }
}

function eyePos() { return camera.position.clone(); }
function canShoot() { return G.mode === 'encounter' && !E.ducked && !E.shieldOn && !E.shift && !E.rail && E.eye > E.popY - 0.06; }

function pickAt(x, y, extra = []) {
  const r = cv.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera); raycaster.far = 120;
  const targets = [...W.solids, ...extra];
  for (const e of enemies) if (!e.dead && e.mesh.visible) targets.push(e.mesh);
  for (const b of bolts) if (!b.reflected) targets.push(b.hit);
  for (const d of drops) targets.push(d.hit);
  for (const k in ANCHORS) if (!ANCHORS[k].dead) { targets.push(ANCHORS[k].mesh); if (ANCHORS[k].warded) targets.push(ANCHORS[k].bubble); }
  const hits = raycaster.intersectObjects(targets, false);
  for (const h of hits) {
    if (h.object.userData.spr) { const r = spriteHit(h); if (!r.ok) continue; h.fy = r.fy; }
    if (h.object.isPoints || h.object.isLine) continue;
    return h;
  }
  return null;
}
function isTarget(h) { const u = h && h.object.userData; return !!(u && (u.enemy || u.bolt || u.drop || u.anchor)); }

function shoot(x, y) {
  if (E.open) { shootOpen(x, y); return; }
  if (!canShoot()) {
    if (E.ducked && !E.shift) hint('Release COVER to pop up and shoot', 1.2);
    return;
  }
  if (E.reloadT > 0) return;
  if (E.ammo <= 0) { sfx.empty(); drawAmmo(); hint('Out of rounds — hold COVER to reload', 1.6); return; }
  E.ammo--; E.shots++; drawAmmo(); sfx.shot();
  hud.gun.classList.remove('kick'); void hud.gun.offsetWidth; hud.gun.classList.add('kick');
  gunImg.src = HANDS[1].src; recoilT = 0.09;
  flashLight.position.copy(camera.position).add(V3(0, -0.2, 0)); flashLight.intensity = 25;
  hud.reticle.style.left = x + 'px'; hud.reticle.style.top = y + 'px'; hud.reticle.className = ''; void hud.reticle.offsetWidth; hud.reticle.className = 'show';
  let h = pickAt(x, y);
  if (h && h.object.userData.barrel && h.object.userData.barrel.alive) { blowBarrel(h.object.userData.barrel); return; }
  if (!isTarget(h)) { // gentle aim assist for thumbs
    let best = null, bd = 1e9;
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, r = i < 6 ? 16 : 30;
      const h2 = pickAt(x + Math.cos(a) * r, y + Math.sin(a) * r);
      if (isTarget(h2) && r < bd) { bd = r; best = h2; }
    }
    if (best) h = best;
  }
  if (!h) return;
  const u = h.object.userData;
  if (u.enemy) { E.hits++; damageEnemy(u.enemy, 'bullet', h.fy, h.point); }
  else if (u.bolt) { E.hits++; destroyBolt(u.bolt, true); addScore(50, h.point, 'SHOT DOWN'); }
  else if (u.drop) { collectDrop(u.drop); }
  else if (u.anchor) { E.hits++; hitAnchor(u.anchor, 1, h.point); }
  else if (u.anchorBubble) { burst(h.point, 0xff4060, 8, 3, 1); sfx.ricochet(); floatText(h.point, 'WARDED', 'warn'); }
  else { fx('muzzle', h.point, 0.55, 0.16, true); burst(h.point, 0xffd080, 6, 4, 1.5, 9, 0.35); burst(h.point, 0x55504a, 4, 2, 1, 9, 0.5); if (Math.random() < 0.4) sfx.ricochet(); E.combo = Math.max(0, E.combo - 1); }
}
function manualReload() {
  if (!E || G.mode !== 'encounter' || E.ammo === maxAmmo() || E.reloadT > 0) return;
  E.reloadT = rk('loader') ? 0.45 : 1.0; drawAmmo(); if (!E.open) hint('Reloading…', 1);
}

// ----- magic
function armFlare() {
  if (!E || G.mode !== 'encounter') return;
  if (G.will < flareCost()) { hint('Not enough will for FLARE', 1.2); return; }
  E.flareArmed = !E.flareArmed; $('btnFlare').classList.toggle('armed', E.flareArmed);
  if (E.flareArmed && E.bindArmed) { E.bindArmed = false; $('btnBind').classList.remove('armed'); }
  if (E.flareArmed) hint('FLARE ready — tap a target (or drag from the button)', 2);
}
function armBind() {
  if (!E || G.mode !== 'encounter' || !G.hasBind) return;
  if (G.will < bindCost()) { hint('Not enough will for BIND', 1.2); return; }
  E.bindArmed = !E.bindArmed; $('btnBind').classList.toggle('armed', E.bindArmed);
  if (E.bindArmed) { E.flareArmed = false; $('btnFlare').classList.remove('armed'); hint('BIND ready — tap an enemy to chain it', 2); }
}
function castBind(x, y) {
  if (!E || !E.bindArmed || E.shift || E.rail) return;
  if (E.ducked && !E.open) { hint('Pop up to BIND', 1.2); return; }
  let h = pickAt(x, y);
  if (E.open) { const tg = openTarget(x, y, true); h = tg ? tg.h : null; if (h) faceToward(h.point, 0.4); }
  else if (!(h && h.object.userData.enemy)) {
    for (let i = 0; i < 12 && !(h && h.object.userData.enemy); i++) { const a = i / 12 * Math.PI * 2, r = i < 6 ? 18 : 34; const h2 = pickAt(x + Math.cos(a) * r, y + Math.sin(a) * r); if (h2 && h2.object.userData.enemy) h = h2; }
  }
  if (!(h && h.object.userData.enemy)) { hint('BIND needs an enemy', 1); return; }
  const e = h.object.userData.enemy;
  E.bindArmed = false; $('btnBind').classList.remove('armed');
  G.will -= bindCost(); sfx.block(); sfx.shieldUp();
  e.bound = e.type === 'boss' ? 1.6 : 4 * (1 + rk('chains'));
  if (e.state === 'windup') e.state = e.type === 'ghoul' ? 'approach' : e.type === 'vampire' ? 'idle' : e.type === 'boss' ? 'choose' : 'walk';
  burst(h.point, 0x6ff7ff, 26, 3, 2, 2, 0.7); floatText(h.point, 'BOUND', 'shield');
  hud.hand.classList.remove('cast'); void hud.hand.offsetWidth; hud.hand.classList.add('cast'); castFxT = 0.4;
}
const fireballs = [];
function castFlare(x, y) {
  if (!E || !E.flareArmed || G.will < flareCost() || E.shift || E.rail) return;
  if (E.ducked && !E.open) { hint('Pop up to throw FLARE', 1.2); return; }
  let target, start;
  if (E.open) { // thrown from Cole's hand at whatever you tapped, or at that spot on the ground
    const tg = openTarget(x, y); target = tg ? tg.point : groundAt(x, y, 0.3);
    if (!target) return;
    const dir = V3(target.x - player.pos.x, 0, target.z - player.pos.z).normalize();
    start = V3(player.pos.x, 1.3, player.pos.z).addScaledVector(dir, 0.6); faceToward(target, 0.5);
    if (COLE6 && player.facing === 'down') { player.pose = 23; player.poseT = 0.4; }
  }
  E.flareArmed = false; $('btnFlare').classList.remove('armed');
  G.will -= flareCost(); sfx.flare();
  if (!E.open) {
    const h = pickAt(x, y);
    if (h) target = h.point.clone(); else { raycaster.setFromCamera(ndc, camera); target = raycaster.ray.at(30, V3()); }
    start = camera.position.clone().add(V3(0, -0.35, 0)).addScaledVector(raycaster.ray.direction, 0.6);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: W.fireTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.set(1.1, 1.1, 1); s.position.copy(start); scene.add(s);
  const vel = target.clone().sub(start).normalize().multiplyScalar(30);
  fireballs.push({ s, vel, target, life: 2 });
  hud.hand.classList.remove('cast'); void hud.hand.offsetWidth; hud.hand.classList.add('cast'); castFxT = 0.4;
  hud.reticle.className = '';
}
function explode(pos) {
  sfx.boom(); fx('fire', pos.clone().setY(Math.max(0.6, pos.y)), 3.6, 0.55, true); burst(pos, 0xffa030, 40, 7, 4, 6, 0.9); burst(pos, 0xffe080, 20, 4, 5, 4, 0.6); burst(pos, 0x40302a, 15, 2, 3, 2, 1.2);
  fxLight.position.copy(pos).setY(pos.y + 1); fxLight.intensity = 120; E && (E.shake = Math.max(E.shake, 0.35));
  const rad = 3.4 * (1 + 0.4 * rk('wildfire'));
  if (rk('wildfire')) burst(pos, 0xff6020, 30 * rk('wildfire'), rad * 1.6, 2, 6, 0.7);
  for (const e of enemies) if (!e.dead && e.pos.distanceTo(V3(pos.x, e.pos.y, pos.z)) < rad) damageEnemy(e, 'fire', 0.5, e.mesh.position.clone().setY(e.pos.y + 1.2));
  for (const k in ANCHORS) { const a = ANCHORS[k]; if (!a.dead && a.pos.distanceTo(V3(pos.x, 0, pos.z)) < rad) { if (a.warded) floatText(a.pos.clone().setY(2.5), 'WARDED', 'warn'); else hitAnchor(a, 5 + 2 * rk('wildfire'), a.pos.clone().setY(2)); } }
  for (const b of bolts.slice()) if (b.pos.distanceTo(pos) < rad) destroyBolt(b, true);
}
function updateFireballs(dt) {
  for (let i = fireballs.length - 1; i >= 0; i--) {
    const f = fireballs[i]; f.life -= dt;
    f.s.position.addScaledVector(f.vel, dt);
    f.s.material.rotation += dt * 10;
    if (Math.random() < 0.8) burst(f.s.position, 0xff8030, 1, 0.5, 0.5, -1, 0.3);
    fxLight.position.copy(f.s.position); fxLight.intensity = Math.max(fxLight.intensity, 40);
    let hitE = enemies.some(e => !e.dead && e.mesh.visible && e.mesh.position.distanceTo(f.s.position) < 1.0 + (e.type === 'boss' ? 1 : 0));
    if (hitE || f.s.position.distanceTo(f.target) < 0.8 || f.life <= 0 || f.s.position.y < 0.1) {
      explode(f.s.position.clone()); scene.remove(f.s); fireballs.splice(i, 1);
    }
  }
}
function castGale() {
  if (!E || G.mode !== 'encounter') return;
  if (!G.hasGale) return;
  if (G.will < 25) { hint('Not enough will for GALE', 1.2); return; }
  if (E.shift || E.rail) return;
  G.will -= 25; sfx.gale();
  $('galeFx').classList.remove('go'); void $('galeFx').offsetWidth; $('galeFx').classList.add('go');
  if (E.open) { // a ring of force all round Cole
    const me = coverPos(), R = 6.5;
    for (const e of enemies) {
      if (e.dead) continue;
      const d = V3(e.pos.x - me.x, 0, e.pos.z - me.z), L = d.length();
      if (L > R) continue;
      if (e.type === 'boss') { e.stagger = 1.4; e.state = 'stagger'; continue; }
      if (e.perch) { damageEnemy(e, 'gale', 0.5, e.mesh.position.clone().setY(e.pos.y + 1.2)); continue; }
      if (L < 1e-3) d.set(1, 0, 0);
      e.knock = d.normalize().multiplyScalar(5.5); e.stun = rk('cyclone') ? 2.8 : 1.4; e.state = 'stun'; e.jumpY = 0;
      damageEnemy(e, 'gale', 0.5, e.mesh.position.clone().setY(1.2));
    }
    for (const b of bolts.slice()) if (!b.reflected && b.pos.distanceTo(V3(me.x, 1, me.z)) < R) destroyBolt(b, true);
    for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; burst(V3(me.x + Math.sin(a) * 1.2, rand(0.3, 1.6), me.z + Math.cos(a) * 1.2), 0xb0f0ff, 1, 9, 0.5, 0, 0.5); }
    bubbleFlash(); return;
  }
  const me = coverPos(), fwd = V3(cover().l[0] - me.x, 0, cover().l[1] - me.z).normalize();
  for (const e of enemies) {
    if (e.dead) continue;
    const d = V3(e.pos.x - me.x, 0, e.pos.z - me.z), L = d.length();
    if (L < 11 && d.clone().normalize().dot(fwd) > 0.3) {
      if (e.type === 'boss') { e.stagger = 1.4; e.state = 'stagger'; floatText(e.mesh.position.clone().setY(3.4), 'STAGGERED', 'warn'); continue; }
      if (e.perch) { damageEnemy(e, 'gale', 0.5, e.mesh.position.clone().setY(e.pos.y + 1.2)); continue; }
      const push = d.normalize().multiplyScalar(4.5);
      e.knock = push; e.stun = rk('cyclone') ? 2.8 : 1.4; e.state = 'stun';
      damageEnemy(e, 'gale', 0.5, e.mesh.position.clone().setY(1.2));
    }
  }
  for (const b of bolts.slice()) if (b.pos.distanceTo(camera.position) < 11) destroyBolt(b, true);
  for (let i = 0; i < 40; i++) burst(camera.position.clone().addScaledVector(fwd, 1.5).add(V3(rand(-2, 2), rand(-1, 0.5), rand(-2, 2))), 0xb0f0ff, 1, 12, 0.5, 0, 0.5);
}

// ----- enemies
const STATS = {
  zombie: { hp: 3, speed: 1.15, head: 0.34, score: 100, melee: 2, windup: 0.9 },
  ghoul: { hp: 2, speed: 5.0, head: 0.4, score: 150, melee: 2, windup: 0.55 },
  vampire: { hp: 4, speed: 0, head: 0.33, score: 250 },
  wraith: { hp: 4, speed: 1.5, head: 0.3, score: 200, melee: 1, windup: 0.7 },
  boss: { hp: 70, speed: 0, head: 0.3, score: 5000 },
  drowned: { hp: 5, speed: 0.95, head: 0.34, score: 150, melee: 2, windup: 1.0 },
};
function spawnEnemy(type, a, b, opts = {}) {
  const st = STATS[type];
  G.seen[type] = true;
  const hp0 = opts.hp || st.hp;
  const e = { type, hp: hp0, maxHp: hp0, st, mesh: makeSprite(opts.kit || KIT[type]), tint: new THREE.Color(1, 1, 1), bound: 0, rise: 0, pos: V3(), state: 'walk', t: 0, anim: Math.random() * 3,
    dead: false, flash: 0, stun: 0, knock: null, cool: rand(0.3, 1.2), hideT: 0, wp: null, perch: null, opacity: 1, jumpY: 0 };
  e.mesh.userData.enemy = e;
  if (type === 'drowned') { if (DROWNED_MAP) e.fmap = DROWNED_MAP; else e.tint.setRGB(0.55, 0.82, 1.05); e.rise = 1.1; sfx.groan(); e.riseFx = true; }
  if (type === 'vampire') {
    const ps = stage().perches; const pi = a % ps.length;
    e.perchI = pi; e.perch = ps[pi]; e.pos.set(e.perch[0], e.perch[1], e.perch[2]);
    e.state = 'appear'; e.opacity = 0; e.throws = 0;
  } else {
    e.pos.set(a, 0, b);
    if (type === 'ghoul') { if (E && E.open) { e.state = 'approach'; e.leapCD = rand(1.5, 3); } else pickGhoulWaypoint(e); }
    if (E && E.open && (type === 'zombie' || type === 'drowned')) e.spd = 1.35; // a touch quicker when you can run
    if (type === 'wraith') { e.opacity = 0.72; e.pos.y = 0.5; }
    if (type === 'zombie' && Math.random() < 0.5) sfx.groan();
    if (type === 'ghoul') sfx.shriek();
  }
  e.mesh.position.copy(e.pos);
  e.shadow = makeShadow(type === 'boss' ? 2.4 : type === 'ghoul' ? 1.3 : type === 'wraith' ? 0.9 : 1.1);
  burst(e.pos.clone().setY(e.pos.y + 1), type === 'vampire' ? 0x601020 : 0x403050, 12, 2, 2, 2, 0.6);
  enemies.push(e);
  return e;
}
function pickGhoulWaypoint(e) {
  const me = coverPos(), dMe = e.pos.distanceTo(me);
  const opts = W.colliders.filter(c => c.cover && !c.thin).map(c => V3((c.x0 + c.x1) / 2, 0, (c.z0 + c.z1) / 2).add(V3(0, 0, 0)).setY(0))
    .map((p, i) => ({ p, d: p.distanceTo(me) })).filter(o => o.d < dMe - 3 && o.d > 5 && o.p.distanceTo(e.pos) < 18 && o.p.clone().sub(me).dot(fwdOf()) > 4);
  if (!opts.length) { e.wp = null; e.state = 'approach'; return; }
  const o = opts[(Math.random() * opts.length) | 0];
  const away = o.p.clone().sub(me).normalize();
  e.wp = o.p.clone().addScaledVector(away, 1.6); e.state = 'dash';
  e.dashFrom = e.pos.clone(); e.dashLen = e.pos.distanceTo(e.wp);
}
function fwdOf() { if (E.open) return V3(Math.sin(player.heading), 0, Math.cos(player.heading)); const me = coverPos(), c = cover(); return V3(c.l[0] - me.x, 0, c.l[1] - me.z).normalize(); }
// How far in front of you the far edge of your cover is (so melee enemies stand just past it).
function reachDist() {
  if (E.open) return 1.05;
  const c = cover(); if (c._reach) return c._reach;
  const me = V3(c.p[0], 0, c.p[1]), f = V3(c.l[0] - c.p[0], 0, c.l[1] - c.p[1]).normalize();
  let best = null;
  for (const b of W.colliders) {
    if (!b.cover || b.thin) continue;
    let t0 = 0, t1 = 6; const A = [me.x, me.z], D = [f.x, f.z], mn = [b.x0 - 0.2, b.z0 - 0.2], mx = [b.x1 + 0.2, b.z1 + 0.2];
    let hit = true;
    for (let i = 0; i < 2; i++) {
      if (Math.abs(D[i]) < 1e-6) { if (A[i] < mn[i] || A[i] > mx[i]) { hit = false; break; } continue; }
      let u = (mn[i] - A[i]) / D[i], v = (mx[i] - A[i]) / D[i]; if (u > v) [u, v] = [v, u];
      t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) { hit = false; break; }
    }
    if (hit && (best === null || t0 < best.t0)) best = { t0, t1 };
  }
  c._reach = best ? best.t1 + 0.7 : 3.1;
  return c._reach;
}
function meleeSpot(e) {
  if (E.open) { // close in on Cole from whichever side they're on, spread out a little
    const me = coverPos(), d = e.pos.clone().sub(me).setY(0); if (d.lengthSq() < 1e-4) d.set(1, 0, 0);
    if (e.slotA === undefined) e.slotA = rand(-0.6, 0.6);
    return me.clone().add(d.normalize().applyAxisAngle(V3(0, 1, 0), e.slotA).multiplyScalar(1.05));
  }
  const me = coverPos(), c = cover();
  const f = V3(c.l[0] - me.x, 0, c.l[1] - me.z).normalize();
  const side = V3(-f.z, 0, f.x);
  if (e.slot === undefined) e.slot = rand(-1.1, 1.1);
  return me.clone().addScaledVector(f, reachDist()).addScaledVector(side, e.slot);
}
function stepToward(e, target, speed, dt) {
  const d = target.clone().sub(e.pos); d.y = 0; const L = d.length();
  if (L < 0.05) return 0;
  const s = Math.min(L, speed * dt);
  if (e.type === 'wraith') { e.pos.x += d.x / L * s; e.pos.z += d.z / L * s; }
  else moveCircle(e.pos, d.x / L * s, d.z / L * s, 0.32, true);
  return L;
}
function damageEnemy(e, kind, fy, point) {
  if (e.dead) return;
  const fireRound = kind === 'bullet' && E && E.burnT > 0;
  if (e.type === 'wraith' && kind === 'bullet' && !knows('restless') && !fireRound) {
    burst(point, 0x80ffe0, 6, 2, 1, 0, 0.4); floatText(point, 'IMMUNE — USE MAGIC', 'warn'); sfx.ricochet(); return;
  }
  if (e.type === 'vampire' && e.opacity < 0.5) return;
  if (e.type === 'boss' && e.opacity < 0.5) return;
  let dmg = 1, head = false;
  if (kind === 'bullet') {
    let headZone = e.st.head + (E && E.recallT > 0 ? 0.12 : 0) + (e.type === 'boss' && knows(bossLore(e)) ? 0.12 : 0);
    head = fy < headZone;
    dmg = (1 + 0.5 * rk('silver')) * (head ? (rk('deadeye') ? 3 : 2) : 1);
    if (head && e.type === 'zombie' && knows('coroner')) dmg += 1;
    if (e.type === 'wraith') dmg *= 0.5;
    if (e.bound > 0 && rk('shackle')) dmg *= 2;
    if (rk('hollow') && e.state === 'windup' && e.type !== 'boss') { e.state = e.type === 'vampire' ? 'idle' : e.type === 'ghoul' ? 'approach' : 'walk'; e.t = 0; e.cool = 1.2; floatText(point.clone().setY(point.y + 0.4), 'STAGGER', 'warn'); }
  }
  else if (kind === 'fire') dmg = (e.type === 'vampire' ? 12 : e.type === 'boss' ? 6 : 4) + 2 * rk('wildfire');
  else if (kind === 'gale') dmg = (e.type === 'wraith' ? 2 : 1) + (rk('cyclone') ? 2 : 0);
  else if (kind === 'reflect') dmg = e.type === 'boss' ? 4 : 6;
  else if (kind === 'mirror') dmg = e.type === 'boss' ? 2 : 3;
  else if (kind === 'thorns') dmg = 2;
  else if (kind === 'lance') dmg = knows(bossLore(e)) ? 18 : 12;
  if (fireRound) { dmg *= e.type === 'vampire' || e.type === 'wraith' ? 2.2 : 1.6; burst(point, 0xff8a30, 10, 3, 2, 3, 0.5); }
  if (e.type === 'ghoul' && knows('ghoulguide')) dmg *= 1.5;
  if (e.type === 'vampire' && knows('redletter')) dmg *= 1.5;
  if (e.type === 'drowned' && knows('manifest')) dmg *= 1.5;
  dmg *= 1 + RPG.TIERS[RPG.tierOf(G, e.type)].bonus;
  e.hp -= dmg; e.flash = 0.12;
  if (E) { E.combo++; if (head) E.heads++; burnGain(head ? 5 : 3); }
  if (head) { sfx.head(); floatText(point, 'HEADSHOT', 'head'); } else sfx.hit();
  burst(point, e.type === 'zombie' ? 0x3a5a20 : e.type === 'wraith' ? 0x80ffe0 : 0x8a1020, head ? 16 : 9, 3, 2, 9, 0.6);
  fx(kind === 'fire' ? 'fire' : e.type === 'wraith' ? 'mist' : e.type === 'drowned' ? 'brine' : 'blood', point, kind === 'fire' ? 1.8 : head ? 1.0 : 0.75, kind === 'fire' ? 0.45 : 0.3);
  if (e.type === 'boss') updateBossBar(e);
  if (e.hp <= 0) killEnemy(e, head);
  else if (e.type === 'vampire' && kind === 'bullet' && !knows('redletter') && Math.random() < 0.35 && e.state !== 'vanish') { e.state = 'vanish'; e.t = 0; }
  else if (kind === 'bullet' && e.type !== 'boss' && e.state !== 'windup') { e.hurtT = 0.15; }
}
function killEnemy(e, head) {
  e.dead = true; e.dieT = 0;
  { const p = e.mesh.position.clone().setY(e.pos.y + (e.type === 'boss' ? 1.6 : 0.9)), big = e.type === 'boss' ? 2.6 : 1.5;
    if (e.type === 'wraith') fx('mist', p, big * 1.2, 0.6); else if (e.type === 'drowned') fx('brine', p.setY(e.pos.y + 0.5), big, 0.5);
    else { fx('ash', p.setY(e.pos.y + 0.5), big, 0.6); if (e.type === 'vampire' || e.type === 'boss') fx('mist', p.clone().setY(e.pos.y + 1.4), big * 1.3, 0.7); } }
  if (E) { E.kills++; E.lastKillT = G.t; burnGain(8); }
  G.kills[e.type] = (G.kills[e.type] || 0) + 1;
  const tier = RPG.tierOf(G, e.type), before = RPG.TIERS[tier].kills === G.kills[e.type] && tier > 0;
  if (before && e.type !== 'boss') floatText(e.mesh.position.clone().setY(e.pos.y + 2.6), RPG.BESTIARY[e.type].name.toUpperCase() + ' ' + RPG.TIERS[tier].name.toUpperCase(), 'warn');
  gainXp(RPG.XP_FOR[e.type] || 0);
  if (rk('harvest')) G.will = Math.min(G.maxWill, G.will + 5 * rk('harvest'));
  addScore(e.st.score * (head ? 1.5 : 1), e.mesh.position.clone().setY(e.pos.y + (e.type === 'boss' ? 3 : 1.9)));
  sfx.die();
  burst(e.mesh.position.clone().setY(e.pos.y + 1), 0x2a2228, 25, 2.5, 2.5, 3, 1.2);
  if (e.type !== 'boss' && Math.random() < 0.14) spawnDrop(e.mesh.position.clone().setY(e.pos.y + 1.2));
  if (e.type === 'boss') bossDeath(e);
}
function removeEnemy(e) { scene.remove(e.mesh); if (e.shadow) scene.remove(e.shadow); e.mesh.material.dispose(); enemies.splice(enemies.indexOf(e), 1); }

// sprites stand upright facing the first-person camera, or lean back like Cole's in the open view
function faceCam(m, e) {
  if (E && E.open) { m.rotation.order = 'YXZ'; m.rotation.set(-expTilt * 0.85, camYawS, 0); }
  else { m.rotation.order = 'XYZ'; m.rotation.set(0, Math.atan2(camera.position.x - e.pos.x, camera.position.z - e.pos.z), 0); }
}
function updateEnemy(e, dt) {
  const m = e.mesh;
  if (e.dead) {
    e.dieT += dt;
    m.scale.y = Math.max(0.05, 1 - e.dieT * 2.2); m.scale.x = 1 + e.dieT * 0.8;
    m.material.opacity = Math.max(0, 1 - e.dieT * 2);
    if (e.dieT > 0.5) removeEnemy(e);
    return;
  }
  e.t += dt; e.anim += dt;
  if (e.flash > 0) { e.flash -= dt; m.material.color.setScalar(4); } else m.material.color.copy(e.tint);
  if (e.hurtT > 0) e.hurtT -= dt;
  const face = () => faceCam(m, e);
  if (e.bound > 0) { // chained by BIND
    e.bound -= dt; if (e.flash <= 0) m.material.color.setRGB(0.6, 1.5, 1.8);
    if (Math.random() < 0.35) burst(m.position.clone().setY(e.pos.y + rand(0.3, 1.8)), 0x6ff7ff, 1, 0.6, 0.3, 0, 0.4);
    setFrame(m, e.fmap ? e.fmap[4] : 4, false); m.position.set(e.pos.x, e.pos.y + (e.jumpY || 0) + 0.04, e.pos.z); face();
    if (e.type === 'boss' || e.type === 'vampire') m.visible = true;
    return;
  }
  if (e.rise > 0) { // climbing out of the river
    if (e.riseFx) { e.riseFx = false; fx('brine', V3(e.pos.x, 0.45, e.pos.z), 1.6, 0.6); }
    e.rise -= dt; setFrame(m, e.fmap ? 0 : 2, false); m.position.set(e.pos.x, -Math.max(0, e.rise) * (e.fmap ? 0.35 : 1.9), e.pos.z); face();
    if (Math.random() < 0.3) burst(V3(e.pos.x, 0.1, e.pos.z), 0x5080a0, 2, 1.5, 2, 6, 0.5);
    return;
  }
  const me = coverPos();
  const st = e.st;
  let frame = Math.floor(e.anim * (e.type === 'ghoul' ? 9 : 3)) % 2;
  if (E && E.open && e.type === 'ghoul' && !e.knock) { // ghouls pounce: a red ring marks where they'll land
    if (e.state === 'approach') {
      e.leapCD -= dt; const dd = e.pos.distanceTo(me);
      if (e.leapCD <= 0 && dd > 3.5 && dd < 8.5) { e.state = 'crouch'; e.t = 0; e.leapFrom = e.pos.clone(); e.leapTo = V3(player.pos.x, 0, player.pos.z); teleRing(e.leapTo, 1.4, 0.55); }
    }
    if (e.state === 'crouch') { setFrame(m, 5, false); m.position.set(e.pos.x, 0.04, e.pos.z); faceCam(m, e); if (e.t > 0.55) { e.state = 'leap'; e.t = 0; sfx.shriek(); } return; }
    if (e.state === 'leap') {
      const k = Math.min(1, e.t / 0.42);
      e.pos.x = lerp(e.leapFrom.x, e.leapTo.x, k); e.pos.z = lerp(e.leapFrom.z, e.leapTo.z, k); e.jumpY = Math.sin(k * Math.PI) * 1.7;
      if (k >= 1) {
        e.jumpY = 0; e.state = 'approach'; e.leapCD = rand(3, 5); burst(V3(e.pos.x, 0.2, e.pos.z), 0x5a5048, 14, 3, 2, 4, 0.5); sfx.hit();
        const d = Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z);
        if (d < 1.4) {
          if (E.shieldOn) { sfx.block(); bubbleFlash(); G.will = Math.max(0, G.will - 10); e.knock = e.pos.clone().sub(coverPos()).setY(0).normalize().multiplyScalar(5); e.stun = 1.4; e.state = 'stun'; floatText(e.mesh.position.clone().setY(2), 'BLOCKED', 'shield'); }
          else if (E.ifr > 0) floatText(V3(player.pos.x, 2.2, player.pos.z), 'DODGED', 'shield');
          else hurtPlayer(e.st.melee);
        }
      }
      setFrame(m, 6, false); m.position.set(e.pos.x, e.jumpY + 0.04, e.pos.z); faceCam(m, e); return;
    }
  }
  if (e.knock) { const k = e.knock.clone().multiplyScalar(dt * 5); moveCircle(e.pos, k.x, k.z, 0.32, true); e.knock.multiplyScalar(1 - dt * 5); if (e.knock.length() < 0.1) e.knock = null; }
  if (e.type === 'zombie' || e.type === 'drowned' || e.type === 'wraith' || (e.type === 'ghoul' && (e.state === 'approach' || e.state === 'windup' || e.state === 'strike' || e.state === 'stun'))) {
    if (e.state === 'stun') { e.stun -= dt; frame = 4; if (e.stun <= 0) e.state = e.type === 'ghoul' ? 'approach' : 'walk'; }
    else if (e.state === 'walk' || e.state === 'approach') {
      const spot = meleeSpot(e);
      const L = stepToward(e, spot, st.speed * (e.spd || 1), dt);
      if (e.type === 'zombie' && Math.random() < dt * 0.15) sfx.groan();
      if (e.type === 'drowned' && e.pos.distanceTo(me) > 5.5) {
        e.spitCD = (e.spitCD ?? rand(1.5, 3.5)) - dt;
        if (e.spitCD <= 0) { e.spitCD = rand(4, 6.5); e.spitT = 0.45; fireBolt(e, m.position.clone().add(V3(0, 1.5, 0)), { color: 0x40e0c0, speed: 7 }); }
      }
      if (L < 0.5 || e.pos.distanceTo(me) < reachDist() + 0.7) { e.cool -= dt; if (e.cool <= 0) { e.state = 'windup'; e.t = 0; onWindup(e); } frame = 0; }
    } else if (e.state === 'windup') {
      frame = 2; if (Math.floor(e.t * 10) % 2) m.material.color.setRGB(3, 0.6, 0.6);
      if (e.t > st.windup) { e.state = 'strike'; e.t = 0; meleeHit(e); }
    } else if (e.state === 'strike') { frame = 3; if (e.t > 0.35) { e.state = e.type === 'ghoul' ? 'approach' : 'walk'; e.cool = rand(1.2, 2); } }
    if (e.type === 'wraith') { e.pos.y = 0.45 + Math.sin(e.anim * 2) * 0.15; m.material.opacity = e.opacity * (0.75 + Math.sin(e.anim * 5) * 0.1); }
  } else if (e.type === 'ghoul') {
    if (e.state === 'dash') {
      const L = stepToward(e, e.wp, st.speed, dt);
      const prog = 1 - L / Math.max(0.1, e.dashLen);
      e.jumpY = e.dashLen > 5 ? Math.sin(clamp(prog, 0, 1) * Math.PI) * 1.4 : 0;
      frame = e.jumpY > 0.3 ? 6 : Math.floor(e.anim * 10) % 2 ? 0 : 4;
      if (L < 0.3 || e.t > 4) { e.state = 'hide'; e.hideT = rand(0.8, 1.8); e.jumpY = 0; e.t = 0; }
    } else if (e.state === 'hide') {
      frame = 5; e.hideT -= dt;
      if (knows('ghoulguide')) { m.material.depthTest = false; m.renderOrder = 5; m.material.color.setRGB(1.6, 0.8, 2.2); }
      if (e.hideT <= 0) { if (e.pos.distanceTo(me) > 9 && Math.random() < 0.6) pickGhoulWaypoint(e); else e.state = 'approach'; e.t = 0; }
    }
  } else if (e.type === 'vampire') updateVampire(e, dt);
  else if (e.type === 'boss') { updateBoss(e, dt); return; }
  unstick(e, dt);
  if (e.type === 'vampire') frame = e.frame ?? 0;
  if (e.hurtT > 0 && e.type !== 'vampire') frame = 4;
  if (e.spitT > 0) { e.spitT -= dt; frame = 5; }
  if (e.fmap) frame = e.fmap[frame] ?? frame;
  if (e.state !== 'hide' && !m.material.depthTest) { m.material.depthTest = true; m.renderOrder = 0; }
  setFrame(m, frame, false);
  m.position.set(e.pos.x, e.pos.y + e.jumpY + 0.04, e.pos.z);
  faceCam(m, e);
  if (e.type !== 'wraith' && e.type !== 'vampire') m.material.opacity = 1;
  m.visible = e.type === 'vampire' ? m.visible : true;
}
function offScreen(p) {
  camera.updateMatrixWorld();
  const c = p.clone().applyMatrix4(camera.matrixWorldInverse), q = p.clone().project(camera);
  return !(c.z < 0 && Math.abs(q.x) < 0.9 && Math.abs(q.y) < 0.95);
}
function onWindup(e) {
  if (!E) return;
  if (E.open) { teleRing(e.pos, 1.55, e.st.windup + 0.05, e); if (offScreen(e.mesh.position.clone().setY(1.2))) e.t = -0.3; return; }
  if (offScreen(e.mesh.position.clone().setY(1.2))) {
    e.t = -0.4; // a little extra time to turn when the hit comes from off-screen
    if (rk('sense')) { E.slow = Math.max(E.slow, 1.1); sfx.parry(); hint('HUNTER\'S SENSE — turn and face it!', 1.2); }
  }
}
function unstick(e, dt) {
  const moving = e.state === 'walk' || e.state === 'approach' || e.state === 'dash';
  if (!moving || e.type === 'vampire') { e.stuckN = 0; return; }
  e.stuckT = (e.stuckT || 0) + dt;
  if (e.stuckT < 1.2) return;
  e.stuckT = 0;
  const target = e.state === 'dash' && e.wp ? e.wp : meleeSpot(e);
  const moved = e.lastP ? e.pos.distanceTo(e.lastP) : 9; e.lastP = e.pos.clone();
  if (moved < 0.3 && e.pos.distanceTo(target) > 1.0) e.stuckN = (e.stuckN || 0) + 1; else e.stuckN = 0;
  if (e.stuckN < 2) return;
  e.stuckN = 0;
  const d = target.clone().sub(e.pos).setY(0).normalize();
  for (const ang of [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2]) {
    const dir = d.clone().applyAxisAngle(V3(0, 1, 0), ang);
    for (const len of [2.4, 3.6]) {
      const p = e.pos.clone().addScaledVector(dir, len);
      if (!blocked(p.x, p.z, 0.34, true)) { burst(e.pos.clone().setY(1), 0x403050, 8, 2, 2, 2, 0.5); e.pos.x = p.x; e.pos.z = p.z; if (e.state === 'dash') e.state = 'approach'; return; }
    }
  }
}
// If a wave goes quiet (no kills for a while), drag the stragglers back where you can see them.
function pullStragglers(alive) {
  const me = coverPos(), f = fwdOf(), side = V3(-f.z, 0, f.x);
  if (E.open) { // bring them back into the fight around Cole
    let n = 0;
    for (const e of alive) {
      if (e.type === 'boss' || e.type === 'vampire') continue;
      for (let k = 0; k < 16; k++) {
        const a = rand(0, Math.PI * 2), r = rand(8, 11), p = me.clone().add(V3(Math.sin(a) * r, 0, Math.cos(a) * r));
        if (!blocked(p.x, p.z, 0.4, true) && !bulletBlock(V3(me.x, 1.2, me.z), V3(p.x, 1.2, p.z))) { burst(e.mesh.position.clone().setY(1), 0x403050, 10, 2, 2, 2, 0.6); e.pos.x = p.x; e.pos.z = p.z; e.knock = null; e.state = e.type === 'ghoul' ? 'approach' : 'walk'; e.cool = 0.8; n++; break; }
      }
    }
    if (n) { hint('The last of them comes out of hiding…', 2.5); sfx.mist(); }
    return;
  }
  let n = 0;
  for (const e of alive) {
    if (e.type === 'boss') continue;
    if (e.type === 'vampire') {
      const ps = stage().perches; let best = 0, bd = -2;
      ps.forEach((p, i) => { const v = V3(p[0] - me.x, 0, p[2] - me.z).normalize(); const d = v.dot(f); if (d > bd) { bd = d; best = i; } });
      e.perchI = best; e.perch = ps[best]; e.pos.set(...ps[best]); e.state = 'appear'; e.t = 0; e.opacity = 0; n++; continue;
    }
    for (let k = 0; k < 14; k++) {
      const p = me.clone().addScaledVector(f, rand(7, 12)).addScaledVector(side, rand(-3, 3));
      if (!blocked(p.x, p.z, 0.4, true)) {
        burst(e.mesh.position.clone().setY(1), 0x403050, 10, 2, 2, 2, 0.6);
        e.pos.x = p.x; e.pos.z = p.z; e.knock = null; e.wp = null;
        e.state = e.type === 'ghoul' ? 'approach' : 'walk'; e.cool = 0.8; n++; break;
      }
    }
  }
  if (n) { hint('The last of them comes out of hiding…', 2.5); sfx.mist(); }
}
function meleeHit(e) {
  if (E.open) {
    const d = Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z);
    if (d > 2.0) return; // you stepped out of reach
    if (E.ifr > 0 && !E.shieldOn) { floatText(V3(player.pos.x, 2.2, player.pos.z), 'DODGED', 'shield'); return; }
    if (E.shieldOn) bubbleFlash();
  }
  if (E.shieldOn) {
    sfx.block(); shieldFlash(); G.will = Math.max(0, G.will - 10);
    const away = e.pos.clone().sub(coverPos()).setY(0).normalize();
    e.knock = away.multiplyScalar(5); e.stun = 1.2; e.state = 'stun';
    if (rk('thorns')) damageEnemy(e, 'thorns', 0.5, e.mesh.position.clone().setY(1.4));
    if (e.type === 'wraith') damageEnemy(e, 'gale', 0.5, e.mesh.position.clone().setY(1.2));
    floatText(e.mesh.position.clone().setY(2), 'BLOCKED', 'shield');
    return;
  }
  hurtPlayer(e.st.melee);
}
function updateVampire(e, dt) {
  const m = e.mesh;
  e.frame = 0;
  if (e.state === 'appear') { e.opacity = Math.min(1, e.t / 0.5); if (e.t > 0.5) { e.state = 'idle'; e.t = 0; } }
  else if (e.state === 'idle') { e.frame = Math.floor(e.anim * 2) % 2; if (e.t > rand(0.4, 0.9)) { e.state = 'windup'; e.t = 0; if (E && E.open) teleLane(V3(e.pos.x, 0, e.pos.z), V3(player.pos.x, 0, player.pos.z), 0.6, 0.8); } }
  else if (e.state === 'windup') { e.frame = 2; if (e.t > 0.8) { e.state = 'throw'; e.t = 0; fireBolt(e, e.mesh.position.clone().add(V3(0, 1.85, 0))); e.throws++; } }
  else if (e.state === 'throw') { e.frame = 3; if (e.t > 0.35) { e.t = 0; e.state = e.throws >= (2 + (Math.random() * 2 | 0)) ? 'vanish' : 'idle'; } }
  else if (e.state === 'vanish') {
    e.opacity = Math.max(0, 1 - e.t / 0.4);
    if (e.t < dt * 1.5) { sfx.mist(); fx('mist', e.mesh.position.clone().setY(e.pos.y + 1), 1.8, 0.5); burst(e.mesh.position.clone().setY(e.pos.y + 1), 0x502030, 14, 2, 2, -0.5, 0.9); }
    if (e.t > 1.6) {
      const ps = stage().perches; let ni = (e.perchI + 1 + ((Math.random() * (ps.length - 1)) | 0)) % ps.length;
      e.perchI = ni; e.perch = ps[ni]; e.pos.set(e.perch[0], e.perch[1], e.perch[2]); e.state = 'appear'; e.t = 0; e.throws = 0;
    }
  }
  m.material.opacity = e.opacity;
  m.visible = e.opacity > 0.02;
}

// ----- bolts
const boltTex = W.glowTex;
function fireBolt(owner, from, opts = {}) {
  const big = !!opts.lance;
  const s = new THREE.Sprite(glowMat(opts.color || (big ? 0xff1030 : 0xff2a40), 1)); s.scale.setScalar(big ? 2.2 : opts.small ? 0.6 : 0.9);
  s.position.copy(from); scene.add(s);
  const core = new THREE.Sprite(glowMat(0xffd0d8, 1)); core.scale.setScalar(big ? 0.8 : 0.3); s.add(core); core.scale.set(big ? 0.4 : 0.35, big ? 0.4 : 0.35, 1);
  const hit = new THREE.Mesh(new THREE.SphereGeometry(big ? 0.9 : 0.45, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.copy(from); scene.add(hit);
  let target;
  if (E && E.open) { // aimed at Cole; low when he's crouched in cover, so the cover takes it
    target = V3(player.pos.x + rand(-0.2, 0.2), E.inCover ? 0.55 : 1.05, player.pos.z + rand(-0.2, 0.2));
    if (opts.spread) { const d = target.clone().sub(from).setY(0).normalize(); target.add(V3(-d.z, 0, d.x).multiplyScalar(opts.spread * 1.6)); }
  } else {
    target = eyePos().add(V3(rand(-0.25, 0.25), rand(-0.2, 0.1), rand(-0.25, 0.25)));
    if (E && E.ducked) target.y = E.popY;
    if (opts.spread) target.addScaledVector(V3().setFromMatrixColumn(camera.matrixWorld, 0), opts.spread);
  }
  const speed = opts.speed || (big ? 6.5 : 8.5);
  const b = { s, hit, owner, pos: from.clone(), vel: target.clone().sub(from).normalize().multiplyScalar(speed), lance: big, hp: big ? 3 : 1,
    reflected: false, life: 6, dmg: big ? 4 : 1, warned: false };
  hit.userData.bolt = b;
  bolts.push(b); if (!opts.quiet) sfx.bolt();
  return b;
}
function shieldBolt(b) {
  if (G.t - E.shieldT < parryWindow(b.lance, b.owner)) { // parry!
    b.reflected = true; b.vel.multiplyScalar(-2.2); b.s.material.color.setHex(0x60e8ff); E.parries++; burnGain(20);
    sfx.parry(); shieldFlash(true); bubbleFlash(true); fx('shield', b.pos, 1.5, 0.35, true); banner('PARRY!', '', 0.7, 'cyan'); G.will = Math.min(G.maxWill, G.will + 10);
    if (rk('bloodprice')) { G.hearts = Math.min(G.maxHearts, G.hearts + 1); drawHearts(); }
  } else if (rk('mirror') && !b.lance) { sfx.block(); shieldFlash(); bubbleFlash(); G.will = Math.max(0, G.will - 8); b.reflected = true; b.mirror = true; b.vel.multiplyScalar(-1.6); b.s.material.color.setHex(0x90c0ff); }
  else { sfx.block(); shieldFlash(); bubbleFlash(); fx('shield', b.pos, 1.1, 0.3, true); G.will = Math.max(0, G.will - (b.lance ? 30 : 8)); destroyBolt(b, true); }
}
function boltInWorld(p) {
  for (const c of W.colliders) if (!c.off && !c.thin && p.y < (c.h ?? 3) && p.x > c.x0 && p.x < c.x1 && p.z > c.z0 && p.z < c.z1) return true;
  return false;
}
// open fights: bolts fly at Cole, crash into walls and cover, and are caught by the shield bubble; returns how close a hit is (0..1)
function openBolt(b, dt) {
  b.age = (b.age || 0) + dt;
  if (b.pos.y < 0.05 || (b.age > 0.3 && boltInWorld(b.pos))) { burst(b.pos, 0xff6070, 8, 2.5, 1.5, 6, 0.4); if (Math.random() < 0.4) sfx.ricochet(); destroyBolt(b, false); return 0; }
  const pc = V3(player.pos.x, E.inCover ? 0.55 : 1.0, player.pos.z), d = b.pos.distanceTo(pc);
  const rad = E.shieldOn ? 1.3 : 0.6;
  if (d < rad) {
    if (E.shieldOn) shieldBolt(b);
    else if (E.ifr > 0) { if (!b.dodged) { b.dodged = true; floatText(V3(player.pos.x, 2.2, player.pos.z), 'DODGED', 'shield'); } }
    else { hurtPlayer(b.dmg); destroyBolt(b, true); }
    return 0;
  }
  const closing = b.vel.dot(pc.clone().sub(b.pos).normalize());
  if (closing <= 0) return 0;
  const tti = d / b.vel.length(); return tti < 0.9 ? 1 - tti / 0.9 : 0;
}
function destroyBolt(b, pop) {
  if (b.lance && pop && b.hp > 1) { b.hp--; burst(b.pos, 0xff4060, 8, 3, 1, 0, 0.4); return; }
  if (pop) burst(b.pos, 0xff6070, 12, 3, 1, 2, 0.4);
  scene.remove(b.s); scene.remove(b.hit); const i = bolts.indexOf(b); if (i >= 0) bolts.splice(i, 1);
}
function updateBolts(dt) {
  let danger = 0;
  for (const b of bolts.slice()) {
    b.life -= dt; b.pos.addScaledVector(b.vel, dt); b.s.position.copy(b.pos); b.hit.position.copy(b.pos);
    b.s.material.rotation += dt * 6;
    if (Math.random() < 0.5) burst(b.pos, b.reflected ? 0x80f0ff : 0xff3050, 1, 0.3, 0.2, 0, 0.3);
    if (b.life <= 0) { destroyBolt(b, false); continue; }
    if (b.reflected) {
      const o = b.owner;
      const op = o.mesh.position.clone().setY(o.pos.y + (o.type === 'boss' ? 2 : 1.2));
      b.vel.copy(op.clone().sub(b.pos).normalize().multiplyScalar(b.vel.length()));
      if (b.pos.distanceTo(op) < 0.9 || o.dead) {
        if (!o.dead) { damageEnemy(o, b.lance ? 'lance' : b.mirror ? 'mirror' : 'reflect', 0.5, op); if (!b.mirror) addScore(300, op, 'PARRY'); }
        destroyBolt(b, true);
      }
      continue;
    }
    if (!E || G.mode !== 'encounter') continue;
    if (E.open) { danger = Math.max(danger, openBolt(b, dt)); continue; }
    const eye = camera.position, to = eye.clone().sub(b.pos);
    const tti = to.length() / b.vel.length();
    if (tti < 0.9) danger = Math.max(danger, 1 - tti / 0.9);
    // resolve when it reaches the player's plane
    if (to.dot(b.vel) <= 0 || to.length() < 0.6) {
      const lateral = to.length();
      if (lateral > 1.6) { continue; } // flew past (player shifted)
      if (E.shieldOn) shieldBolt(b);
      else if (E.ducked && !b.lance) {
        burst(b.pos, 0xff6070, 10, 3, 2, 6, 0.5); sfx.ricochet(); destroyBolt(b, false);
      } else { hurtPlayer(b.dmg); destroyBolt(b, true); }
    }
  }
  $('danger').style.opacity = danger * 0.9;
}

// ----- drops (shoot to collect)
function spawnDrop(p) {
  const s = new THREE.Sprite(glowMat(0xff5070, 1)); s.scale.setScalar(0.9); s.position.copy(p); scene.add(s);
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.6, 6, 4), new THREE.MeshBasicMaterial({ visible: false })); hit.position.copy(p); scene.add(hit);
  const d = { s, hit, pos: p.clone(), life: 7 }; hit.userData.drop = d; drops.push(d);
  floatText(p.clone().setY(p.y + 0.6), E && E.open ? 'GRAB THE HEART' : 'SHOOT THE HEART', 'heal');
}
function collectDrop(d) {
  G.hearts = Math.min(G.maxHearts, G.hearts + (knows('ledger') ? 4 : 2)); drawHearts(); sfx.pickup();
  burst(d.pos, 0xff5070, 20, 3, 2); floatText(d.pos, knows('ledger') ? '+2♥' : '+1♥', 'heal'); removeDrop(d);
}
function removeDrop(d) { scene.remove(d.s); scene.remove(d.hit); drops.splice(drops.indexOf(d), 1); }
function updateDrops(dt) {
  for (const d of drops.slice()) { d.life -= dt; d.pos.y += Math.sin(G.t * 3) * dt * 0.3; d.s.position.copy(d.pos); d.hit.position.copy(d.pos); d.s.material.opacity = d.life < 2 ? (Math.floor(G.t * 8) % 2 ? 1 : 0.3) : 1; if (d.life <= 0) removeDrop(d); }
}

// ----- anchors
function hitAnchor(a, dmg, p) {
  if (a.warded) return;
  a.hp -= dmg; a.mesh.material.color.setScalar(4); setTimeout(() => a.mesh.material.color.setScalar(1), 90);
  burst(p, 0xff2040, 14, 4, 2); sfx.hit(); E && E.combo++;
  $('bossName').textContent = 'BLOOD ANCHOR'; $('bossFace').classList.remove('on'); $('bossBar').classList.add('show'); $('bossFill').style.width = (a.hp / a.maxHp * 100) + '%';
  if (a.hp <= 0) {
    a.dead = true; sfx.anchor(); addScore(1000, a.pos.clone().setY(3), 'ANCHOR'); G.kills.anchor = (G.kills.anchor || 0) + 1; gainXp(RPG.XP_FOR.anchor);
    burst(a.pos.clone().setY(2), 0xff2040, 60, 8, 5, 5, 1.2); burst(a.pos.clone().setY(2), 0xffffff, 20, 5, 4, 3, 0.8);
    fxLight.position.copy(a.pos).setY(3); fxLight.color.setHex(0xff2040); fxLight.intensity = 160; setTimeout(() => fxLight.color.setHex(0xff7a30), 600);
    a.mesh.scale.set(1, 0.3, 1); a.mesh.position.y = 0.5; a.glow.visible = false;
    $('bossBar').classList.remove('show');
    for (const e of enemies) if (!e.dead) killEnemy(e, false);
    setTimeout(() => endEncounter(true), 1400);
  }
}

// ----- boss: Mother Sanguine
const BOSSES = {
  sanguine: { name: 'MOTHER SANGUINE', sub: 'Matriarch of the Vesper Court', rage: ['SHE IS FURIOUS', 'Parry the CRIMSON LANCE'], lance: 'CRIMSON LANCE', hp: 70, kit: 'boss',
    pts: [[-14, -62], [14, -62], [-12, -44], [12, -44]], summon1: ['zombie', 'zombie'], summon2: ['wraith', 'ghoul', 'ghoul'] },
  count: { name: 'COUNT VESPER', sub: 'Envoy of the Vesper Court', rage: ['THE COUNT UNMASKS', 'Parry the NIGHT SPEAR'], lance: 'NIGHT SPEAR', hp: 95, kit: 'count', bats: true,
    pts: [[-10, -198], [10, -198], [-9, -186], [9, -186]], summon1: ['drowned', 'drowned'], summon2: ['drowned', 'ghoul', 'wraith'] },
};
function spawnBoss() {
  const cfg = BOSSES[E.def.bossKey || 'sanguine'];
  const e = spawnEnemy('boss', 0, 0, { kit: KIT[cfg.kit], hp: cfg.hp });
  e.cfg = cfg; if (cfg.kit === 'count') { G.seen.count = true; if (!loaded.count) e.tint.setRGB(0.85, 0.72, 1.15); else e.tint.setRGB(1.35, 1.3, 1.45); }
  const ps = stage().perches; e.perchI = 0; e.perch = ps[0]; e.pos.set(...ps[0]);
  e.state = 'appear'; e.opacity = 0; e.t = 0; e.phase = 1; e.pattern = 0;
  E.boss = e;
  $('bossName').textContent = cfg.name; $('bossFace').src = `assets/portraits/${cfg.kit === 'count' ? 'count' : 'sanguine'}.png`; $('bossFace').classList.add('on'); $('bossBar').classList.add('show'); updateBossBar(e);
  banner(cfg.name, cfg.sub, 2.5, 'red');
}
function updateBossBar(e) { $('bossFill').style.width = Math.max(0, e.hp / e.maxHp * 100) + '%'; }
function updateBoss(e, dt) {
  const m = e.mesh; let frame = Math.floor(e.anim * 2) % 2;
  const cfg = e.cfg || BOSSES.sanguine;
  if (e.phase === 1 && e.hp < e.maxHp * 0.5) { e.phase = 2; banner(cfg.rage[0], cfg.rage[1], 2.2, 'red'); }
  if ((E.open || E.fp) && !E.finale && e.hp < e.maxHp * FINALE_AT) { startFinale(e); return; }
  if ((E.open || E.fp) && e.t < dt * 1.5) { // a lane on the ground warns of what's coming
    if (e.state === 'volley') teleLane(V3(e.pos.x, 0, e.pos.z), V3(player.pos.x, 0, player.pos.z), cfg.bats ? 3.2 : 1.0, 0.9);
    if (e.state === 'lance') teleLane(V3(e.pos.x, 0, e.pos.z), V3(player.pos.x, 0, player.pos.z), 1.6, 1.7, 0xff0030);
    if (e.state === 'summon') for (const pt of cfg.pts) teleRing(V3(pt[0], 0, pt[1]), 1.2, 1.2, null, 0xa040ff);
  }
  const alive = enemies.filter(x => !x.dead && x !== e).length;
  switch (e.state) {
    case 'appear': e.opacity = Math.min(1, e.t / 0.6); if (e.t > 0.7) { e.state = 'choose'; e.t = 0; } break;
    case 'choose': {
      e.fired = false;
      const r = Math.random();
      if (alive < 2 && r < 0.3) e.state = 'summon';
      else if (e.phase === 2 && r < 0.6) e.state = 'lance';
      else e.state = 'volley';
      e.t = 0; e.shots = 0; break;
    }
    case 'volley': frame = 2;
      if (cfg.bats) { // a fan of bats
        if (e.t > 0.9 && !e.fired) {
          e.fired = true; frame = 3; sfx.shriek(); fx('bats', m.position.clone().add(V3(0, 2.6, 0.3)), 2.4, 0.6);
          const n = e.phase === 2 ? 7 : 5, sp = knows('invitation') ? 6.5 : 9.5;
          for (let i = 0; i < n; i++) fireBolt(e, m.position.clone().add(V3(0, 2.4, 0)), { color: 0xa050ff, small: true, quiet: i > 0, speed: sp, spread: (i - (n - 1) / 2) * 0.55 });
        }
        if (e.t > 2.2) { e.fired = false; e.state = Math.random() < 0.6 ? 'vanish' : 'choose'; e.t = 0; }
        break;
      }
      if (e.t > 0.9 + e.shots * 0.28 && e.shots < (e.phase === 2 ? 5 : 3)) { frame = 3; fireBolt(e, m.position.clone().add(V3(rand(-0.6, 0.6), 2.6, 0))); e.shots++; }
      if (e.t > 2.4) { e.state = Math.random() < 0.6 ? 'vanish' : 'choose'; e.t = 0; } break;
    case 'summon': frame = 2;
      if (e.t > 1.2 && !e.summoned) {
        e.summoned = true; sfx.ambush();
        const list = e.phase === 2 ? cfg.summon2 : cfg.summon1;
        list.forEach((t) => { const p = cfg.pts[(Math.random() * cfg.pts.length) | 0]; spawnEnemy(t, p[0] + rand(-1, 1), p[1] + rand(-1, 1)); });
      }
      if (e.t > 2) { e.summoned = false; e.state = 'vanish'; e.t = 0; } break;
    case 'lance': frame = 3;
      if (e.t < 1.7) { if (Math.random() < 0.6) burst(m.position.clone().add(V3(1.9, 1.9, 0.2)), 0xff2040, 2, 1, 0.5, -1, 0.5); if (e.t < dt * 1.5) hint(cfg.lance + ' — raise SHIELD as it hits to PARRY', 2); }
      else if (!e.fired) { e.fired = true; fireBolt(e, m.position.clone().add(V3(0, 2.2, 0.3)), { lance: true }); }
      if (e.t > 2.6) { e.fired = false; e.state = 'vanish'; e.t = 0; } break;
    case 'stagger': frame = 4; e.stagger -= dt; if (e.stagger <= 0) { e.state = 'vanish'; e.t = 0; } break;
    case 'vanish':
      e.opacity = Math.max(0, 1 - e.t / 0.5);
      if (e.t < dt * 1.5) { sfx.mist(); fx('mist', m.position.clone().setY(e.pos.y + 1.5), 3, 0.6); burst(m.position.clone().setY(e.pos.y + 1.5), 0x601020, 30, 3, 2, -0.5, 1); }
      if (e.t > 1.2) {
        const ps = stage().perches; let ni; do { ni = (Math.random() * ps.length) | 0; } while (ni === e.perchI);
        e.perchI = ni; e.perch = ps[ni]; e.pos.set(...ps[ni]); e.state = 'appear'; e.t = 0;
      }
      break;
  }
  setFrame(m, frame, false);
  m.material.opacity = e.opacity; m.visible = e.opacity > 0.02;
  m.position.set(e.pos.x, e.pos.y + Math.sin(e.anim * 2) * 0.12 + 0.04, e.pos.z);
  m.rotation.set(0, Math.atan2(camera.position.x - e.pos.x, camera.position.z - e.pos.z), 0);
}
function bossDeath(e) {
  $('bossBar').classList.remove('show');
  for (const x of enemies) if (!x.dead && x !== e) killEnemy(x, false);
  for (let i = 0; i < 6; i++) setTimeout(() => { burst(e.mesh.position.clone().add(V3(rand(-1, 1), rand(1, 3), 0)), 0xff2040, 40, 6, 4, 3, 1.4); sfx.boom(); }, i * 220);
  setTimeout(() => endEncounter(true), 2200);
}

// ----- player damage
function hurtPlayer(n) {
  if (G.mode !== 'encounter') return;
  if (E.open) { if (E.ifr > 0) return; E.ifr = 0.7; if (COLE6) { player.pose = 22; player.poseT = 0.3; } }
  G.hearts -= n; E.taken += n; E.combo = 0; drawHearts(); sfx.hurt();
  hud.dmg.classList.remove('hit'); void hud.dmg.offsetWidth; hud.dmg.classList.add('hit');
  E.shake = 0.4;
  if (G.hearts <= 0) { G.hearts = 0; drawHearts(); playerDown(); }
}
function shieldFlash(parry) {
  hud.shield.classList.remove('flash', 'parry'); void hud.shield.offsetWidth; hud.shield.classList.add(parry ? 'parry' : 'flash');
}
function playerDown() {
  G.mode = 'dead'; music(false); hideThreats();
  $('deadScreen').classList.add('show');
}
function retryEncounter() {
  $('deadScreen').classList.remove('show');
  clearCombat();
  G.hearts = G.maxHearts; G.will = G.maxWill; drawHearts();
  const k = E.key; resetAnchor(k);
  if (E.startPos) player.pos.copy(E.startPos);
  const p = V3(), q = new THREE.Quaternion(); exploreCamTarget(p, q); camera.position.copy(p); camera.quaternion.copy(q);
  E = null; startEncounter(k);
}
tapBtn($('btnRetry'), retryEncounter);
function resetAnchor(k) {
  const a = ANCHORS[ENC[k].anchor]; if (!a) return;
  a.hp = a.maxHp; a.warded = true; a.dead = false; a.bubble.visible = true; a.glow.visible = true; a.mesh.scale.set(1, 1, 1); a.mesh.position.y = 1.7;
}
function clearCombat() {
  for (const e of enemies.slice()) removeEnemy(e);
  for (const b of bolts.slice()) destroyBolt(b, false);
  for (const d of drops.slice()) removeDrop(d);
  for (const f of fireballs) scene.remove(f.s); fireballs.length = 0;
  $('bossBar').classList.remove('show'); $('danger').style.opacity = 0;
  hideThreats(); aims.clear(); document.body.classList.remove('slowmo');
  clearTeles(); for (const t of tracers.slice()) { scene.remove(t.l); } tracers.length = 0;
  shieldBubble.visible = false; coverMark.visible = false; document.body.classList.remove('open', 'fp', 'nearcover', 'burning');
  resetBarrels(); if (E) { E.fp = null; E.burnT = 0; }
  if (E && E.zoneHidden) { const z = E.zoneHidden; z.sig.visible = z.pillar.visible = true; if (z.pillar.userData.wisp) z.pillar.userData.wisp.visible = true; E.zoneHidden = null; }
}

// ================================================================ COVER SNAP (third person -> first person)
// Run into a crate, car or dumpster (or tap TAKE COVER beside one) and Cole snaps to it: the camera drops into the
// first-person rail view over that cover (pop up, duck, reload, parry). Tap MOVE (or push WASD) to leave and the
// camera lifts back to the street view.
function coverBoxNear(p, reach = 0.8) {
  let best = null, bd = reach;
  for (const c of W.colliders) {
    if (c.off || c.thin || !c.cover) continue; const h = c.h ?? 3; if (h < 0.9 || h > 2.4) continue;
    const nx = clamp(p.x, c.x0, c.x1), nz = clamp(p.z, c.z0, c.z1), d = Math.hypot(p.x - nx, p.z - nz);
    if (d < bd) { bd = d; best = { c, nx, nz, d }; }
  }
  return best;
}
function enterCover(hit) {
  if (!E || !E.open || E.coverCD > 0 || G.mode !== 'encounter') return;
  const f = V3(hit.nx - player.pos.x, 0, hit.nz - player.pos.z);
  if (f.lengthSq() < 1e-4) f.set(Math.sin(player.heading), 0, Math.cos(player.heading));
  f.normalize();
  // snap to the face: square up to the box side you're touching
  if (Math.abs(f.x) > Math.abs(f.z)) f.set(Math.sign(f.x), 0, 0); else f.set(0, 0, Math.sign(f.z));
  const px = hit.nx - f.x * 1.15, pz = hit.nz - f.z * 1.15;
  const cvr = { p: [f.x ? px : player.pos.x, f.z ? pz : player.pos.z], l: [0, 0] };
  cvr.l = [cvr.p[0] + f.x * 20, cvr.p[1] + f.z * 20];
  E.fp = { cvr, f, col: hit.c }; E.os.covers = [cvr]; E.coverI = 0;
  E.open = false; E.inCover = false; E.dodge = null; E.shift = null; E.yaw = 0; E.pitch = 0; E.eye = E.popY;
  player.pos.set(cvr.p[0], 0, cvr.p[1]); player.vel.set(0, 0, 0); player.mesh.visible = false;
  shieldBubble.visible = false; coverMark.visible = false;
  stick.id = null; stick.x = stick.y = 0; $('stick').style.display = 'none';
  for (const e of enemies) if (e.type === 'ghoul' && (e.state === 'crouch' || e.state === 'leap')) { e.state = 'approach'; e.jumpY = 0; }
  document.body.classList.remove('open', 'nearcover'); document.body.classList.add('fp'); setFov(true);
  sfx.step(); G.mode = 'transition';
  const p = V3(), q = new THREE.Quaternion(); coverPose(cvr, E.popY, p, q);
  animateCam(p, q, 0.42, () => { if (E) { G.mode = 'encounter'; updateCoverButtons(); if (!E.fpTipped) { E.fpTipped = true; hint('In cover: hold COVER to duck and reload, drag to look, tap MOVE to get back on your feet.', 4); } } });
}
function leaveCover() {
  if (!E || !E.fp || G.mode !== 'encounter') return;
  const f = E.fp.f; E.fp = null; E.open = true; E.ducked = false; E.coverCD = 0.7; E.coverT = 0;
  camYaw = Math.atan2(-f.x, -f.z); while (camYaw - camYawS > Math.PI) camYaw -= Math.PI * 2; while (camYaw - camYawS < -Math.PI) camYaw += Math.PI * 2;
  camYawS = camYaw; player.heading = Math.atan2(f.x, f.z);
  player.mesh.visible = true; pushOut(player.pos, 0.35);
  document.body.classList.remove('fp'); document.body.classList.add('open'); setFov('open');
  ctl.cover = false; $('btnCover').classList.remove('down'); sfx.step();
}
tapBtn($('btnMove'), () => leaveCover());
// the COVER button doubles as TAKE COVER in the street
$('btnCover').addEventListener('pointerdown', () => { if (E && E.open && G.mode === 'encounter') { const h = coverBoxNear(player.pos, 1.1); if (h) enterCover(h); } });

// ================================================================ BURN OUT (overdrive)
// Hits, kills and parries fill the BURN OUT meter. When it's full, tap it: for a few seconds every bullet is a fire
// round, the gun never needs reloading and the city's lamps flare. Named for the game.
const BURN_MAX = 100, BURN_TIME = 7;
function burnGain(n) { if (!E || E.burnT > 0) return; E.burn = Math.min(BURN_MAX, (E.burn || 0) + n); drawBurn(); }
function drawBurn() {
  const b = $('btnOver'); if (!b) return;
  const k = E ? (E.burnT > 0 ? E.burnT / BURN_TIME : (E.burn || 0) / BURN_MAX) : 0;
  b.style.setProperty('--k', (k * 360).toFixed(0) + 'deg');
  b.classList.toggle('ready', !!E && !(E.burnT > 0) && (E.burn || 0) >= BURN_MAX);
  b.classList.toggle('live', !!E && E.burnT > 0);
}
function startBurnOut() {
  if (!E || G.mode !== 'encounter' || E.burnT > 0 || (E.burn || 0) < BURN_MAX) return;
  E.burn = 0; E.burnT = BURN_TIME; E.ammo = maxAmmo(); E.reloadT = 0; drawAmmo();
  sfx.flare(); sfx.boom(); banner('BURN OUT', 'Fire rounds · no reloads', 1.4, 'gold');
  document.body.classList.add('burning'); drawBurn();
  for (const e of enemies) if (!e.dead && e.type !== 'boss' && e.pos.distanceTo(coverPos()) < 5) { e.knock = e.pos.clone().sub(coverPos()).setY(0).normalize().multiplyScalar(4); e.stun = 0.8; e.state = 'stun'; }
}
function updateBurnOut(dt) {
  if (!(E.burnT > 0)) return;
  E.burnT -= dt; G.will = Math.min(G.maxWill, G.will + dt * 12);
  if (E.ammo < maxAmmo()) { E.ammo = maxAmmo(); drawAmmo(); }
  if (E.burnT <= 0) { E.burnT = 0; document.body.classList.remove('burning'); }
  drawBurn();
}
tapBtn($('btnOver'), () => startBurnOut());

// ================================================================ EXPLOSIVE BARRELS
// Shoot an oil barrel and it goes up: everything nearby burns, Cole included if he's standing next to it.
function blowBarrel(rec) {
  if (!rec.alive) return;
  rec.alive = false; rec.mesh.visible = false; rec.col.off = true;
  if (rec.fire) rec.fire.visible = false;
  const p = rec.pos.clone().setY(0.8); explode(p);
  fx('fire', p.clone().setY(1.6), 4.4, 0.7, true);
  const d = Math.hypot(player.pos.x - p.x, player.pos.z - p.z);
  if (E && (E.open || E.fp) && d < 2.4 && !E.shieldOn) hurtPlayer(1);
  burnGain(6);
}
function resetBarrels() { for (const r of W.barrels || []) { r.alive = true; r.mesh.visible = true; r.col.off = false; if (r.fire) r.fire.visible = true; } }

// ================================================================ OPEN COMBAT
// Fights happen where you stand: you keep moving Cole in the street, tap enemies to shoot, swipe to dodge,
// hug cover to duck ground fire, and raise the shield bubble to block and parry. The first-person rail fights
// stay as set pieces (the two bosses for now), and the ring menu can switch every fight back to rail style.
// Rail set pieces: the bosses start as open arena fights, then pin Cole behind cover for a first-person final stand.
const RAIL_SET = new Set([]);
const FINALE_AT = 0.4; // boss health fraction where the final stand begins
let fightStyle = (() => { try { return localStorage.getItem('burnt-out.fightStyle') || 'open'; } catch (e) { return 'open'; } })();
function setFightStyle(s) { fightStyle = s; try { localStorage.setItem('burnt-out.fightStyle', s); } catch (e) { } }
function isOpenFight(key) { return fightStyle === 'open' && !RAIL_SET.has(key); }
const OPEN_OFF = { y: 10.6, d: 11.6, ahead: 5.5 };
const OPEN_SPEED = 4.4, DODGE_DIST = 4.2, DODGE_TIME = 0.26;

function openArena(def) {
  const pts = [[player.pos.x, player.pos.z]];
  for (const st of def.stages) {
    for (const c of st.covers) pts.push([c.p[0], c.p[1]]);
    for (const w of st.waves) if (Array.isArray(w)) for (const s of w) if (Array.isArray(s) && s[0] !== 'vampire') pts.push([s[1], s[2]]);
    if (def.boss) for (const pp of st.perches) pts.push([pp[0], pp[2]]);
  }
  if (def.anchor) { const a = ANCHORS[def.anchor]; pts.push([a.pos.x, a.pos.z]); }
  const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
  return { x0: Math.min(...xs) - 4, x1: Math.max(...xs) + 4, z0: Math.min(...zs) - 4, z1: Math.max(...zs) + 4 };
}
// the boss pins Cole down: switch to the first-person rail fight for the last stretch
function startFinale(boss) {
  E.finale = true; clearTeles(); E.fp = null; E.os = null; document.body.classList.remove('fp', 'nearcover');
  for (const t of tracers) scene.remove(t.l); tracers.length = 0;
  for (const b of bolts.slice()) destroyBolt(b, true);
  for (const x of enemies) if (!x.dead && x !== boss) killEnemy(x, false);
  E.open = false; E.stageI = 0; E.waveI = 0; E.pending = []; E.inCover = false; E.ducked = false; E.dodge = null; E.ifr = 0;
  const st = E.def.stages[0], cvr = st.covers.find(c => c.start) || st.covers[0];
  E.coverI = st.covers.indexOf(cvr); E.eye = E.popY; E.yaw = 0; E.pitch = 0; E.ammo = maxAmmo(); drawAmmo();
  shieldBubble.visible = false; coverMark.visible = false; player.mesh.visible = false;
  stick.id = null; stick.x = stick.y = 0; $('stick').style.display = 'none';
  document.body.classList.remove('open'); setFov(true);
  boss.state = 'vanish'; boss.t = 0; boss.phase = 2;
  sfx.ambush(); banner('FINAL STAND', 'Pinned down — hold your cover', 2.2, 'red');
  G.mode = 'transition';
  const p = V3(), q = new THREE.Quaternion(); coverPose(cvr, E.popY, p, q);
  animateCam(p, q, 1.3, () => { G.mode = 'encounter'; updateCoverButtons(); hint('Hold COVER to duck and reload. Drag to look. Parry the lance with SHIELD.', 4); });
}
function startOpenEncounter(key) {
  const def = ENC[key], waves = [], perches = [];
  for (const st of def.stages) { for (const w of st.waves) if (w !== 'anchor') waves.push(w); perches.push(...st.perches); }
  if (def.anchor) waves.push('anchor');
  E = newEncounterState(key, def);
  Object.assign(E, { open: true, os: { covers: [], perches, waves }, arena: openArena(def), startPos: player.pos.clone(), sealed: !!SEALS[key] || !!def.boss,
    dodge: null, dodgeCD: 0, inCover: false, coverT: 0, ifr: 0, aimT: 0, leaveT: 0, coverTipped: false, coverCD: 0.4, burn: 0, burnT: 0, fp: null });
  drawBurn();
  $('stick').style.display = 'none'; stick.id = null; stick.x = stick.y = 0;
  $('area').classList.remove('show'); $('btnAct').style.display = 'none'; $('btnBurn').style.display = 'none';
  sfx.ambush(); music(true);
  banner('AMBUSH!', def.name, 2.0, 'red');
  document.body.classList.add('enc', 'open'); document.body.classList.remove('exp');
  setFov('open');
  // swing the camera to look down the fight (where the rail version would have pointed you)
  const c0 = def.stages[0].covers.find(c => c.start) || def.stages[0].covers[0];
  if (def.boss) { player.pos.set(c0.p[0], 0, c0.p[1] - (c0.l[1] < c0.p[1] ? 3 : -3)); E.startPos = player.pos.clone(); E.arena = openArena(def); } // step out into the arena
  const dx = c0.l[0] - player.pos.x, dz = c0.l[1] - player.pos.z;
  if (dx * dx + dz * dz > 4) { camYaw = Math.atan2(-dx, -dz); while (camYaw - camYawS > Math.PI) camYaw -= Math.PI * 2; while (camYaw - camYawS < -Math.PI) camYaw += Math.PI * 2; }
  // the zone sigil would read like an attack marker under your feet
  if (ZONES[key]) { E.zoneHidden = ZONES[key]; ZONES[key].sig.visible = ZONES[key].pillar.visible = false; }
  { const h = HAUNTS.find(x => x.key === key); if (h) { E.zoneHidden = h; h.sig.visible = h.pillar.visible = h.pillar.userData.wisp.visible = false; } }
  G.mode = 'encounter'; startWave(0); updateCoverButtons(); drawAmmo();
}

// ----- ground telegraphs: red rings and lanes under attacks that are about to land
const teles = [];
function teleMat(c) { return new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); }
function teleRing(pos, r, dur, follow = null, color = 0xff2040) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.78, r, 32), teleMat(color)); m.rotation.x = -Math.PI / 2; m.position.set(pos.x, 0.09, pos.z);
  const fill = new THREE.Mesh(new THREE.CircleGeometry(r * 0.78, 32), teleMat(color)); fill.material.opacity = 0.12; m.add(fill); fill.position.z = -0.001;
  scene.add(m); teles.push({ m, life: dur, dur, follow, fill }); return m;
}
function teleLane(a, b, w, dur, color = 0xff2040) {
  const d = V3(b.x - a.x, 0, b.z - a.z), L = Math.max(0.5, d.length());
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, L), teleMat(color)); m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, Math.atan2(d.x, d.z), 0);
  m.position.set((a.x + b.x) / 2, 0.09, (a.z + b.z) / 2); scene.add(m); teles.push({ m, life: dur, dur }); return m;
}
function updateTeles(dt) {
  for (const t of teles.slice()) {
    t.life -= dt; const k = 1 - Math.max(0, t.life) / t.dur;
    t.m.material.opacity = 0.25 + 0.5 * k + Math.sin(G.t * 30) * 0.08 * k; if (t.fill) { t.fill.scale.setScalar(k); t.fill.material.opacity = 0.1 + 0.2 * k; }
    if (t.follow && !t.follow.dead) t.m.position.set(t.follow.pos.x, 0.09, t.follow.pos.z);
    if (t.life <= 0 || (t.follow && t.follow.dead)) removeTele(t);
  }
}
function removeTele(t) { scene.remove(t.m); t.m.geometry.dispose(); t.m.material.dispose(); if (t.fill) { t.fill.geometry.dispose(); t.fill.material.dispose(); } const i = teles.indexOf(t); if (i >= 0) teles.splice(i, 1); }
function clearTeles() { for (const t of teles.slice()) removeTele(t); }

// ----- shield bubble and bullet tracers
const shieldBubble = new THREE.Group();
{
  const inner = new THREE.Mesh(new THREE.SphereGeometry(1.15, 18, 12), new THREE.MeshBasicMaterial({ color: 0x3fd8ff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }));
  const hex = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2, 1), new THREE.MeshBasicMaterial({ color: 0x9ffcff, wireframe: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  shieldBubble.add(inner, hex); shieldBubble.userData = { inner, hex, pulse: 0 }; shieldBubble.visible = false; scene.add(shieldBubble);
}
function bubbleFlash(parry) { shieldBubble.userData.pulse = parry ? 1 : 0.6; shieldBubble.userData.parry = !!parry; }
const COVER_TEX = iconTex('cover');
const coverMark = new THREE.Sprite(new THREE.SpriteMaterial({ map: COVER_TEX, transparent: true, alphaTest: 0.2, depthTest: false })); coverMark.scale.set(0.5, 0.5, 1); coverMark.renderOrder = 6; coverMark.visible = false; scene.add(coverMark);
const tracers = [];
function tracer(a, b) {
  const g = new THREE.BufferGeometry().setFromPoints([a, b]);
  const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(l); tracers.push({ l, life: 0.09 });
}
function updateTracers(dt) { for (const t of tracers.slice()) { t.life -= dt; t.l.material.opacity = Math.max(0, t.life / 0.09); if (t.life <= 0) { scene.remove(t.l); t.l.geometry.dispose(); t.l.material.dispose(); tracers.splice(tracers.indexOf(t), 1); } } }

// ----- targeting: a tap on an enemy hits it; a tap near one locks on; a tap on empty ground fires that way
function groundAt(x, y, h = 1.0) {
  const r = cv.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const o = raycaster.ray.origin, d = raycaster.ray.direction;
  if (Math.abs(d.y) < 1e-4) return null;
  const t = (h - o.y) / d.y; return t > 0 ? o.clone().addScaledVector(d, t) : null;
}
function screenOf(p) { const r = cv.getBoundingClientRect(), q = p.clone().project(camera); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height, q.z]; }
function openTarget(x, y, enemiesOnly = false) {
  const h = pickAt(x, y);
  if (h && (enemiesOnly ? h.object.userData.enemy : isTarget(h))) return { h, point: h.point.clone(), fy: h.fy ?? 0.5 };
  let best = null, bd = 84;
  const consider = (p, h2) => { const [sx, sy, sz] = screenOf(p); if (sz > 1) return; const d = Math.hypot(sx - x, sy - y); if (d < bd) { bd = d; best = { h: h2, point: p.clone(), fy: 0.5 }; } };
  for (const e of enemies) if (!e.dead && e.mesh.visible && (e.opacity ?? 1) > 0.4) consider(e.mesh.position.clone().setY(e.pos.y + e.jumpY + 1.0), { object: e.mesh, point: null });
  if (!enemiesOnly) {
    for (const k in ANCHORS) { const a = ANCHORS[k]; if (!a.dead) consider(a.pos.clone().setY(1.7), { object: a.warded ? a.bubble : a.mesh, point: null }); }
    for (const d of drops) consider(d.pos, { object: d.hit, point: null });
  }
  if (best) { best.h.point = best.point; return best; }
  return null;
}
function muzzle(dir) { return V3(player.pos.x + dir.x * 0.45, 1.25, player.pos.z + dir.z * 0.45); }
function faceToward(p, t = 0.45) { player.aimHeading = Math.atan2(p.x - player.pos.x, p.z - player.pos.z); player.aimT = t; }
// tall things (walls, buildings) stop bullets; low cover doesn't, so you can shoot over a crate you're hiding behind
function bulletBlock(a, b0) {
  // stop short of the target itself, so a thing that is also a collider (an anchor) doesn't block its own hit
  const L0 = a.distanceTo(b0), b = L0 > 1.2 ? a.clone().lerp(b0, (L0 - 0.9) / L0) : b0.clone();
  let best = null;
  for (const c of W.colliders) {
    if (c.off || (c.h ?? 3) < 2.2 || c.thin) continue;
    const bx = { box: [c.x0, c.x1, c.z0, c.z1], h: c.h ?? 3 };
    if (!segHitsBox(a, b, bx, 0)) continue;
    // find roughly where: march along the segment
    for (let i = 1; i <= 24; i++) { const p = a.clone().lerp(b, i / 24); if (p.x > c.x0 && p.x < c.x1 && p.z > c.z0 && p.z < c.z1 && p.y < (c.h ?? 3)) { if (!best || p.distanceTo(a) < best.distanceTo(a)) best = p; break; } }
  }
  return best;
}
function shootOpen(x, y) {
  if (E.reloadT > 0) return;
  if (E.ammo <= 0) { sfx.empty(); manualReload(); return; }
  { const hb = pickAt(x, y); const br = hb && hb.object.userData.barrel; // tapped an oil barrel
    if (br && br.alive && !openTarget(x, y, true)) { E.ammo--; drawAmmo(); sfx.shot(); faceToward(br.pos); const d = V3(br.pos.x - player.pos.x, 0, br.pos.z - player.pos.z).normalize(); tracer(muzzle(d), br.pos.clone().setY(0.7)); blowBarrel(br); return; } }
  const tg = openTarget(x, y);
  let aim = tg ? tg.point : groundAt(x, y, 1.1);
  if (!aim) return;
  const dir = V3(aim.x - player.pos.x, 0, aim.z - player.pos.z); if (dir.lengthSq() < 0.01) return; dir.normalize();
  if (!tg) { // empty ground: lock on to the enemy closest to that direction, if one is roughly there
    let best = null, ba = 0.42;
    for (const e of enemies) {
      if (e.dead || !e.mesh.visible || (e.opacity ?? 1) < 0.4) continue;
      const v = V3(e.pos.x - player.pos.x, 0, e.pos.z - player.pos.z), L = v.length(); if (L > 26 || L < 0.3) continue;
      const ang = Math.acos(clamp(v.dot(dir) / L, -1, 1)); if (ang < ba) { ba = ang; best = e; }
    }
    if (best) { aim = best.mesh.position.clone().setY(best.pos.y + best.jumpY + 1.0); dir.set(aim.x - player.pos.x, 0, aim.z - player.pos.z).normalize(); }
    else aim = V3(player.pos.x, 1.1, player.pos.z).addScaledVector(dir, 22);
  }
  E.ammo--; E.shots++; drawAmmo(); sfx.shot(); faceToward(aim);
  if (E.ammo <= 0) setTimeout(() => { if (E && E.open) manualReload(); }, 120);
  const from = muzzle(dir);
  flashLight.position.copy(from); flashLight.intensity = 25; fx('muzzle', from.clone().addScaledVector(dir, 0.3), 0.6, 0.12, true);
  hud.reticle.style.left = x + 'px'; hud.reticle.style.top = y + 'px'; hud.reticle.className = ''; void hud.reticle.offsetWidth; hud.reticle.className = 'show';
  // a shot fired at empty ground still hits the first enemy along the line
  let hitObj = tg ? tg.h : null, end = aim.clone();
  if (!tg) {
    let bt = 1e9;
    for (const e of enemies) {
      if (e.dead || !e.mesh.visible || (e.opacity ?? 1) < 0.4) continue;
      const c = e.mesh.position.clone().setY(e.pos.y + 1.0), t = c.clone().sub(from).dot(dir);
      if (t < 0 || t > 22) continue;
      const off = from.clone().addScaledVector(dir, t).setY(c.y).distanceTo(c);
      if (off < 0.75 && t < bt) { bt = t; hitObj = { object: e.mesh, point: c }; end = c; }
    }
  }
  const wall = bulletBlock(from, end);
  if (wall) { tracer(from, wall); fx('muzzle', wall, 0.5, 0.15, true); burst(wall, 0xffd080, 6, 4, 1.5, 9, 0.35); if (Math.random() < 0.4) sfx.ricochet(); E.combo = Math.max(0, E.combo - 1); return; }
  tracer(from, end);
  if (!hitObj) { E.combo = Math.max(0, E.combo - 1); return; }
  const u = hitObj.object.userData;
  if (u.enemy) { E.hits++; damageEnemy(u.enemy, 'bullet', tg ? tg.fy : 0.5, end); }
  else if (u.drop) collectDrop(u.drop);
  else if (u.anchor) { E.hits++; hitAnchor(u.anchor, 1, end); }
  else if (u.anchorBubble) { burst(end, 0xff4060, 8, 3, 1); sfx.ricochet(); floatText(end, 'WARDED', 'warn'); }
}
function dodge(sx, sy) {
  if (!E || !E.open || E.dodgeCD > 0 || E.dodge) return;
  const L = Math.hypot(sx, sy); if (L < 1e-3) return;
  const mx = sx / L, mz = sy / L, cyw = Math.cos(camYaw), syw = Math.sin(camYaw);
  const d = V3(mx * cyw + mz * syw, 0, mz * cyw - mx * syw);
  E.dodge = { dir: d, t: 0 }; E.dodgeCD = 0.55; E.ifr = Math.max(E.ifr, DODGE_TIME + 0.05);
  player.heading = Math.atan2(d.x, d.z); sfx.step(); sfx.gale && 0;
  burst(V3(player.pos.x, 0.2, player.pos.z), 0x8a8494, 10, 2.2, 1, 3, 0.4);
}
function nearCover(p) {
  for (const c of W.colliders) {
    if (c.off || c.thin) continue; const h = c.h ?? 3; if (h < 0.9 || h > 2.4) continue;
    const dx = Math.max(c.x0 - p.x, 0, p.x - c.x1), dz = Math.max(c.z0 - p.z, 0, p.z - c.z1);
    if (Math.hypot(dx, dz) < 0.75) return c;
  }
  return null;
}
function openPlayer(dt) {
  let mx = stick.x, mz = stick.y;
  if (keys.KeyW || keys.ArrowUp) mz = -1; if (keys.KeyS || keys.ArrowDown) mz = 1;
  if (keys.KeyA || keys.ArrowLeft) mx = -1; if (keys.KeyD || keys.ArrowRight) mx = 1;
  camYawS += (camYaw - camYawS) * Math.min(1, dt * 10);
  const L = Math.min(1, Math.hypot(mx, mz));
  const cyw = Math.cos(camYaw), syw = Math.sin(camYaw), wx = mx * cyw + mz * syw, wz = mz * cyw - mx * syw;
  if (E.dodgeCD > 0) E.dodgeCD -= dt; if (E.ifr > 0) E.ifr -= dt;
  if (keys.Space && !E.dodge && L > 0.15) dodge(mx, mz);
  if (E.dodge) {
    E.dodge.t += dt; const sp = DODGE_DIST / DODGE_TIME;
    moveCircle(player.pos, E.dodge.dir.x * sp * dt, E.dodge.dir.z * sp * dt, 0.35);
    if (Math.random() < 0.6) burst(V3(player.pos.x, 0.15, player.pos.z), 0x8a8494, 2, 1, 0.5, 2, 0.3);
    player.moving = true; player.walk += sp * dt / 0.42;
    if (E.dodge.t >= DODGE_TIME) { E.dodge = null; player.vel.set(0, 0, 0); }
  } else {
    const spd0 = OPEN_SPEED * (E.shieldOn ? 0.45 : 1);
    const want = L > 0.15 ? V3(wx, 0, wz).normalize().multiplyScalar(spd0 * L) : V3();
    player.vel.lerp(want, Math.min(1, dt * (L > 0.15 ? 12 : 16)));
    const spd = player.vel.length(), wasMoving = player.moving;
    player.moving = spd > 0.35;
    if (spd > 0.02) moveCircle(player.pos, player.vel.x * dt, player.vel.z * dt, 0.35);
    if (L > 0.15) player.heading = Math.atan2(wx, wz);
    if (player.moving) {
      const before = Math.floor(player.walk); player.walk += spd * dt / (COLE6 ? 0.42 : 0.6);
      if (Math.floor(player.walk) !== before && Math.floor(player.walk) % 3 === 0) sfx.step();
    } else { if (wasMoving) player.stopT = 0.18; player.walk = 0; }
  }
  // aiming turns him toward his target for a moment
  if (player.aimT > 0) { player.aimT -= dt; if (!E.dodge) player.heading = player.aimHeading; }
  { const nf = facingFromHeading(); if (nf !== player.facing) { player.facing = nf; player.turnT = 0.1; } }
  // cover: run into something waist-high and Cole snaps to it (first person over the cover)
  if (E.coverCD > 0) E.coverCD -= dt;
  E.inCover = false; E.ducked = false; coverMark.visible = false;
  const nc = !E.dodge ? coverBoxNear(player.pos, 1.1) : null;
  if (!!nc !== E.nearC) { E.nearC = !!nc; document.body.classList.toggle('nearcover', !!nc); }
  if (nc && L > 0.5 && !E.dodge && !E.shieldOn && E.coverCD <= 0) {
    const into = V3(nc.nx - player.pos.x, 0, nc.nz - player.pos.z), il = into.length();
    if (il < 0.6 && (V3(wx, 0, wz).normalize().dot(into.divideScalar(Math.max(il, 1e-3))) > 0.55 || il < 0.05)) E.coverT += dt; else E.coverT = 0;
    if (E.coverT > 0.16) { E.coverT = 0; enterCover(nc); return; }
  } else E.coverT = 0;
  // walk over a heart to pick it up
  for (const d of drops.slice()) if (Math.hypot(d.pos.x - player.pos.x, d.pos.z - player.pos.z) < 1.2) collectDrop(d);
  // arena: sealed fights hold you in; open ones let you walk away (the fight resets)
  const a = E.arena, p = player.pos;
  const out = Math.max(a.x0 - p.x, p.x - a.x1, a.z0 - p.z, p.z - a.z1, 0);
  if (E.sealed) { p.x = clamp(p.x, a.x0 - 1, a.x1 + 1); p.z = clamp(p.z, a.z0 - 1, a.z1 + 1); }
  else if (out > 7) { banner('YOU SLIPPED AWAY', 'The fight will be waiting', 1.8, ''); retreat(); return; }
  else if (out > 1.5) { E.leaveT -= dt; if (E.leaveT <= 0) { E.leaveT = 3; hint('Keep going and you leave the fight — it resets.', 2.5); } }
  // camera follows, pulled back for a wider view
  const sy = Math.sin(camYawS), cy = Math.cos(camYawS);
  // look well ahead so Cole sits low on screen and you see what's coming down the street
  // boss arenas pull back further so the boss on the church or the barge stays in view
  const far = E.def.boss ? 1 : 0, ahead = OPEN_OFF.ahead + far * 4, cd = OPEN_OFF.d + far * 6, cy0 = OPEN_OFF.y + far * 6;
  const look = V3(player.pos.x - sy * ahead, 0.6 + far * 2, player.pos.z - cy * ahead);
  const cp = V3(player.pos.x + sy * cd, cy0, player.pos.z + cy * cd);
  camera.position.lerp(cp, Math.min(1, dt * 7));
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(camera.position, look, V3(0, 1, 0)));
  camera.quaternion.slerp(q, Math.min(1, dt * 8));
  if (E.shake > 0) { E.shake -= dt; camera.position.x += rand(-1, 1) * E.shake * 0.4; camera.position.y += rand(-1, 1) * E.shake * 0.3; }
  // shield bubble
  shieldBubble.visible = E.shieldOn || shieldBubble.userData.pulse > 0.05;
  if (shieldBubble.visible) {
    const u = shieldBubble.userData; u.pulse = Math.max(0, u.pulse - dt * 3);
    shieldBubble.position.set(player.pos.x, 0.95, player.pos.z); shieldBubble.scale.setScalar(1 + u.pulse * 0.25);
    u.hex.rotation.y += dt * 0.8; u.inner.material.opacity = (E.shieldOn ? 0.1 : 0) + u.pulse * 0.3;
    u.hex.material.opacity = (E.shieldOn ? 0.28 : 0) + u.pulse * 0.45; u.hex.material.color.setHex(u.parry && u.pulse > 0 ? 0xffffff : 0x9ffcff);
  }
  updateTeles(dt); updateTracers(dt);
}

// ----- encounter flow
const arrows = [];
for (let i = 0; i < 6; i++) { const d = document.createElement('div'); d.className = 'threat'; $('threats').appendChild(d); arrows.push(d); }
function hideThreats() { for (const a of arrows) a.style.display = 'none'; }
function updateThreats() {
  const r = cv.getBoundingClientRect(), W2 = r.width / 2, H2 = r.height / 2;
  camera.updateMatrixWorld();
  let n = 0;
  const aliveN = enemies.filter(x => !x.dead).length;
  for (const e of enemies) {
    if (n >= arrows.length) break;
    if (e.dead || !e.mesh.visible) continue;
    const p = e.mesh.position.clone(); p.y += 1.0;
    const winding = e.state === 'windup' || e.state === 'lance' || e.state === 'volley';
    const dist = p.distanceTo(camera.position);
    if (dist > 15 && !winding && aliveN > 2) continue;
    const c = p.clone().applyMatrix4(camera.matrixWorldInverse), q = p.clone().project(camera);
    if (c.z < 0 && Math.abs(q.x) < 0.95 && Math.abs(q.y) < 0.95) continue; // on screen
    const a = Math.atan2(c.y, c.x), ex = Math.cos(a), ey = -Math.sin(a);
    const k = Math.min((W2 - 30) / Math.max(1e-4, Math.abs(ex)), (H2 - 30) / Math.max(1e-4, Math.abs(ey)));
    const el = arrows[n++];
    el.style.display = 'block';
    el.style.transform = `translate(${r.left + W2 + ex * k}px,${r.top + H2 + ey * k}px) rotate(${-a}rad)`;
    el.classList.toggle('hot', winding || dist < 4);
  }
  for (; n < arrows.length; n++) arrows[n].style.display = 'none';
}
function updateEncounter(dt) {
  if (E.open) openPlayer(dt);
  else {
    encounterCamera(dt); updateTeles(dt); updateTracers(dt);
    if (E.fp && (keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD)) leaveCover();
  }
  if (G.mode !== 'encounter' || !E) return; // walked out of the fight
  updateBurnOut(dt);
  // shield & cover
  const wantShield = (ctl.shield || keys.ShiftLeft || keys.ShiftRight) && E.shieldBroken <= 0 && G.will > 0 && !E.rail;
  if (wantShield && !E.shieldOn) { E.shieldOn = true; E.shieldT = G.t; sfx.shieldUp(); }
  if (!wantShield && E.shieldOn) E.shieldOn = false;
  if (E.shieldBroken > 0) E.shieldBroken -= dt;
  if (E.shieldOn) {
    G.will -= dt * 16;
    if (G.will <= 0) { G.will = 0; E.shieldOn = false; E.shieldBroken = 1.0; hint('Shield broke! Will exhausted.', 1.5); sfx.hurt(); }
  } else G.will = Math.min(G.maxWill, G.will + dt * (E.ducked ? 14 : 9));
  hud.shield.classList.toggle('on', E.shieldOn && !E.open);
  hud.hand.classList.toggle('up', E.shieldOn);
  if (recoilT > 0) { recoilT -= dt; if (recoilT <= 0) gunImg.src = HANDS[0].src; }
  if (castFxT > 0) castFxT -= dt;
  setHand(E.shieldOn ? 3 : castFxT > 0 ? 4 : 2);
  hud.gun.classList.toggle('down', E.ducked || E.shieldOn || !!E.rail);
  // reload
  if (E.ducked && E.ammo < maxAmmo() && !E.shift) { E.duckT += dt; if (E.duckT > (rk('loader') ? 0.2 : 0.45) * (E.open ? 2 : 1)) { E.ammo = maxAmmo(); sfx.reload(); drawAmmo(); } } else E.duckT = 0;
  if (E.reloadT > 0) { E.reloadT -= dt * (E.open && E.inCover ? 2.2 : 1); if (E.reloadT <= 0) { E.ammo = maxAmmo(); sfx.reload(); drawAmmo(); } }
  // RECALL / Hunter's Sense slow the world, not you
  const wdt = E.slow > 0 ? dt * 0.35 : dt;
  if (E.slow > 0) E.slow -= dt;
  if (E.recallT > 0) E.recallT -= dt;
  document.body.classList.toggle('slowmo', E.slow > 0);
  // spawns
  if (!E.rail && E.waveI >= 0 && !E.ended) {
    E.waveT += wdt;
    for (const p of E.pending.slice()) if (E.waveT >= p.at) { spawnEnemy(p.type, p.a, p.b); E.pending.splice(E.pending.indexOf(p), 1); }
    if (E.anchorPhase) {
      const a = ANCHORS[E.def.anchor];
      if (!a.dead) {
        a.spawnT -= wdt;
        if (a.spawnT <= 0 && enemies.filter(x => !x.dead).length < 3) {
          a.spawnT = 4.5; const t = Math.random() < 0.6 ? 'zombie' : 'ghoul';
          spawnEnemy(t, a.pos.x + (a.pos.x < 0 ? -2.5 : 2.5), rand(-4, 4));
        }
      }
    } else if (!E.boss && E.pending.length === 0 && enemies.every(x => x.dead)) {
      E.waveDone = (E.waveDone || 0) + dt;
      if (E.waveDone > 1.0) {
        E.waveDone = 0;
        const st = stage();
        if (E.waveI + 1 < st.waves.length) startWave(E.waveI + 1);
        else if (!E.open && E.stageI + 1 < E.def.stages.length) advanceStage();
        else if (!E.def.anchor && !E.def.boss) endEncounter(true);
      }
    }
  }
  for (const e of enemies.slice()) updateEnemy(e, wdt);
  {
    const alive = enemies.filter(x => !x.dead && x.type !== 'boss');
    if (alive.length && !E.rail && !E.ended && E.pending.length === 0 && G.t - (E.lastKillT ?? G.t) > 20) { pullStragglers(alive); E.lastKillT = G.t - 8; }
  }
  updateBolts(wdt); updateFireballs(wdt); updateDrops(dt);
  updateThreats();
  const rb = $('btnRecall');
  rb.style.display = recallMax() ? 'flex' : 'none';
  $('recallN').textContent = '×' + E.recall; rb.classList.toggle('dim', E.recall <= 0 || E.slow > 0);
  // tutorial prompts in the first fight
  if (E.firstFight && !E.rail) {
    E.tutT -= dt;
    if (E.tutT <= 0 && E.tutStep < 4) {
      const tips = E.open ? ['LEFT THUMB moves. TAP an enemy to shoot it — tap the head for a headshot.', 'FLICK on the right to DODGE. Red rings on the ground mean something is about to land there.',
        'RUN INTO a crate, car or dumpster to snap into COVER and aim over it in first person. Tap MOVE to get back up.', 'HOLD SHIELD for a bubble that blocks everything. Raise it just as a hit lands to PARRY it back.']
        : ['TAP to shoot. DRAG anywhere to look around. Red arrows point at enemies off-screen.', 'HOLD COVER to duck. Ducking reloads and stops thrown blood.',
        'HOLD SHIELD to block anything. Raise it just as a hit lands to PARRY it back.', 'FLARE: tap the button, then tap a target. Fire wrecks vampires and wraiths.'];
      hint(tips[E.tutStep], 4.5); E.tutStep++; E.tutT = 6;
    }
  }
  $('comboTxt').textContent = E.combo >= 5 ? `x${(1 + Math.min(3, Math.floor(E.combo / 5) * 0.5)).toFixed(1)} COMBO` : '';
  // anchor bubbles pulse
  for (const k in ANCHORS) { const a = ANCHORS[k]; if (!a.dead) { a.bubble.material.opacity = 0.14 + Math.sin(G.t * 4) * 0.06; a.glow.material.opacity = 0.6 + Math.sin(G.t * 6) * 0.2; } }
}
function advanceStage() {
  const from = cover();
  E.stageI++; E.waveI = -1;
  const st = stage(); E.coverI = 0;
  E.rail = { from, to: st.covers[0], t: 0, dur: 2.0 };
  banner('MOVE UP!', '', 1.2, 'cyan'); updateCoverButtons(); hint('Pushing forward…', 1.5);
}
function endEncounter(won) {
  if (E.ended) return;
  E.ended = true;
  for (const b of bolts.slice()) destroyBolt(b, true);
  music(false); sfx.clear();
  const key = E.key; G.cleared[key] = true;
  const time = G.t - E.startT, acc = E.shots ? Math.round(E.hits / E.shots * 100) : 100;
  let pts = 0; pts += Math.max(0, 3000 - Math.round(time * 20)); pts += acc * 20; pts += E.parries * 250; pts += E.heads * 50; pts -= E.taken * 100; pts = Math.max(0, pts);
  const rank = pts > 4200 ? 'S' : pts > 3000 ? 'A' : pts > 1800 ? 'B' : 'C';
  G.score += pts; hud.score.textContent = String(G.score).padStart(7, '0');
  $('resTitle').textContent = key === 'C' ? 'THE MATRIARCH FALLS' : key === 'D' ? 'THE COUNT IS ASH' : E.def.name + ' CLEARED';
  $('resBody').innerHTML = `<div>Time <b>${time.toFixed(1)}s</b></div><div>Accuracy <b>${acc}%</b></div><div>Headshots <b>${E.heads}</b></div>
    <div>Parries <b>${E.parries}</b></div><div>Hearts lost <b>${(E.taken / 2).toFixed(1)}</b></div><div>Bonus <b>+${pts}</b></div>`;
  $('resRank').textContent = rank; $('resRank').className = 'rank r' + rank;
  let extra = '';
  if (!G.hasGale && key !== 'C') { G.hasGale = true; extra = 'NEW SPELL: GALE — a force wave that hurls enemies back and swats projectiles. (Button: GALE)'; }
  if (G.cleared.A && G.cleared.B && W.props.gate.active && key !== 'C') extra += (extra ? '<br><br>' : '') + 'Both anchors are broken. The blood ward over Main Street is collapsing!';
  $('resExtra').innerHTML = extra;
  $('resBtn').textContent = key === 'D' ? 'FINISH' : 'CONTINUE';
  setTimeout(() => { G.mode = 'results'; hideThreats(); $('results').classList.add('show'); }, 600);
  if (ZONES[key]) { ZONES[key].sig.material.map = SIG_BLUE; ZONES[key].pillar.material.color.setHex(0x40c0ff); ZONES[key].pillar.material.opacity = 0.15; }
  if (E.def.small) { G.hearts = G.maxHearts; drawHearts(); gainXp(40); }
}
// what changes in the world once you're back on your feet after an event
function afterEvent(key) {
  const def = ENC[key];
  if (SEALS[key]) { for (const wn of SEALS[key].walls) unseal(W.props.seals[wn]); hint('The thorns wither. The way is open.', 3); }
  if (key === 'W9') { rosary.s.visible = rosary.core.visible = true; hint('Something glints at the back of the warehouse…', 3); }
  if (key === 'C') startActTwo();
  if (key === 'H1' || key === 'H2' || key === 'H3') { const h = HAUNTS.find(x => x.key === key); h.sig.material.map = SIG_BLUE; h.pillar.visible = false; h.pillar.userData.wisp.visible = false; hint('The haunting is laid to rest. Hearts restored.', 3); }
  if (def.candle !== undefined) {
    const c = W.props.candles[def.candle]; c.snuffed = true; c.flame.visible = false;
    const li = W.lamps.indexOf(c.light); if (li >= 0) W.lamps.splice(li, 1);
    burst(c.pos.clone().setY(1.4), 0x50505a, 25, 1.5, 3, -1, 1.5);
    const n = W.props.candles.filter(x => x.snuffed).length;
    if (n < 3) hint(`Blood candle snuffed (${n}/3). The foundry seal weakens.`, 3);
    else openVault();
  }
}
function startActTwo() {
  if (G.act2) return;
  G.act2 = true; G.hasBind = true;
  moveNpc(npcs[0], 4.5, -66);
  ZONES.D.sig.visible = ZONES.D.pillar.visible = true;
  banner('ACT II', 'The Wharf', 3, 'gold'); sfx.ward();
  setTimeout(() => hint('You tore the Matriarch\'s chains out of the air. New spell: BIND. Tap it, then tap an enemy to chain it in place.', 6), 3200);
  setObjective();
}
function doorTo(pos, face) {
  G.mode = 'transition'; $('fade').classList.add('on'); sfx.step();
  setTimeout(() => {
    player.pos.copy(pos); setFacing(face);
    const p = V3(), q = new THREE.Quaternion(); exploreCamTarget(p, q); camera.position.copy(p); camera.quaternion.copy(q);
    G.trail.length = 0;
    setTimeout(() => { $('fade').classList.remove('on'); G.mode = 'explore'; }, 120);
  }, 420);
}
const rosary = (() => {
  const p = V3(44, 0, -209.5);
  const s = new THREE.Sprite(glowMat(0xffd04a, 0.9)); s.scale.set(1, 1, 1); s.position.copy(p).setY(0.6); scene.add(s);
  const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex('rosary'), transparent: true, alphaTest: 0.2 })); core.scale.set(0.7, 0.7, 1);
  core.position.copy(p).setY(0.7); scene.add(core); s.visible = core.visible = false;
  return { pos: p, s, core };
})();
function openVault() {
  const g = W.props.vaultGate; sfx.ward();
  banner('THE FOUNDRY OPENS', 'All three candles are out', 2.6, 'gold');
  let k = 0; const iv = setInterval(() => {
    k++; g.mesh.material.opacity = 1 - k / 30; g.veil.material.opacity = 0.35 * (1 - k / 30);
    burst(V3(96, rand(0, 6), rand(-76, -68)), 0xff3050, 4, 2, 1, -1, 1);
    if (k >= 30) { clearInterval(iv); g.active = false; g.col.off = true; g.mesh.visible = g.veil.visible = false; }
  }, 50);
}
tapBtn($('resBtn'), () => {
  $('results').classList.remove('show');
  const key = E.key;
  if (key === 'D') { showVictory(); return; }
  if (E.def.boon || E.def.anchor) G.pickQueue.unshift('VICTORY BOON');
  G.mode = 'pick';
  RPG.runPicks(rpgApi, returnToExplore);
});
function returnToExplore() {
  if (E.open) { // you're already standing in the street
    const evKey = E.key; clearCombat();
    document.body.classList.remove('enc'); document.body.classList.add('exp'); setFov(false);
    G.hearts = Math.min(G.maxHearts, G.hearts + 2); G.will = G.maxWill; drawHearts();
    E = null; G.mode = 'explore'; setObjective(); afterEvent(evKey);
    if (G.cleared.A && G.cleared.B && W.props.gate.active) dropWard();
    setTimeout(saveGame, 2600);
    return;
  }
  const c = cover(), evKey = E.key; clearCombat();
  player.pos.set(c.p[0], 0, c.p[1]); setFacing(c.p[0] < 0 ? 'right' : 'left');
  player.mesh.visible = true;
  document.body.classList.remove('enc'); document.body.classList.add('exp');
  setFov(false);
  G.hearts = Math.min(G.maxHearts, G.hearts + 2); G.will = G.maxWill; drawHearts();
  const p = V3(), q = new THREE.Quaternion(); exploreCamTarget(p, q);
  G.mode = 'transition';
  E = null;
  animateCam(p, q, 1.2, () => {
    G.mode = 'explore'; setObjective(); afterEvent(evKey);
    if (G.cleared.A && G.cleared.B && W.props.gate.active) dropWard();
    setTimeout(saveGame, 2600); // after the ward/vault animations settle
  });
}
const rpgApi = {
  G, sfx,
  stats: () => ({ ammo: maxAmmo(), flare: flareCost(), parry: parryWindow(false), recall: recallMax() }),
  onBoon: (id) => {
    if (id === 'scars') { G.maxHearts += 2; G.hearts = G.maxHearts; drawHearts(); }
    recomputeStats(); G.will = G.maxWill; sfx.clear();
  },
  onStudy: (id) => {
    recomputeStats(); sfx.ward();
    const p = RPG.PAGES.find(x => x.id === id);
    hint('Studied: ' + p.effect, 3.5); updateBookBtn();
  },
  onClose: () => { if (G.mode === 'menu') { G.mode = G.menuReturn || 'explore'; G.menuReturn = null; } },
};
RPG.initGrimoire(rpgApi);
function updateBookBtn() { $('btnBook').classList.toggle('dot', RPG.unreadPages(G)); }
tapBtn($('btnBook'), () => { if (G.mode !== 'explore') return; G.menuReturn = 'explore'; G.mode = 'menu'; stick.id = null; stick.x = stick.y = 0; $('stick').style.display = 'none'; RPG.openGrimoire(); });
tapBtn($('btnRecall'), () => {
  if (!E || G.mode !== 'encounter' || E.recall <= 0 || E.slow > 0) return;
  E.recall--; E.slow = 4; E.recallT = 4; sfx.ward();
  banner('RECALL', 'You remember what the book said…', 1.2, 'gold');
});
// lore pages lying around the district
const PAGE_TEX = new THREE.TextureLoader().load('assets/icons/page.png', t => { t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; });
const pageProps = RPG.PAGES.map(pg => {
  const p = V3(pg.pos[0], 0, pg.pos[1]);
  const s = new THREE.Sprite(glowMat(0xffe8a0, 0.8)); s.scale.set(1.1, 1.1, 1); s.position.copy(p).setY(0.7); scene.add(s);
  const sheet = new THREE.Sprite(new THREE.SpriteMaterial({ map: PAGE_TEX, transparent: true, alphaTest: 0.5 })); sheet.scale.set(0.6, 0.6, 1);
  sheet.position.copy(p).setY(0.7); scene.add(sheet);
  return { pg, pos: p, s, sheet, taken: false };
});
function updatePages(dt) {
  for (const pp of pageProps) {
    if (pp.taken) continue;
    pp.sheet.position.y = 0.7 + Math.sin(G.t * 2.5 + pp.pos.x) * 0.12;
    if (G.mode === 'explore' && pp.pos.distanceTo(player.pos) < 1.1) {
      pp.taken = true; pp.s.visible = pp.sheet.visible = false;
      G.pages[pp.pg.id] = { found: true, studied: false };
      sfx.pickup(); burst(V3(pp.pos.x, 0.8, pp.pos.z), 0xffe8a0, 20, 2, 2);
      banner('LORE PAGE FOUND', pp.pg.title, 2.2, 'gold');
      hint('Open the GRIMOIRE to read and study it.', 3);
      updateBookBtn();
    }
  }
}
function dropWard() {
  const g = W.props.gate; sfx.ward();
  banner('THE BLOOD WARD HAS FALLEN', 'St. Varna Plaza is open — head north', 3, 'cyan');
  let k = 0; const iv = setInterval(() => {
    k++; g.mesh.material.opacity = 1 - k / 40; g.veil.material.opacity = 0.35 * (1 - k / 40);
    burst(V3(rand(-9, 9), rand(0, 12), -33), 0xff3050, 4, 2, 1, -1, 1);
    if (k >= 40) { clearInterval(iv); g.active = false; g.col.off = true; g.mesh.visible = g.veil.visible = false; ZONES.C.sig.visible = ZONES.C.pillar.visible = true; }
  }, 50);
}
function showVictory() {
  G.won = true; G.mode = 'victory'; saveGame(); $('victory').classList.add('show');
  $('vicScore').textContent = String(G.score).padStart(7, '0');
}
tapBtn($('btnAgain'), () => location.reload());

// ---------------------------------------------------------------- ring menu
function ringItems() {
  const items = [{ id: 'grimoire', icon: 'page', label: 'GRIMOIRE' }];
  if (G.mode === 'explore') items.push({ id: 'map', icon: 'compass', label: 'MAP' });
  if (G.mode === 'encounter' && E) items.push(SEALS[E.key] ? { id: 'restart', icon: 'reload', label: 'RESTART FIGHT' } : { id: 'retreat', icon: 'close', label: 'RETREAT' });
  items.push({ id: 'style', icon: fightStyle === 'open' ? 'gunslinger' : 'cover', label: fightStyle === 'open' ? 'FIGHTS: OPEN' : 'FIGHTS: RAIL' });
  items.push({ id: 'sound', icon: isMuted() ? 'sound-on' : 'sound-off', label: isMuted() ? 'SOUND ON' : 'SOUND OFF' }, { id: 'help', icon: 'banner', label: 'CONTROLS' });
  return items;
}
function openRing() {
  if (paused) return;
  paused = true; gest.clear(); aims.clear(); stick.id = null; stick.x = stick.y = 0; $('stick').style.display = 'none';
  ctl.cover = ctl.shield = false; document.querySelectorAll('.btn.down').forEach(b => b.classList.remove('down'));
  const box = $('ringItems'); box.innerHTML = '';
  const items = ringItems(), n = items.length;
  items.forEach((it, i) => {
    const a = -Math.PI / 2 + i / n * Math.PI * 2, el = document.createElement('button');
    el.className = 'ringItem'; el.style.setProperty('--x', Math.cos(a) * 118 + 'px'); el.style.setProperty('--y', Math.sin(a) * 118 + 'px');
    el.innerHTML = `<img class="ico" src="assets/icons/${it.icon}.png"><span>${it.label}</span>`;
    tapBtn(el, () => ringPick(it.id)); box.appendChild(el);
  });
  $('ringSub').textContent = G.mode === 'encounter' ? (E && SEALS[E.key] ? 'Sealed in. No way out but through.' : 'The fight waits.') : (curRegion || 'OLD TOWN');
  $('ring').classList.add('show'); sfx.click();
}
function closeRing() {
  $('ring').classList.remove('show'); $('mapPanel').classList.remove('show'); $('helpPanel').classList.remove('show');
  paused = false; last = performance.now();
}
tapBtn($('ringResume'), closeRing);
tapBtn($('ring'), (e) => { if (e.target === $('ring')) closeRing(); });
tapBtn($('mapClose'), () => { $('mapPanel').classList.remove('show'); });
tapBtn($('helpClose'), () => { $('helpPanel').classList.remove('show'); });
function ringPick(id) {
  if (id === 'sound') { setMuted(!isMuted()); drawMute(); closeRing(); return; }
  if (id === 'style') {
    setFightStyle(fightStyle === 'open' ? 'rail' : 'open'); closeRing();
    banner(fightStyle === 'open' ? 'OPEN FIGHTS' : 'RAIL FIGHTS', E ? 'From the next fight' : fightStyle === 'open' ? 'Fight where you stand' : 'First-person, behind cover', 1.8, 'gold'); return;
  }
  if (id === 'map') { drawBigMap(); $('mapPanel').classList.add('show'); return; }
  if (id === 'help') { $('helpPanel').classList.add('show'); return; }
  if (id === 'grimoire') { closeRing(); G.menuReturn = G.mode; G.mode = 'menu'; RPG.openGrimoire(); return; }
  if (id === 'restart') { closeRing(); retryEncounter(); return; }
  if (id === 'retreat') { closeRing(); retreat(); return; }
}
function drawBigMap() {
  const c = $('bigMap'); c.height = 440; c.width = Math.round(440 * mmBase.width / mmBase.height);
  const g = c.getContext('2d'), sc = c.width / mmBase.width;
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#100c1e'; g.fillRect(0, 0, c.width, c.height); g.drawImage(mmBase, 0, 0, c.width, mmBase.height * sc);
  const P = (x, z) => [(x - MM.x0) * MM.s * sc, (z - MM.z0) * MM.s * sc];
  const dot = (x, z, col, r = 4) => { const [a, b] = P(x, z); g.fillStyle = col; g.fillRect(a - r, b - r, r * 2, r * 2); };
  for (const k in ZONES) if (!(k === 'C' && W.props.gate.active) && !(k === 'D' && !G.act2)) dot(ZONES[k].c[0], ZONES[k].c[1], G.cleared[k] ? '#50d8ff' : '#ff3050', 5);
  for (const h of HAUNTS) dot(h.pos.x, h.pos.z, G.cleared[h.key] ? '#50d8ff' : '#7fffe0', 4);
  for (const cd of W.props.candles) dot(cd.pos.x, cd.pos.z, cd.snuffed ? '#50505a' : '#ff2040', 3);
  for (const p of pageProps) if (!p.taken) dot(p.pos.x, p.pos.z, '#ffe8a0', 3);
  if (rosary.core.visible) dot(rosary.pos.x, rosary.pos.z, '#ffd04a', 3);
  dot(player.pos.x, player.pos.z, '#ffffff', 5);
  g.font = 'bold 11px monospace'; g.fillStyle = '#d8cfff';
  for (const [t, x, z] of [['ROOK ST', -40, -1], ['NIGHT MKT', 30, -1], ['MAIN ST', -6, 22], ['PLAZA', -12, -56], ['NARROWS', -50, 40], ["TANNER'S", -102, 52], ['CANAL', 54, -30], ['IRONWORKS', 70, -72], ['BELL ST', -8, -97], ['RIVER', -60, -115], ['WHARF RD', -100, -128], ['FISH MKT', -38, -150], ['WH. 9', 26, -200], ['PIER', -10, -190]]) { const [a, b] = P(x, z); g.fillText(t, a, b); }
}
// fall back out of a fight you aren't trapped in
function retreat() {
  if (!E) return;
  const k = E.key, wasOpen = E.open; clearCombat(); resetAnchor(k); music(false);
  G.zoneSkip = k; // don't drop straight back into it
  const back = wasOpen ? player.pos.clone() : G.trail.length ? G.trail[0] : player.pos.clone();
  player.pos.copy(back); player.mesh.visible = true; if (COLE6) { player.pose = 22; player.poseT = 0.9; }
  document.body.classList.remove('enc'); document.body.classList.add('exp'); setFov(false);
  E = null; G.mode = 'transition';
  const p = V3(), q = new THREE.Quaternion(); exploreCamTarget(p, q);
  animateCam(p, q, 1.0, () => { G.mode = 'explore'; hint('You fall back into the rain. The fight will be waiting.', 3); });
}
// ---------------------------------------------------------------- lights
function updateLightPool(center) {
  const sorted = W.lamps.map(l => ({ l, d: (l.x - center.x) ** 2 + (l.z - center.z) ** 2 })).sort((a, b) => a.d - b.d);
  for (let i = 0; i < lightPool.length; i++) {
    const L = lightPool[i], s = sorted[i];
    if (!s) { L.intensity = 0; continue; }
    L.position.copy(s.l);
    L.color.setHex(s.l.fire ? 0xff7a30 : 0xffc080);
    L.intensity = s.l.fire ? 22 + Math.sin(G.t * 13 + i) * 5 : 38;
  }
}

// ---------------------------------------------------------------- main loop
let last = performance.now();
let paused = false;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!paused) step(dt);
  renderer.render(scene, camera);
}
function step(dt) {
  G.t += dt;
  if (G.mode === 'explore') { updateExplore(dt); autosave(dt); }
  if (G.mode === 'dialog') updateDialog(dt);
  const animating = updateCamAnim(dt);
  updatePages(dt);
  if (!animating && (G.mode === 'explore' || G.mode === 'dialog' || G.mode === 'title' || G.mode === 'menu' || G.mode === 'sealing')) {
    const p = V3(), q = new THREE.Quaternion(); exploreCamTarget(p, q);
    if (G.mode === 'title') { p.x += Math.sin(G.t * 0.1) * 6; p.y += 2; const m = new THREE.Matrix4().lookAt(p, V3(0, 3, 20), V3(0, 1, 0)); q.setFromRotationMatrix(m); camera.position.copy(p); camera.quaternion.copy(q); }
    else { camera.position.lerp(p, Math.min(1, dt * 6)); camera.quaternion.slerp(q, Math.min(1, dt * 6)); }
  }
  if (G.mode === 'encounter' && !animating) updateEncounter(dt);
  else if (G.mode === 'encounter' && !E.open) encounterCamera(dt);
  if (G.mode !== 'encounter' && G.mode !== 'dead' && G.mode !== 'results') for (const e of enemies) updateEnemy(e, dt);
  updatePlayerSprite(dt);
  for (const e of enemies) if (e.shadow) { e.shadow.position.set(e.pos.x, e.pos.y + 0.06, e.pos.z); e.shadow.visible = e.mesh.visible && !e.dead && (e.rise || 0) <= 0.3; e.shadow.material.opacity = 0.5 * (e.mesh.material.opacity ?? 1); }
  updateBuildingFade(dt);
  updateParticles(dt); updateFloats(dt); updateFx(dt);
  const focus = E && E.open ? player.pos : G.mode === 'encounter' || (E && G.mode !== 'explore') ? camera.position.clone().add(camera.getWorldDirection(V3()).multiplyScalar(6)) : player.pos;
  updateLightPool(focus);
  const inFight = !!E && (G.mode === 'encounter' || G.mode === 'transition' || G.mode === 'dead');
  fillLight.intensity = lerp(fillLight.intensity, inFight ? 26 : 0, Math.min(1, dt * 4)); fillLight.position.copy(camera.position).add(V3(0, 0.6, 0));
  updateWorldAnim(W, G.t, dt, camera.position);
  if (sky) sky.position.set(camera.position.x, sky.userData.h / 2 - 22, camera.position.z);
  flashLight.intensity = Math.max(0, flashLight.intensity - dt * 250);
  fxLight.intensity = Math.max(0, fxLight.intensity - dt * 200);
  for (const k in ZONES) { ZONES[k].sig.rotation.z += dt * 0.4; ZONES[k].pillar.material.opacity = G.cleared[k] ? 0.12 : 0.3 + Math.sin(G.t * 3) * 0.08; }
  for (const h of HAUNTS) { h.sig.rotation.z -= dt * 0.6; if (h.pillar.visible) { h.pillar.material.opacity = 0.22 + Math.sin(G.t * 2.4) * 0.08; h.pillar.userData.wisp.position.y = 1.8 + Math.sin(G.t * 1.7 + h.pos.x) * 0.25; } }
  for (const t of tonics) if (!t.taken) { t.core.rotation.y += dt * 2; t.core.position.y = 0.6 + Math.sin(G.t * 3) * 0.1; }
  hud.willFill.style.width = (G.will / G.maxWill * 100) + '%';
  $('willBar').classList.toggle('low', G.will < 25);
  $('btnGale').style.display = G.hasGale ? 'flex' : 'none';
  $('btnBind').style.display = G.hasBind ? 'flex' : 'none';
  $('btnBind').classList.toggle('dim', G.will < bindCost());
  $('btnFlare').classList.toggle('dim', G.will < flareCost());
  $('btnGale').classList.toggle('dim', G.will < 25);
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('bannerWrap').className = ''; }
  if (hintT > 0) { hintT -= dt; if (hintT <= 0) hud.hint.classList.remove('show'); }
  if (G.mode === 'explore' || G.mode === 'dialog') drawMinimap();
}

function resize() {
  const w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  setFov(E && E.open ? 'open' : G.mode === 'encounter' || (G.mode === 'transition' && !!E) || G.mode === 'dead');
}
addEventListener('resize', resize); resize();
if (window.visualViewport) visualViewport.addEventListener('resize', resize);
addEventListener('orientationchange', () => { setTimeout(resize, 250); setTimeout(resize, 700); });
drawHearts(); setObjective(); drawLevel();
const TEST = location.search.includes('test');
if (!TEST) requestAnimationFrame(frame);

// ---------------------------------------------------------------- save / continue
// Progress lives in this browser (localStorage). It autosaves every few seconds while you walk the streets
// and right after events, never mid-fight: a fight you quit simply waits for you where it was.
const SAVE_KEY = 'burnt-out-in-old-town.save.v1';
function saveGame() {
  if ((TEST && !location.search.includes('save')) || G.mode === 'title' || (E && !G.won)) return;
  const d = {
    v: 1, at: Date.now(), pos: [player.pos.x, player.pos.z], heading: player.heading, camYaw,
    score: G.score, hearts: G.hearts, maxHearts: G.maxHearts, will: G.will, hasGale: G.hasGale, cleared: G.cleared, tonicsTaken: G.tonicsTaken,
    hedgeBurned: G.hedgeBurned, act2: G.act2, hasBind: G.hasBind, quest: G.quest, level: G.level, xp: G.xp, boons: G.boons, kills: G.kills, seen: G.seen, pages: G.pages,
    wardDown: !W.props.gate.active, vaultOpen: !W.props.vaultGate.active, candles: W.props.candles.map(c => !!c.snuffed),
    chests: [W.props.chest.opened, W.props.vaultChest.opened], tonics: tonics.map(t => t.taken), victory: G.mode === 'victory' || !!G.won,
  };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(d)); } catch (e) { /* private mode or full: play on without saving */ }
}
function readSave() { try { const d = JSON.parse(localStorage.getItem(SAVE_KEY)); return d && d.v === 1 ? d : null; } catch (e) { return null; } }
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { } }
function applySave(d) {
  Object.assign(G, { score: d.score, hearts: d.hearts, maxHearts: d.maxHearts, hasGale: d.hasGale, cleared: d.cleared, tonicsTaken: d.tonicsTaken || 0,
    hedgeBurned: d.hedgeBurned, act2: d.act2, hasBind: d.hasBind, quest: d.quest, level: d.level, xp: d.xp, boons: d.boons, kills: d.kills, seen: d.seen, pages: d.pages, won: !!d.victory });
  recomputeStats(); G.will = Math.min(G.maxWill, d.will ?? G.maxWill);
  hud.score.textContent = String(G.score).padStart(7, '0'); drawHearts(); drawLevel(); updateBookBtn();
  for (const k in ZONES) if (G.cleared[k]) { ZONES[k].sig.material.map = SIG_BLUE; ZONES[k].pillar.material.color.setHex(0x40c0ff); ZONES[k].pillar.material.opacity = 0.15; }
  for (const h of HAUNTS) if (G.cleared[h.key]) { h.sig.material.map = SIG_BLUE; h.pillar.visible = false; h.pillar.userData.wisp.visible = false; }
  if (d.wardDown) { const g = W.props.gate; g.active = false; g.col.off = true; g.mesh.visible = g.veil.visible = false; ZONES.C.sig.visible = ZONES.C.pillar.visible = true; }
  if (G.act2) { moveNpc(npcs[0], 4.5, -66); ZONES.D.sig.visible = ZONES.D.pillar.visible = true; }
  if (G.hedgeBurned) W.props.hedge.group.visible = false;
  (d.candles || []).forEach((sn, i) => { const c = W.props.candles[i]; if (!sn || !c) return; c.snuffed = true; c.flame.visible = false; const li = W.lamps.indexOf(c.light); if (li >= 0) W.lamps.splice(li, 1); });
  if (d.vaultOpen) { const g = W.props.vaultGate; g.active = false; g.col.off = true; g.mesh.visible = g.veil.visible = false; }
  [W.props.chest, W.props.vaultChest].forEach((ch, i) => { if (d.chests && d.chests[i]) { ch.opened = true; ch.lid.rotation.z = -1.1; ch.lid.position.y += 0.25; ch.lid.position.x -= 0.4; } });
  tonics.forEach((t, i) => { if (d.tonics && d.tonics[i]) { t.taken = true; t.s.visible = t.core.visible = false; } });
  for (const pp of pageProps) if (G.pages[pp.pg.id]) { pp.taken = true; pp.s.visible = pp.sheet.visible = false; }
  if (G.cleared.W9 && G.quest.rosary < 2) rosary.s.visible = rosary.core.visible = true;
  player.pos.set(d.pos[0], 0, d.pos[1]); camYaw = camYawS = d.camYaw || 0; player.heading = d.heading ?? Math.PI; player.facing = facingFromHeading();
  setObjective();
}
let saveT = 0;
function autosave(dt) { if (G.mode !== 'explore') return; saveT += dt; if (saveT > 4) { saveT = 0; saveGame(); } }
document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'explore') saveGame(); });

// title
const SAVED = readSave();
if (SAVED) {
  $('titleBtns').classList.add('on'); $('pressTxt').style.display = 'none';
  const ago = Math.max(1, Math.round((Date.now() - SAVED.at) / 60000));
  $('saveInfo').textContent = `${SAVED.act2 ? 'Act II · The Wharf' : 'Act I · Old Town'} · LV ${SAVED.level} · saved ${ago < 60 ? ago + ' min' : Math.round(ago / 60) + ' h'} ago`;
}
let newArmed = false;
tapBtn($('btnContinue'), () => { if (G.mode !== 'title') return; applySave(SAVED); beginGame(true); });
tapBtn($('btnNew'), () => {
  if (G.mode !== 'title') return;
  if (!newArmed) { newArmed = true; $('btnNew').textContent = 'TAP AGAIN TO ERASE'; return; }
  clearSave(); beginGame(false);
});
tapBtn($('title'), () => { if (!SAVED) beginGame(false); });
function beginGame(resumed) {
  if (G.mode !== 'title') return;
  initAudio();
  $('title').classList.add('gone');
  document.body.classList.add('exp');
  G.mode = 'transition';
  const p = V3(), q = new THREE.Quaternion(); exploreCamTarget(p, q);
  animateCam(p, q, 1.6, () => {
    G.mode = 'explore';
    if (resumed) { banner(curRegion || 'OLD TOWN', 'Welcome back', 2.2, 'gold'); return; }
    banner('BURNT OUT', 'in Old Town · 11:47 PM', 2.6, 'gold'); setTimeout(() => { if (G.mode === 'explore') hint('Drag on the left to walk, drag on the right to turn the camera. Talk to Detective Marrow.', 6); }, 1500);
  });
}
// for automated testing
window.__game = { saveGame, readSave, leaveCover: () => leaveCover(), enterCover: (h) => enterCover(h), coverBoxNear: (p, r) => coverBoxNear(p, r), startBurnOut: () => startBurnOut(), blowBarrel: (r) => blowBarrel(r), shootOpen: (x, y) => shootOpen(x, y), dodge: (x, y) => dodge(x, y), openTarget: (x, y) => openTarget(x, y), screenOf: (p) => screenOf(p), castGale: () => castGale(), get fightStyle() { return fightStyle; }, setFightStyle, get camYaw() { return camYaw; }, startActTwo, doorTo, armBind, castBind, KIT,  openRing, closeRing, ringPick, retreat, pullStragglers, get paused() { return paused; }, RPG, rpgApi, gainXp, pageProps, endEncounter, pickAt, render: () => renderer.render(scene, camera), interact, retryEncounter, ANCHORS, hurtPlayer, G, player, startEncounter, enemies, ENC, step, camera, renderer, scene, get E() { return E; }, shoot, castFlare, armFlare, ctl, spawnEnemy, fireBolt, dropWard, W };
