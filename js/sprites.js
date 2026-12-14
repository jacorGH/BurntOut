// Procedural pixel-art sprites. Every character is painted in code onto small
// grids, then baked with auto rim-light, shading and a dark outline.
const OUT = [13, 9, 18];

function hex(c) {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// ---- painter ---------------------------------------------------------------
function P(w, h) { return { w, h, px: new Array(w * h).fill(null), gl: new Array(w * h).fill(null) }; }
function R(p, x, y, w, h, c) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++)
    if (i >= 0 && j >= 0 && i < p.w && j < p.h) p.px[j * p.w + i] = c;
}
function D(p, x, y, c) { R(p, x, y, 1, 1, c); }
function G(p, x, y, c) { D(p, x, y, c); if (x >= 0 && y >= 0 && x < p.w && y < p.h) p.gl[y * p.w + x] = c; }
function X(p, x, y, w = 1, h = 1) { R(p, x, y, w, h, null); }
// symmetric helper: draw at x and mirrored around centre
function S(p, x, y, w, h, c) { R(p, x, y, w, h, c); R(p, p.w - x - w, y, w, h, c); }

function bake(p, ctx, gctx, ox, mask, atlasW) {
  const { w, h } = p;
  const img = ctx.createImageData(w, h), gim = gctx.createImageData(w, h);
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? null : p.px[y * w + x];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = at(x, y), i = (y * w + x) * 4;
    if (c) {
      let [r, g, b] = hex(c), m = 1;
      if (!p.flat && !p.gl[y * w + x]) {
        if (!at(x + 1, y)) m = 0.7; else if (!at(x - 1, y)) m = 1.28;
        if (!at(x, y - 1)) m *= 1.12;
      }
      img.data[i] = Math.min(255, r * m); img.data[i + 1] = Math.min(255, g * m);
      img.data[i + 2] = Math.min(255, b * m); img.data[i + 3] = 255;
      mask[y * atlasW + ox + x] = 1;
    } else if (!p.noOutline && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) {
      img.data[i] = OUT[0]; img.data[i + 1] = OUT[1]; img.data[i + 2] = OUT[2]; img.data[i + 3] = 255;
      mask[y * atlasW + ox + x] = 1;
    }
    const gc = p.gl[y * w + x];
    if (gc) { const [r, g, b] = hex(gc); gim.data[i] = r; gim.data[i + 1] = g; gim.data[i + 2] = b; gim.data[i + 3] = 255; }
    else gim.data[i + 3] = 255;
  }
  ctx.putImageData(img, ox, 0);
  gctx.putImageData(gim, ox, 0);
}

// Build an atlas: frames side by side. Returns canvases + alpha mask for hit tests.
function atlas(fw, fh, frames) {
  const n = frames.length, W = fw * n;
  const c = canvas(W, fh), g = canvas(W, fh);
  const ctx = c.getContext('2d'), gctx = g.getContext('2d');
  const mask = new Uint8Array(W * fh);
  frames.forEach((fn, i) => { const p = P(fw, fh); fn(p); bake(p, ctx, gctx, i * fw, mask, W); });
  return { canvas: c, glow: g, mask, fw, fh, n, W };
}

// ---- shared body parts -----------------------------------------------------
function legs(p, step, pants, boot, x1 = 9, x2 = 13, top = 28, len = 6) {
  const l = step === 1 ? 1 : 0, r = step === 2 ? 1 : 0;
  R(p, x1, top, 2, len - l, pants); R(p, x1 - (l ? 0 : 1), top + len - l, 3, 2, boot);
  R(p, x2, top, 2, len - r, pants); R(p, x2, top + len - r, 3, 2, boot);
}

// ---- player: occult PI in a duster ------------------------------------------
const PL = { hat: '#3b2f2a', band: '#7a2531', skin: '#e2b48a', skinD: '#b9845e', coat: '#6e4a2c', coatD: '#4d321e',
  coatL: '#8c6440', shirt: '#2c3140', pants: '#2b2b36', boot: '#1d1714', gun: '#9aa3b5', hair: '#4a3324', rune: '#6ff7ff' };

function playerFront(p, step, armSwing) {
  const c = PL;
  legs(p, step, c.pants, c.boot, 9, 13, 29, 5);
  // coat
  R(p, 6, 12, 12, 2, c.coat); R(p, 7, 14, 10, 10, c.coat); R(p, 6, 24, 12, 3, c.coat);
  R(p, 5, 27, 6, 3, c.coat); R(p, 13, 27, 6, 3, c.coat);
  if (step === 1) X(p, 5, 29, 1, 1); if (step === 2) X(p, 18, 29, 1, 1);
  R(p, 11, 12, 2, 12, c.shirt); D(p, 10, 12, c.coatL); D(p, 13, 12, c.coatL);
  R(p, 7, 21, 10, 1, c.coatD); D(p, 11, 21, '#b08d3c');
  // arms
  const a = armSwing;
  R(p, 4, 13 + a, 2, 10, c.coat); R(p, 18, 13 - a, 2, 10, c.coat);
  R(p, 4, 23 + a, 2, 2, c.skin); R(p, 18, 23 - a, 2, 2, c.skin);
  R(p, 3, 24 + a, 2, 3, c.gun);
  G(p, 18, 22 - a, c.rune); G(p, 19, 22 - a, c.rune);
  // head + hat
  R(p, 9, 6, 6, 5, c.skin); R(p, 9, 6, 6, 1, c.skinD); R(p, 10, 10, 4, 1, c.skinD); R(p, 10, 11, 4, 1, c.skinD);
  D(p, 10, 8, '#1b1420'); D(p, 13, 8, '#1b1420');
  R(p, 8, 1, 8, 4, c.hat); R(p, 8, 4, 8, 1, c.band); R(p, 5, 5, 14, 1, c.hat);
}
function playerBack(p, step, armSwing) {
  const c = PL;
  legs(p, step, c.pants, c.boot, 9, 13, 29, 5);
  R(p, 6, 12, 12, 2, c.coat); R(p, 7, 14, 10, 10, c.coat); R(p, 6, 24, 12, 3, c.coat);
  R(p, 5, 27, 14, 3, c.coat); R(p, 12, 16, 1, 14, c.coatD);
  const a = armSwing;
  R(p, 4, 13 - a, 2, 10, c.coat); R(p, 18, 13 + a, 2, 10, c.coat);
  R(p, 4, 23 - a, 2, 2, c.skin); R(p, 18, 23 + a, 2, 2, c.skin);
  R(p, 9, 6, 6, 4, c.hair); R(p, 10, 10, 4, 2, c.skinD);
  R(p, 8, 1, 8, 4, c.hat); R(p, 8, 4, 8, 1, c.band); R(p, 5, 5, 14, 1, c.hat);
}
function playerSide(p, step) {
  const c = PL;
  // legs: stride
  const f = step === 1 ? 2 : step === 2 ? -2 : 0;
  R(p, 11 + f, 29, 2, 5, c.pants); R(p, 11 + f, 34, 3, 2, c.boot);
  R(p, 11 - f, 29, 2, 5, c.pants); R(p, 11 - f, 34, 3, 2, c.boot);
  R(p, 9, 12, 7, 12, c.coat); R(p, 8, 24, 8, 3, c.coat); R(p, 7, 27, 6, 3, c.coat); R(p, 6, 26, 2, 3, c.coatD);
  R(p, 15, 13, 1, 8, c.shirt);
  R(p, 11, 13, 3, 10, c.coatD); R(p, 12, 23, 2, 2, c.skin); R(p, 14, 23, 4, 1, c.gun); D(p, 14, 24, c.gun);
  R(p, 10, 6, 5, 5, c.skin); R(p, 10, 6, 2, 4, c.hair); D(p, 13, 8, '#1b1420'); D(p, 15, 8, c.skin);
  R(p, 11, 10, 4, 1, c.skinD);
  R(p, 9, 1, 7, 4, c.hat); R(p, 9, 4, 7, 1, c.band); R(p, 7, 5, 12, 1, c.hat);
}
export function playerAtlas() {
  // 0-2 front, 3-5 back, 6-8 side
  return atlas(24, 36, [
    p => playerFront(p, 0, 0), p => playerFront(p, 1, 1), p => playerFront(p, 2, -1),
    p => playerBack(p, 0, 0), p => playerBack(p, 1, 1), p => playerBack(p, 2, -1),
    p => playerSide(p, 0), p => playerSide(p, 1), p => playerSide(p, 2),
  ]);
}

// ---- NPCs -------------------------------------------------------------------
export function detectiveAtlas() {
  const c = { coat: '#a48b5c', coatD: '#7b6643', skin: '#9a6a48', hair: '#1f1712', pants: '#2c3040', boot: '#191416' };
  const f = (p, step) => {
    legs(p, step, c.pants, c.boot, 9, 13, 29, 5);
    R(p, 7, 12, 10, 3, c.coat); R(p, 7, 15, 10, 12, c.coat); R(p, 6, 26, 12, 3, c.coat);
    R(p, 11, 12, 2, 6, '#e7e2d6'); R(p, 7, 20, 10, 1, c.coatD); G(p, 9, 16, '#ffd65a');
    R(p, 5, 13, 2, 10, c.coat); R(p, 17, 13, 2, 10, c.coat); R(p, 5, 23, 2, 2, c.skin); R(p, 17, 23, 2, 2, c.skin);
    R(p, 18, 22, 3, 3, '#e8e4d8'); // coffee cup
    R(p, 9, 5, 6, 6, c.skin); R(p, 8, 3, 8, 3, c.hair); R(p, 8, 6, 1, 4, c.hair); R(p, 15, 6, 1, 4, c.hair);
    D(p, 10, 8, '#120c10'); D(p, 13, 8, '#120c10'); R(p, 11, 10, 2, 1, '#6e3b2e');
  };
  return atlas(24, 36, [p => f(p, 0), p => f(p, 1)]);
}
export function vendorAtlas() {
  const c = { sweater: '#4c6b52', skin: '#e9c4a2', beard: '#c9c6c0', cap: '#5a4a3a', pants: '#3a3430', boot: '#1c1715' };
  const f = (p, step) => {
    legs(p, 0, c.pants, c.boot, 9, 13, 29, 5);
    R(p, 6, 13, 12, 14, c.sweater); R(p, 7, 27, 10, 2, c.sweater); R(p, 11, 13, 2, 14, '#3c5643');
    R(p, 4, 14, 2, 9, c.sweater); R(p, 18, 14, 2, 9, c.sweater); R(p, 4, 23, 2, 2, c.skin); R(p, 18, 23 - step, 2, 2, c.skin);
    R(p, 18, 18 - step, 4, 5, '#e6e0cf'); R(p, 19, 19 - step, 2, 1, '#555'); // newspaper
    R(p, 8, 6, 8, 6, c.skin); R(p, 8, 10, 8, 4, c.beard); R(p, 10, 12, 4, 1, c.beard);
    D(p, 10, 8, '#141014'); D(p, 13, 8, '#141014');
    R(p, 7, 3, 10, 3, c.cap); R(p, 6, 5, 12, 1, c.cap); R(p, 13, 5, 6, 1, '#3e3226');
  };
  return atlas(24, 36, [p => f(p, 0), p => f(p, 1)]);
}

// ---- enemies (front facing; frames: 0 walkA,1 walkB,2 windup,3 strike,4 hurt,5 special) ----
export function zombieAtlas() {
  const c = { skin: '#7f9a6e', skinD: '#5c7350', shirt: '#6e6a5a', shirtD: '#4f4b40', pants: '#3e4a5c', boot: '#262222', eye: '#fff2a0', gore: '#5a1f1f' };
  const body = (p, step, arms) => {
    legs(p, step, c.pants, c.boot, 9, 13, 28, 6);
    X(p, 13, 31, 1, 1); R(p, 14, 30, 1, 2, c.skin); // torn trousers
    R(p, 7, 13, 10, 15, c.shirt); R(p, 7, 24, 3, 4, c.shirtD); R(p, 12, 16, 3, 3, c.gore); R(p, 13, 22, 4, 2, c.shirtD);
    X(p, 16, 26, 1, 2);
    if (arms === 'fwd') { R(p, 4, 15, 3, 4, c.shirt); R(p, 17, 14, 3, 4, c.shirt); R(p, 4, 19, 3, 3, c.skin); R(p, 17, 18, 3, 3, c.skin); }
    else if (arms === 'up') { R(p, 4, 6, 3, 8, c.shirt); R(p, 17, 6, 3, 8, c.shirt); R(p, 4, 3, 3, 3, c.skin); R(p, 17, 3, 3, 3, c.skin); }
    else if (arms === 'down') { R(p, 4, 14, 3, 6, c.shirt); R(p, 17, 14, 3, 6, c.shirt); R(p, 3, 20, 3, 6, c.skin); R(p, 18, 20, 3, 6, c.skin); }
    else { R(p, 5, 14, 2, 10, c.shirt); R(p, 17, 14, 2, 10, c.shirt); R(p, 5, 24, 2, 3, c.skin); R(p, 17, 24, 2, 3, c.skin); }
    // head tilted
    R(p, 9, 5, 7, 7, c.skin); R(p, 9, 5, 7, 2, c.skinD); R(p, 10, 12, 5, 1, c.skinD);
    R(p, 10, 3, 5, 2, '#3a3a30'); D(p, 15, 4, '#3a3a30');
    G(p, 10, 8, c.eye); G(p, 14, 8, c.eye); R(p, 11, 10, 3, 2, '#2a1214'); D(p, 12, 11, '#d9d2b5');
  };
  return atlas(24, 36, [p => body(p, 1, 'fwd'), p => body(p, 2, 'fwd'), p => body(p, 0, 'up'), p => body(p, 0, 'down'),
    p => { body(p, 0, 'side'); p.hurt = 1; }]);
}
export function ghoulAtlas() {
  const c = { skin: '#b8c0c8', skinD: '#8b939e', rag: '#4d4340', eye: '#d9fbff' };
  const body = (p, mode) => {
    // crouched, wide stance
    const lo = mode === 'hide' ? 6 : mode === 'leap' ? -2 : 0;
    R(p, 5, 26 + lo, 3, 5, c.skinD); R(p, 16, 26 + lo, 3, 5, c.skinD); R(p, 3, 30 + lo, 5, 2, c.skin); R(p, 16, 30 + lo, 5, 2, c.skin);
    R(p, 7, 14 + lo, 10, 12, c.skin); for (let i = 0; i < 3; i++) R(p, 8, 17 + lo + i * 2, 8, 1, c.skinD);
    R(p, 8, 24 + lo, 8, 3, c.rag); X(p, 10, 26 + lo, 1, 1); X(p, 14, 26 + lo, 1, 1);
    if (mode === 'strike') { R(p, 1, 10 + lo, 6, 3, c.skin); R(p, 17, 10 + lo, 6, 3, c.skin); for (let i = 0; i < 3; i++) { D(p, i * 2, 9 + lo, '#efe8d8'); D(p, 23 - i * 2, 9 + lo, '#efe8d8'); } }
    else if (mode === 'windup') { R(p, 3, 4 + lo, 3, 11, c.skin); R(p, 18, 4 + lo, 3, 11, c.skin); for (let i = 0; i < 3; i++) { D(p, 2 + i, 2 + lo, '#efe8d8'); D(p, 18 + i, 2 + lo, '#efe8d8'); } }
    else { R(p, 4, 15 + lo, 3, 12, c.skin); R(p, 17, 15 + lo, 3, 12, c.skin); for (let i = 0; i < 3; i++) { D(p, 3 + i, 27 + lo, '#efe8d8'); D(p, 18 + i, 27 + lo, '#efe8d8'); } }
    R(p, 8, 5 + lo, 8, 9, c.skin); R(p, 9, 4 + lo, 6, 1, c.skin);
    R(p, 9, 8 + lo, 2, 2, '#06080a'); R(p, 13, 8 + lo, 2, 2, '#06080a'); G(p, 9, 8 + lo, c.eye); G(p, 14, 8 + lo, c.eye);
    R(p, 10, 11 + lo, 4, 2, '#3b1a1d'); D(p, 10, 11 + lo, '#fff'); D(p, 13, 11 + lo, '#fff');
    D(p, 7, 6 + lo, c.skin); D(p, 16, 6 + lo, c.skin); D(p, 6, 5 + lo, c.skin); D(p, 17, 5 + lo, c.skin);
  };
  return atlas(24, 36, [p => body(p, 'run'), p => { body(p, 'run'); }, p => body(p, 'windup'), p => body(p, 'strike'), p => body(p, 'run'), p => body(p, 'hide'), p => body(p, 'leap')]);
}
export function vampireAtlas() {
  const c = { coat: '#1d1a26', coatL: '#2f2a3d', lining: '#8e1b2c', skin: '#e8e0ea', hair: '#0c0a10', eye: '#ff3048', orb: '#ff2a4a' };
  const body = (p, step, arm) => {
    legs(p, step, '#15131b', '#0b0a0e', 9, 13, 29, 5);
    R(p, 5, 13, 14, 16, c.coat); R(p, 4, 22, 16, 7, c.coat); R(p, 3, 26, 3, 3, c.lining); R(p, 18, 26, 3, 3, c.lining);
    R(p, 11, 13, 2, 9, '#d8d4dd'); D(p, 11, 15, '#8e1b2c'); D(p, 12, 15, '#8e1b2c');
    R(p, 6, 8, 3, 6, c.lining); R(p, 15, 8, 3, 6, c.lining); R(p, 5, 7, 2, 5, c.coatL); R(p, 17, 7, 2, 5, c.coatL); // high collar
    if (arm === 'raise') { R(p, 18, 4, 3, 10, c.coat); R(p, 18, 2, 3, 2, c.skin); G(p, 18, 0, c.orb); G(p, 19, 0, c.orb); G(p, 20, 0, c.orb); G(p, 19, 1, '#ffd0d8'); G(p, 17, 1, c.orb); G(p, 21, 1, c.orb); R(p, 3, 14, 2, 10, c.coat); R(p, 3, 24, 2, 2, c.skin); }
    else if (arm === 'throw') { R(p, 18, 12, 5, 3, c.coat); R(p, 22, 12, 2, 3, c.skin); R(p, 3, 14, 2, 10, c.coat); R(p, 3, 24, 2, 2, c.skin); }
    else { R(p, 3, 14, 2, 10, c.coat); R(p, 19, 14, 2, 10, c.coat); R(p, 3, 24, 2, 3, c.skin); R(p, 19, 24, 2, 3, c.skin); }
    R(p, 9, 5, 6, 7, c.skin); R(p, 9, 3, 6, 2, c.hair); D(p, 12, 5, c.hair); R(p, 8, 4, 1, 4, c.hair); R(p, 15, 4, 1, 4, c.hair);
    G(p, 10, 8, c.eye); G(p, 13, 8, c.eye); R(p, 11, 10, 2, 1, '#6a0f1c'); D(p, 11, 11, '#fff'); D(p, 12, 11, '#fff');
  };
  return atlas(24, 36, [p => body(p, 1, ''), p => body(p, 2, ''), p => body(p, 0, 'raise'), p => body(p, 0, 'throw'), p => body(p, 0, '')]);
}
export function wraithAtlas() {
  const c = { robe: '#3e7f86', robeD: '#28585f', glow: '#bfffe9' };
  const body = (p, k, arms) => {
    R(p, 7, 6, 10, 18, c.robe); R(p, 6, 14, 12, 10, c.robe); R(p, 9, 5, 6, 2, c.robe);
    for (let i = 0; i < 6; i++) { const h = 4 + ((i + k) % 3) * 3; R(p, 6 + i * 2, 24, 2, h, i % 2 ? c.robeD : c.robe); }
    R(p, 9, 7, 6, 6, '#081315'); G(p, 10, 9, c.glow); G(p, 13, 9, c.glow); G(p, 11, 11, '#7fe0d0'); G(p, 12, 11, '#7fe0d0');
    if (arms === 'reach') { R(p, 1, 12, 6, 2, c.robe); R(p, 17, 12, 6, 2, c.robe); G(p, 0, 12, c.glow); G(p, 23, 12, c.glow); }
    else { R(p, 4, 13, 3, 8, c.robeD); R(p, 17, 13, 3, 8, c.robeD); G(p, 4, 21, c.glow); G(p, 19, 21, c.glow); }
  };
  return atlas(24, 36, [p => body(p, 0, ''), p => body(p, 1, ''), p => body(p, 2, 'reach'), p => body(p, 0, 'reach'), p => body(p, 1, '')]);
}
export function bossAtlas() {
  const c = { gown: '#7c0f22', gownD: '#4f0716', gownL: '#a31a32', skin: '#f0e6ee', hair: '#120a10', eye: '#ff2040', thorn: '#2a1a1c', gold: '#d6a845' };
  const body = (p, arm, k) => {
    R(p, 12, 20, 16, 24, c.gown); R(p, 9, 34, 22, 12, c.gown); R(p, 6, 44, 28, 14, c.gown);
    for (let i = 0; i < 7; i++) R(p, 7 + i * 4, 46, 1, 12, c.gownD);
    R(p, 18, 20, 4, 14, c.gownL); R(p, 13, 24, 14, 2, c.gold);
    // blood wings
    const wy = k ? 1 : 0;
    for (let i = 0; i < 6; i++) { R(p, 1 + i, 8 + i * 2 + wy, 2, 14 - i, c.gownD); R(p, 37 - i, 8 + i * 2 + wy, 2, 14 - i, c.gownD); }
    if (arm === 'raise') {
      R(p, 27, 8, 3, 14, c.gown); R(p, 10, 8, 3, 14, c.gown); R(p, 27, 5, 3, 3, c.skin); R(p, 10, 5, 3, 3, c.skin);
      for (let i = 0; i < 4; i++) { G(p, 17 + i, 1, '#ff2a4a'); G(p, 17 + i, 2, '#ff8090'); }
    } else if (arm === 'cast') {
      R(p, 28, 22, 8, 3, c.gown); R(p, 36, 21, 3, 4, c.skin); G(p, 39, 20, '#ff2a4a'); G(p, 39, 23, '#ff2a4a');
      R(p, 8, 22, 4, 14, c.gown); R(p, 8, 36, 3, 3, c.skin);
    } else { R(p, 8, 22, 4, 14, c.gown); R(p, 28, 22, 4, 14, c.gown); R(p, 8, 36, 3, 3, c.skin); R(p, 29, 36, 3, 3, c.skin); }
    R(p, 15, 8, 10, 12, c.skin); R(p, 14, 6, 12, 4, c.hair); R(p, 13, 9, 2, 16, c.hair); R(p, 25, 9, 2, 16, c.hair);
    G(p, 17, 13, c.eye); G(p, 18, 13, c.eye); G(p, 22, 13, c.eye); G(p, 23, 13, c.eye);
    R(p, 18, 16, 4, 1, '#5a0a16'); D(p, 18, 17, '#fff'); D(p, 21, 17, '#fff');
    for (let i = 0; i < 6; i++) { D(p, 14 + i * 2, 4 - (i % 2), c.thorn); D(p, 14 + i * 2, 5, c.thorn); }
    G(p, 20, 3, '#ff3a5a');
  };
  return atlas(40, 60, [p => body(p, '', 0), p => body(p, '', 1), p => body(p, 'raise', 0), p => body(p, 'cast', 1), p => body(p, '', 0)]);
}

// ---- small things ------------------------------------------------------------
export function glowTexCanvas(size, inner, outer) {
  const c = canvas(size, size), g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, inner); gr.addColorStop(0.35, outer); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return c;
}
export function heartImg(fill) {
  // fill: 0 empty, 1 half, 2 full -> dataURL 9x8 heart
  const shape = ['.xx...xx.', 'xoox.xoox', 'xooooooox', 'xooooooox', '.xooooox.', '..xooox..', '...xox...', '....x....'];
  const c = canvas(9, 8), g = c.getContext('2d');
  for (let y = 0; y < 8; y++) for (let x = 0; x < 9; x++) {
    const ch = shape[y][x];
    if (ch === 'x') { g.fillStyle = '#140a10'; g.fillRect(x, y, 1, 1); }
    else if (ch === 'o') {
      const on = fill === 2 || (fill === 1 && x < 5);
      g.fillStyle = on ? (y < 3 && x < 4 ? '#ff8a9a' : '#e8203f') : '#3a2430';
      g.fillRect(x, y, 1, 1);
    }
  }
  return c.toDataURL();
}
// First-person revolver + hand for the HUD
export function gunCanvas() {
  const p = P(48, 40);
  const m = '#8d96a8', md = '#5c6474', wood = '#6b3f24', skin = '#e2b48a', sleeve = '#6e4a2c';
  R(p, 26, 26, 22, 14, sleeve); R(p, 22, 22, 10, 10, skin); R(p, 20, 24, 4, 6, skin);
  R(p, 24, 14, 8, 12, wood); R(p, 25, 15, 2, 9, '#8a5634');
  R(p, 8, 8, 22, 6, m); R(p, 6, 9, 4, 4, md); R(p, 20, 6, 10, 10, md); R(p, 21, 8, 8, 2, m);
  R(p, 30, 7, 4, 5, md); R(p, 4, 7, 2, 2, m); R(p, 24, 16, 4, 2, md); D(p, 25, 18, md);
  const c = canvas(48, 40), g = canvas(48, 40);
  bake(p, c.getContext('2d'), g.getContext('2d'), 0, new Uint8Array(48 * 40), 48);
  return c;
}
export function runeHandCanvas() {
  const p = P(40, 40);
  const skin = '#e2b48a', sleeve = '#6e4a2c', rune = '#6ff7ff';
  R(p, 0, 24, 18, 16, sleeve); R(p, 10, 12, 14, 14, skin); R(p, 12, 4, 3, 9, skin); R(p, 16, 2, 3, 10, skin); R(p, 20, 4, 3, 9, skin); R(p, 24, 10, 3, 8, skin);
  for (let i = 0; i < 14; i++) G(p, 10 + i, 23, rune);
  G(p, 16, 16, rune); G(p, 17, 15, rune); G(p, 18, 16, rune); G(p, 17, 17, rune);
  const c = canvas(40, 40), g = canvas(40, 40);
  bake(p, c.getContext('2d'), g.getContext('2d'), 0, new Uint8Array(40 * 40), 40);
  return c;
}

// ---- Act II townsfolk ---------------------------------------------------------
export function nunAtlas() {
  const c = { habit: '#1c1a24', habitL: '#2c2836', coif: '#e8e4dc', skin: '#e6c2a4', boot: '#121016' };
  const f = (p, k) => {
    R(p, 7, 12, 10, 18, c.habit); R(p, 6, 22, 12, 9, c.habit); R(p, 5, 28, 14, 3, c.habit); R(p, 8, 31, 3, 2, c.boot); R(p, 13, 31, 3, 2, c.boot);
    R(p, 8, 12, 8, 3, c.coif); R(p, 10, 15, 4, 1, c.coif);
    R(p, 4, 14, 3, 9, c.habitL); R(p, 17, 14, 3, 9, c.habitL); R(p, 8, 20 - k, 3, 2, c.skin); R(p, 13, 20 - k, 3, 2, c.skin); // hands clasped
    R(p, 7, 2, 10, 4, c.habit); R(p, 6, 5, 12, 8, c.habit); R(p, 8, 4, 8, 8, c.coif);
    R(p, 9, 5, 6, 6, c.skin); D(p, 10, 7, '#1a1218'); D(p, 13, 7, '#1a1218'); R(p, 11, 9, 2, 1, '#a0605a');
  };
  return atlas(24, 36, [p => f(p, 0), p => f(p, 1)]);
}
export function ferrymanAtlas() {
  const c = { coat: '#c8a030', coatD: '#8a6a1c', skin: '#d8a888', beard: '#b8b4ac', pants: '#2a3040', boot: '#1c1610' };
  const f = (p, k) => {
    legs(p, 0, c.pants, c.boot, 9, 13, 29, 5);
    R(p, 6, 13, 12, 15, c.coat); R(p, 11, 13, 2, 15, c.coatD); R(p, 4, 14, 2, 9, c.coat); R(p, 18, 14, 2, 9, c.coat);
    R(p, 4, 23, 2, 2, c.skin); R(p, 18, 23 - k, 2, 2, c.skin); R(p, 19, 8 - k, 1, 16, '#5a4028'); G(p, 19, 7 - k, '#ffd070'); // pole lantern
    R(p, 8, 6, 8, 6, c.skin); R(p, 8, 10, 8, 4, c.beard); D(p, 10, 8, '#141014'); D(p, 13, 8, '#141014');
    R(p, 6, 3, 12, 3, c.coat); R(p, 5, 6, 14, 1, c.coatD); // sou'wester
  };
  return atlas(24, 36, [p => f(p, 0), p => f(p, 1)]);
}
