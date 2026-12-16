// Builds the night-city district: buildings with pixel facades, streets, props,
// lamps, encounter cover, the blood ward, the thorn alley and the plaza.
import * as THREE from '../vendor/three.module.js';
import { canvas, glowTexCanvas } from './sprites.js';

const PPM = 8; // facade pixels per metre
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function tex(c, rep) {
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}
function shade(hex, m) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * m) | 0, g = Math.min(255, ((n >> 8) & 255) * m) | 0, b = Math.min(255, (n & 255) * m) | 0;
  return `rgb(${r},${g},${b})`;
}
function noiseFill(g, w, h, base, amt, r, size = 1) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < w * h * 0.25 / size; i++) {
    g.fillStyle = shade(base, 1 + (r() - 0.5) * amt);
    g.fillRect((r() * w) | 0, (r() * h) | 0, size, size);
  }
}

const STYLES = {
  brick: { base: '#6f3a31', mortar: '#4a2722', trim: '#3d2a28' },
  brown: { base: '#5a4434', mortar: '#3e2f25', trim: '#2f241d' },
  stone: { base: '#5b5d68', mortar: '#44454f', trim: '#33343d' },
  plaster: { base: '#4b6563', mortar: '#3a4f4d', trim: '#2a3838' },
  cream: { base: '#7d7159', mortar: '#5d5442', trim: '#463f31' },
};
const NEON = ['#ff4fa3', '#43f2ff', '#8cff5a', '#ffb43c', '#b06bff'];

// Hand-drawn tiles (assets/tiles), handed in by main.js; null = paint everything in code.
let TILES = null, EX = {};
// a hand-drawn prop face composited over a solid fill, so box sides stay opaque
function propFace(name, fill) {
  const img = EX['prop:' + name]; if (!img) return null;
  const c = canvas(img.width, img.height), g = c.getContext('2d');
  g.fillStyle = fill; g.fillRect(0, 0, img.width, img.height); g.drawImage(img, 0, 0);
  return tex(c);
}
const exTex = (name, rep) => EX[name] ? tex(EX[name], rep) : null;
const tintCache = {};
const TINT = { brick: null, brown: '#c4a488', stone: null, plaster: '#9cc4bc', cream: '#e8d8b0' };
function tile(name, tint) {
  const key = name + (tint || '');
  if (tintCache[key]) return tintCache[key];
  const src = TILES[name], c = canvas(src.width, src.height), g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  if (tint) { g.globalCompositeOperation = 'multiply'; g.fillStyle = tint; g.fillRect(0, 0, src.width, src.height); g.globalCompositeOperation = 'destination-in'; g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-over'; }
  return (tintCache[key] = c);
}
function facadeTiles(len, h, style, shop, seed) {
  const r = rng(seed), W = Math.max(8, Math.round(len * PPM)), H = Math.round(h * PPM);
  const c = canvas(W, H), e = canvas(W, H), g = c.getContext('2d'), ge = e.getContext('2d');
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  const brickish = style === 'brick' || style === 'brown', tint = TINT[style], s = STYLES[style];
  g.save(); g.translate(0, H % 32); g.fillStyle = g.createPattern(tile(brickish ? 'brick' : 'stone', tint), 'repeat'); g.fillRect(0, -32, W, H + 32); g.restore();
  const floors = Math.floor(h / 4), cols = Math.floor(W / 32), bays = Math.max(1, Math.min(cols, Math.floor(len / 4))), off = Math.floor((cols - bays) / 2) * 32;
  for (let f = 0; f < floors; f++) {
    const y0 = H - (f + 1) * 32;
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y0, W, 1);
    for (let b = 0; b < bays; b++) {
      const x = off + b * 32, k = r();
      if (f === 0 && shop) {
        if (b % 3 === 1 && bays > 2) { // door
          g.fillStyle = '#20160f'; g.fillRect(x + 11, y0 + 10, 10, 22); g.fillStyle = '#ffdd88'; g.fillRect(x + 13, y0 + 12, 6, 6);
          ge.fillStyle = '#b08a40'; ge.fillRect(x + 13, y0 + 12, 6, 6);
        } else { g.drawImage(TILES.shop, x, y0); ge.drawImage(TILES['shop-glow'], x, y0); }
        continue;
      }
      if (brickish) {
        const name = k < 0.34 ? 'brick-lit' : k < 0.86 ? 'brick-dark' : 'brick-boarded';
        g.drawImage(tile(name, tint), x, y0);
        if (name === 'brick-lit') ge.drawImage(TILES['brick-lit-glow'], x, y0);
      } else if (TILES['plaster-lit']) {
        const name = f === 0 && k > 0.8 ? 'grime' : k < 0.34 ? 'plaster-lit' : 'plaster-dark';
        g.drawImage(tile(name, tint), x, y0);
        if (name === 'plaster-lit' && TILES['plaster-lit-glow']) ge.drawImage(TILES['plaster-lit-glow'], x, y0);
      } else {
        const wx = x + 10, wy = y0 + 9;
        g.fillStyle = s.trim; g.fillRect(wx - 1, wy - 1, 14, 17); g.fillRect(wx - 2, wy + 15, 16, 2);
        if (k < 0.34) { const col = '#ffcf6b'; g.fillStyle = col; g.fillRect(wx, wy, 12, 14); ge.fillStyle = col; ge.fillRect(wx, wy, 12, 14); }
        else { g.fillStyle = '#172033'; g.fillRect(wx, wy, 12, 14); g.fillStyle = '#2c3d5c'; g.fillRect(wx + 1, wy + 1, 2, 5); }
        g.fillStyle = s.trim; g.fillRect(wx + 5, wy, 1, 14); g.fillRect(wx, wy + 6, 12, 1);
      }
    }
  }
  if (r() < 0.4 && floors > 1 && len > 8) { // fire escape
    const fx = off + Math.round(r() * Math.max(0, bays - 1)) * 32 + 4;
    g.fillStyle = '#16161c';
    for (let f = 1; f < floors; f++) { const y = H - f * 32 - 2; g.fillRect(fx, y, 24, 2); for (let i = 0; i < 24; i += 3) g.fillRect(fx + i, y - 6, 1, 6); g.fillRect(fx, y - 7, 24, 1); }
  }
  if (shop) { // neon sign strip
    const neon = NEON[(r() * NEON.length) | 0], y0 = H - 32, sx = Math.round(r() * Math.max(1, W - 40)) + 4, sw = Math.min(W - 8, 18 + ((r() * 18) | 0));
    g.fillStyle = '#100c14'; g.fillRect(sx - 2, y0 - 5, sw + 4, 5);
    for (let i = 0; i < sw; i++) if (r() < 0.75) { g.fillStyle = neon; g.fillRect(sx + i, y0 - 4, 1, 2); ge.fillStyle = neon; ge.fillRect(sx + i, y0 - 4, 1, 3); }
  }
  g.fillStyle = s.trim; g.fillRect(0, 0, W, 3); g.fillStyle = shade(s.base, 1.25); g.fillRect(0, 3, W, 1);
  return [c, e];
}
// One facade canvas (and matching emissive canvas) for a wall of len x h metres.
function facade(len, h, style, shop, seed) {
  if (TILES) return facadeTiles(len, h, style, shop, seed);
  const r = rng(seed), W = Math.max(8, Math.round(len * PPM)), H = Math.round(h * PPM);
  const c = canvas(W, H), e = canvas(W, H), g = c.getContext('2d'), ge = e.getContext('2d');
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  const s = STYLES[style];
  // bricks
  g.fillStyle = s.mortar; g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 3) for (let x = -((y / 3) % 2) * 3; x < W; x += 6) {
    g.fillStyle = shade(s.base, 0.85 + r() * 0.3); g.fillRect(x, y, 5, 2);
  }
  // grime streaks
  for (let i = 0; i < W / 6; i++) { g.fillStyle = 'rgba(10,8,12,0.18)'; g.fillRect((r() * W) | 0, (r() * H) | 0, 1, 4 + r() * 18); }
  const floors = Math.floor(h / 4), bays = Math.max(1, Math.floor(len / 4));
  const bw = W / bays;
  for (let f = 0; f < floors; f++) {
    const y0 = H - (f + 1) * 32;
    g.fillStyle = s.trim; g.fillRect(0, y0 + 31, W, 1);
    if (f === 0 && shop) continue;
    for (let b = 0; b < bays; b++) {
      const wx = Math.round(b * bw + bw / 2 - 6), wy = y0 + 9;
      g.fillStyle = s.trim; g.fillRect(wx - 1, wy - 1, 14, 17); g.fillRect(wx - 2, wy + 15, 16, 2);
      const k = r();
      if (k < 0.32) { // lit
        const col = r() < 0.7 ? '#ffcf6b' : '#ffe9b0';
        g.fillStyle = col; g.fillRect(wx, wy, 12, 14); ge.fillStyle = col; ge.fillRect(wx, wy, 12, 14);
        g.fillStyle = '#c44a3a'; g.fillRect(wx, wy, 3, 14); ge.fillStyle = '#8a3020'; ge.fillRect(wx, wy, 3, 14);
        if (r() < 0.4) { g.fillStyle = '#2a1a1a'; g.fillRect(wx + 5, wy + 5, 3, 9); ge.fillStyle = '#000'; ge.fillRect(wx + 5, wy + 5, 3, 9); }
      } else if (k < 0.85) {
        g.fillStyle = '#172033'; g.fillRect(wx, wy, 12, 14);
        g.fillStyle = '#2c3d5c'; g.fillRect(wx + 1, wy + 1, 2, 5); g.fillRect(wx + 3, wy + 1, 1, 2);
      } else if (k < 0.93) {
        g.fillStyle = '#6b4c2e'; g.fillRect(wx, wy, 12, 14);
        g.fillStyle = '#4a321e'; for (let i = 0; i < 4; i++) g.fillRect(wx, wy + i * 4, 12, 1);
      } else {
        g.fillStyle = '#0c0f16'; g.fillRect(wx, wy, 12, 14);
        g.fillStyle = '#2c3d5c'; g.fillRect(wx, wy, 4, 3); g.fillRect(wx + 8, wy + 10, 4, 4);
      }
      g.fillStyle = s.trim; g.fillRect(wx + 5, wy, 1, 14); g.fillRect(wx, wy + 6, 12, 1);
    }
  }
  // fire escape
  if (r() < 0.45 && floors > 1 && len > 8) {
    const fx = Math.round(r() * (W - 30)) + 4;
    g.fillStyle = '#1c1c22';
    for (let f = 1; f < floors; f++) { const y = H - f * 32 - 2; g.fillRect(fx, y, 24, 2); for (let i = 0; i < 24; i += 3) g.fillRect(fx + i, y - 6, 1, 6); g.fillRect(fx, y - 7, 24, 1); }
    for (let y = H - 32; y > H - floors * 32 + 8; y -= 3) g.fillRect(fx + 18, y, 4, 1);
  }
  if (shop) {
    const y0 = H - 32, neon = NEON[(r() * NEON.length) | 0], tint = ['#3a6b7a', '#7a5a3a', '#5a3a6b', '#3a7a52'][(r() * 4) | 0];
    for (let b = 0; b < bays; b++) {
      const x0 = Math.round(b * bw) + 2, wdt = Math.round(bw) - 4;
      if (b % 3 === 1 || bays === 1) { // door
        const dx = x0 + (wdt >> 1) - 5;
        g.fillStyle = '#20160f'; g.fillRect(dx, y0 + 10, 10, 22); g.fillStyle = '#ffdd88'; g.fillRect(dx + 2, y0 + 12, 6, 6);
        ge.fillStyle = '#b08a40'; ge.fillRect(dx + 2, y0 + 12, 6, 6);
      } else { // shop window
        g.fillStyle = '#1b1712'; g.fillRect(x0, y0 + 11, wdt, 17);
        g.fillStyle = tint; g.fillRect(x0 + 1, y0 + 12, wdt - 2, 15);
        ge.fillStyle = shade(tint, 0.8); ge.fillRect(x0 + 1, y0 + 12, wdt - 2, 15);
        g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x0 + 3, y0 + 13, 2, 8);
        g.fillStyle = '#2a2420'; for (let i = 0; i < wdt - 6; i += 5) g.fillRect(x0 + 3 + i, y0 + 21, 3, 6);
      }
    }
    // awning
    const aw = ['#8a2430', '#24508a', '#2f7a3c', '#8a6a24'][(r() * 4) | 0];
    for (let x = 0; x < W; x++) { g.fillStyle = (x >> 2) % 2 ? aw : '#d8d2c2'; g.fillRect(x, y0 + 5, 1, 4); }
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y0 + 9, W, 2);
    // neon sign bars
    const sx = Math.round(r() * Math.max(1, W - 40)) + 4, sw = Math.min(W - 8, 18 + ((r() * 18) | 0));
    g.fillStyle = '#100c14'; g.fillRect(sx - 2, y0, sw + 4, 5);
    for (let i = 0; i < sw; i++) if (r() < 0.75) { g.fillStyle = neon; g.fillRect(sx + i, y0 + 1 + ((r() * 2) | 0), 1, 2); ge.fillStyle = neon; ge.fillRect(sx + i, y0 + 1, 1, 3); }
  }
  // roof parapet
  g.fillStyle = s.trim; g.fillRect(0, 0, W, 3); g.fillStyle = shade(s.base, 1.25); g.fillRect(0, 3, W, 1);
  return [c, e];
}

function churchFacade() {
  const W = 160, H = 120, c = canvas(W, H), e = canvas(W, H), g = c.getContext('2d'), ge = e.getContext('2d');
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  const r = rng(77);
  g.fillStyle = '#3d3b46'; g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 4) for (let x = -((y / 4) % 2) * 4; x < W; x += 8) { g.fillStyle = shade('#585664', 0.8 + r() * 0.35); g.fillRect(x, y, 7, 3); }
  // doors
  g.fillStyle = '#2a2028'; g.fillRect(64, 72, 32, 48); g.beginPath(); g.arc(80, 72, 16, Math.PI, 0); g.fill();
  g.fillStyle = '#4a1c1c'; g.fillRect(67, 74, 12, 46); g.fillRect(81, 74, 12, 46);
  ge.fillStyle = '#300'; ge.fillRect(79, 74, 2, 46);
  // rose window
  const cx = 80, cy = 36;
  for (let a = 0; a < 16; a++) {
    const col = ['#ff3048', '#ffb43c', '#43a0ff', '#b06bff'][a % 4];
    g.fillStyle = col; ge.fillStyle = col;
    g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, 18, a * Math.PI / 8, (a + 1) * Math.PI / 8); g.fill();
    ge.beginPath(); ge.moveTo(cx, cy); ge.arc(cx, cy, 18, a * Math.PI / 8, (a + 1) * Math.PI / 8); ge.fill();
  }
  g.strokeStyle = '#1c1a22'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 18, 0, 7); g.stroke();
  for (let a = 0; a < 8; a++) { g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a * 0.785) * 18, cy + Math.sin(a * 0.785) * 18); g.stroke(); }
  // tall windows
  for (const x of [24, 124]) {
    g.fillStyle = '#ff6a3c'; g.fillRect(x, 30, 12, 44); ge.fillStyle = '#a03020'; ge.fillRect(x, 30, 12, 44);
    g.fillStyle = '#1c1a22'; g.fillRect(x + 5, 30, 2, 44); g.fillRect(x, 50, 12, 2);
  }
  // balconies
  g.fillStyle = '#26242c'; g.fillRect(14, 74, 34, 4); g.fillRect(112, 74, 34, 4);
  g.fillStyle = '#1c1a22'; for (let x = 14; x < 48; x += 3) g.fillRect(x, 68, 1, 6); for (let x = 112; x < 146; x += 3) g.fillRect(x, 68, 1, 6);
  // blood seeping
  for (let i = 0; i < 18; i++) { g.fillStyle = '#5a0a16'; g.fillRect((r() * W) | 0, (r() * 40) | 0, 1, 10 + r() * 50); }
  return [c, e];
}

function groundTex(kind) {
  const alias = { roof: 'slate' }[kind] || kind;
  if (TILES && TILES[alias]) return TILES[alias];
  const r = rng(kind.length * 99), c = canvas(32, 32), g = c.getContext('2d');
  if (kind === 'asphalt') {
    noiseFill(g, 32, 32, '#24232b', 0.35, r);
    for (let i = 0; i < 3; i++) { g.fillStyle = '#1a1920'; g.fillRect((r() * 32) | 0, (r() * 32) | 0, 1 + r() * 6, 1); }
  } else if (kind === 'sidewalk') {
    noiseFill(g, 32, 32, '#4a4a52', 0.2, r);
    g.fillStyle = '#35353d'; g.fillRect(0, 0, 32, 1); g.fillRect(0, 16, 32, 1); g.fillRect(0, 0, 1, 32); g.fillRect(16, 0, 1, 32);
  } else if (kind === 'cobble') {
    g.fillStyle = '#25232a'; g.fillRect(0, 0, 32, 32);
    for (let y = 0; y < 32; y += 4) for (let x = (y % 8 ? 2 : 0); x < 32; x += 4) { g.fillStyle = shade('#4a4552', 0.75 + r() * 0.5); g.fillRect(x, y, 3, 3); }
  } else if (kind === 'roof') {
    noiseFill(g, 32, 32, '#1d1c22', 0.4, r);
    g.fillStyle = '#2a2930'; g.fillRect(4, 4, 6, 4);
  }
  return c;
}

function simpleTex(w, h, fn) { const c = canvas(w, h); fn(c.getContext('2d'), w, h); return tex(c); }

export function buildWorld(scene, tiles, extra) {
  TILES = tiles || null; EX = extra || {};
  const W = { colliders: [], solids: [], buildings: [], lamps: [], anim: [], props: {} };
  const lamb = (o) => new THREE.MeshLambertMaterial(o);

  // ---- ground -------------------------------------------------------------
  const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), lamb({ map: tex(groundTex('asphalt'), [60, 60]) }));
  asphalt.rotation.x = -Math.PI / 2; scene.add(asphalt); W.ground = asphalt; W.solids.push(asphalt);
  const swTex = groundTex('sidewalk'), cobTex = groundTex('cobble');
  function slab(x0, x1, z0, z1, t, y = 0.08) {
    const w = x1 - x0, d = z1 - z0;
    const tm = t === EX.cobble ? 2.2 : 4; // the hand-drawn cobbles are big stones: tile them tighter
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, y, d), lamb({ map: tex(t, [w / (tm * t.width / t.height), d / tm]) }));
    m.position.set((x0 + x1) / 2, y / 2, (z0 + z1) / 2); scene.add(m); W.solids.push(m);
  }
  for (const s of [-1, 1]) {
    slab(s < 0 ? -9 : 6, s < 0 ? -6 : 9, 9, 52, swTex); slab(s < 0 ? -9 : 6, s < 0 ? -6 : 9, -34, -9, swTex);
    slab(s < 0 ? -60 : 9, s < 0 ? -9 : 60, 6, 9, swTex); slab(s < 0 ? -60 : 9, s < 0 ? -9 : 60, -9, -6, swTex);
    slab(s < 0 ? -9 : 6, s < 0 ? -6 : 9, 6, 9, swTex); slab(s < 0 ? -9 : 6, s < 0 ? -6 : 9, -9, -6, swTex);
  }
  slab(9, 34, 17, 21, cobTex, 0.06);
  slab(-20, 20, -74, -34, cobTex, 0.06);
  // lane paint
  const paint = lamb({ color: 0xc9a83a });
  const white = lamb({ color: 0xb8b8c0 });
  const dash = (x, z, alongX, m = paint, len = 2) => { const d = new THREE.Mesh(new THREE.PlaneGeometry(alongX ? len : 0.18, alongX ? 0.18 : len), m); d.rotation.x = -Math.PI / 2; d.position.set(x, 0.01, z); scene.add(d); };
  for (let z = 12; z < 50; z += 4) dash(0, z, false);
  for (let z = -12; z > -32; z -= 4) dash(0, z, false);
  for (let x = 12; x < 54; x += 4) { dash(x, 0, true); dash(-x, 0, true); }
  for (let i = -5; i <= 5; i += 1.2) { dash(i, 7.5, false, white, 2.2); dash(i, -7.5, false, white, 2.2); dash(7.5, i, true, white, 2.2); dash(-7.5, i, true, white, 2.2); }
  // puddles (shiny)
  const pud = new THREE.MeshPhongMaterial({ color: 0x0c0e18, specular: 0x8899cc, shininess: 90, transparent: true, opacity: 0.85 });
  const pr = rng(5);
  for (let i = 0; i < 22; i++) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.6 + pr() * 1.2, 7), pud);
    m.rotation.x = -Math.PI / 2; m.scale.set(1.6, 1, 1);
    const onMain = pr() < 0.5;
    m.position.set(onMain ? (pr() - 0.5) * 10 : (pr() - 0.5) * 100, 0.02, onMain ? 50 - pr() * 80 : (pr() - 0.5) * 10);
    scene.add(m);
  }

  // flat hand-drawn cut-outs standing in the world (wharf props); h = height in metres
  function cutout(name, x, z, h, rotY = 0, solid = 0) {
    const img = EX['prop:' + name]; if (!img) return null;
    const w = h * img.width / img.height, glow = EX['prop:' + name + '-glow'];
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tex(img), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide,
      emissive: glow ? 0xffffff : 0x000000, emissiveMap: glow ? tex(glow) : null }));
    m.position.set(x, h / 2, z); m.rotation.y = rotY; scene.add(m);
    if (solid) { const hx = rotY ? solid : w / 2, hz = rotY ? w / 2 : solid; W.colliders.push({ x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, h }); }
    return m;
  }
  // hand-drawn water where we have it, flat dark water where we don't
  function waterMat(rep, color) {
    const t = exTex('water', rep);
    return t ? new THREE.MeshPhongMaterial({ map: t, color: 0x9aa8c0, specular: 0x6688cc, shininess: 80, emissive: 0x000000 }) : new THREE.MeshPhongMaterial({ color, specular: 0x6688bb, shininess: 70 });
  }
  // ---- buildings ----------------------------------------------------------
  const roofMat = lamb({ map: tex(groundTex('roof'), [4, 4]) });
  let seed = 1;
  function building(x0, x1, z0, z1, h, style, shop) {
    const w = x1 - x0, d = z1 - z0;
    const [fx, ex] = facade(w, h, style, shop, seed++), [fz, ez] = facade(d, h, style, shop, seed++);
    const mx = lamb({ map: tex(fx), emissiveMap: tex(ex), emissive: 0xffffff, transparent: true });
    const mz = lamb({ map: tex(fz), emissiveMap: tex(ez), emissive: 0xffffff, transparent: true });
    const rm = roofMat.clone(); rm.transparent = true;
    const mats = [mz, mz, rm, rm, mx, mx];
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats);
    m.position.set((x0 + x1) / 2, h / 2, (z0 + z1) / 2); scene.add(m);
    m.userData = { box: [x0, x1, z0, z1], h, fade: 1 };
    W.buildings.push(m); W.solids.push(m); W.colliders.push({ x0, x1, z0, z1, h });
    // rooftop clutter (water tank / vents)
    if (w > 10 && d > 10 && seed % 3 === 0) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 2.2, 8), lamb({ color: 0x4a3a2c }));
      t.position.set(x0 + w * 0.6, h + 2.4, z0 + d * 0.5); scene.add(t);
      const legs = new THREE.Mesh(new THREE.BoxGeometry(2, 1.3, 2), lamb({ color: 0x1c1a1e })); legs.position.set(t.position.x, h + 0.65, t.position.z); scene.add(legs);
    }
    return m;
  }
  const B = [
    // south-west (The Narrows alley runs x -40..-37, then west along z 58..62)
    [-21, -9, 9, 22, 10, 'brick', 1], [-21, -9, 22, 36, 16, 'stone', 1], [-21, -9, 36, 52, 9, 'plaster', 1],
    [-34, -21, 9, 24, 13, 'brown', 1], [-37, -34, 9, 24, 9, 'brick', 0], [-46, -40, 9, 24, 8, 'brick', 1], [-60, -46, 9, 24, 14, 'stone', 0],
    [-37, -21, 24, 58, 8, 'brown', 1], [-60, -40, 24, 58, 9, 'cream', 1], [-37, -21, 58, 62, 8, 'stone', 0],
    [-82, -60, 24, 58, 9, 'brick', 1], [-82, -21, 62, 76, 8, 'stone', 1],
    // Tanner's Yard walls (yard x -104..-82, z 28..74)
    [-114, -104, 18, 86, 9, 'brown', 1], [-104, -82, 16, 28, 7, 'brick', 1], [-104, -82, 74, 86, 8, 'stone', 0], [-82, -60, 16, 24, 8, 'cream', 0],
    // north-west
    [-21, -9, -22, -9, 12, 'stone', 1], [-21, -9, -34, -22, 18, 'brick', 0], [-34, -21, -22, -9, 9, 'plaster', 1],
    [-47, -34, -22, -9, 15, 'brick', 1], [-60, -47, -22, -9, 10, 'brown', 1], [-60, -21, -40, -22, 8, 'cream', 0],
    // south-east
    [9, 21, 9, 17, 9, 'brown', 1], [21, 34, 9, 17, 12, 'brick', 0], [9, 21, 21, 34, 14, 'brick', 1], [9, 21, 34, 52, 10, 'stone', 1],
    [21, 34, 21, 40, 8, 'plaster', 0], [34, 48, 9, 24, 11, 'stone', 1], [48, 60, 9, 22, 9, 'brick', 1], [21, 60, 24, 52, 7, 'cream', 0],
    // north-east (Canal Walk alley x 47..50 with the canal at x 50..54, then east along z -74..-70)
    [9, 21, -22, -9, 11, 'plaster', 1], [9, 21, -34, -22, 15, 'stone', 0], [21, 34, -22, -9, 17, 'brown', 1],
    [34, 47, -22, -9, 8, 'brick', 1], [21, 47, -40, -22, 8, 'cream', 0], [40, 47, -70, -40, 9, 'brick', 1],
    [54, 64, -22, -9, 13, 'stone', 1], [54, 64, -52, -22, 10, 'plaster', 1], [54, 64, -70, -52, 8, 'brick', 1],
    [40, 64, -92, -74, 9, 'stone', 1],
    // Old Ironworks yard walls (yard x 64..96, z -92..-52) + foundry vault (x 96..104, z -76..-68)
    [64, 96, -104, -92, 12, 'brick', 1], [64, 96, -52, -40, 10, 'stone', 1], [96, 108, -104, -76, 11, 'brick', 0], [96, 108, -68, -40, 11, 'brick', 0],
    [104, 114, -80, -64, 9, 'stone', 0],
    // plaza walls + ends
    [-40, -20, -84, -34, 11, 'stone', 0], [20, 40, -84, -34, 12, 'brick', 0], [-20, -10, -86, -74, 10, 'brown', 0], [10, 20, -86, -74, 10, 'brown', 0],
    [-9, 9, 53, 62, 9, 'brick', 1], [60, 72, -30, 30, 10, 'stone', 0], [-72, -60, -30, 16, 10, 'brick', 0],
  ];
  B.forEach(b => building(...b));
  // church
  {
    const [cf, ce] = churchFacade();
    const side = lamb({ color: 0x3d3b46 });
    const art = EX['world:church'];
    const front = art ? side : lamb({ map: tex(cf), emissiveMap: tex(ce), emissive: 0xffffff });
    if (art) { // hand-drawn front, spires rising above the box
      const cw = 22, chh = cw * art.height / art.width;
      const fm = new THREE.MeshLambertMaterial({ map: tex(art), transparent: true, alphaTest: 0.5, emissive: 0xffffff, emissiveMap: EX['world:church-glow'] ? tex(EX['world:church-glow']) : null });
      if (!EX['world:church-glow']) fm.emissive.setHex(0x000000);
      const fp = new THREE.Mesh(new THREE.PlaneGeometry(cw, chh), fm); fp.position.set(0, chh / 2 - 0.05, -71.9); scene.add(fp);
    }
    const ch = new THREE.Mesh(new THREE.BoxGeometry(20, 15, 14), [side, side, side, side, front, side]);
    ch.position.set(0, 7.5, -79); scene.add(ch); W.solids.push(ch); W.colliders.push({ x0: -10, x1: 10, z0: -86, z1: -72, h: 15 });
    const st = new THREE.Mesh(new THREE.BoxGeometry(6, 14, 6), lamb({ color: 0x35333d })); st.position.set(0, 22, -80); scene.add(st);
    const sp = new THREE.Mesh(new THREE.ConeGeometry(4.4, 9, 4), lamb({ color: 0x24222a })); sp.position.set(0, 33.5, -80); sp.rotation.y = Math.PI / 4; scene.add(sp);
    const clock = new THREE.Mesh(new THREE.CircleGeometry(1.6, 12), lamb({ color: 0x000000, emissive: 0xd8c890 })); clock.position.set(0, 24, -76.95); scene.add(clock);
    const steps = new THREE.Mesh(new THREE.BoxGeometry(12, 0.6, 2.4), lamb({ color: 0x4a4852 })); steps.position.set(0, 0.3, -70.8); scene.add(steps); W.solids.push(steps);
    if (art) steps.visible = false;
    W.church = ch;
  }

  // ---- lamps ----------------------------------------------------------------
  const glowTex = tex(glowTexCanvas(64, 'rgba(255,230,170,1)', 'rgba(255,170,80,0.35)'));
  W.glowTex = glowTex;
  const postMat = lamb({ color: 0x1a1a20 });
  const headMat = lamb({ color: 0x000000, emissive: 0xffe0a0 });
  function lamp(x, z, dir) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.6, 0.16), postMat); p.position.set(x, 2.3, z); scene.add(p);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(dir[0] ? 1.2 : 0.1, 0.1, dir[1] ? 1.2 : 0.1), postMat);
    arm.position.set(x + dir[0] * 0.6, 4.55, z + dir[1] * 0.6); scene.add(arm);
    const hx = x + dir[0] * 1.15, hz = z + dir[1] * 1.15;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.5), headMat); head.position.set(hx, 4.45, hz); scene.add(head);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }));
    s.position.set(hx, 4.3, hz); s.scale.set(3.2, 3.2, 1); scene.add(s);
    W.lamps.push(new THREE.Vector3(hx, 4.2, hz));
    W.colliders.push({ x0: x - 0.15, x1: x + 0.15, z0: z - 0.15, z1: z + 0.15, h: 4.6, thin: 1 });
  }
  for (const z of [46, 32, 18, -16, -28]) { lamp(-7.6, z, [1, 0]); lamp(7.6, z + 6, [-1, 0]); }
  for (const x of [16, 30, 44]) { lamp(x, -7.6, [0, 1]); lamp(-x, 7.6, [0, -1]); lamp(x + 6, 7.6, [0, -1]); lamp(-x - 6, -7.6, [0, 1]); }
  for (const [x, z] of [[-17, -40], [17, -40], [-17, -64], [17, -64]]) lamp(x, z, [0, 0]);
  lamp(30, 19, [0, 0]);
  for (const z of [18, 32, 46]) lamp(-39.8, z, [1, 0]);
  for (const x of [-50, -66]) lamp(x, 58.2, [0, 1]);
  for (const [x, z] of [[-84, 46], [-102, 64], [-102, 34]]) lamp(x, z, [0, 0]);
  for (const z of [-20, -36, -52, -66]) lamp(47.2, z, [1, 0]);
  lamp(58, -73.8, [0, 1]);
  for (const [x, z] of [[66, -55], [94, -55], [94, -90], [72, -90]]) lamp(x, z, [0, 0]);
  lamp(100, -74, [0, 0]);
  for (const [x, z] of [[-7.6, -7.6], [7.6, 7.6]]) lamp(x, z, [0, 0]);

  // ---- props ----------------------------------------------------------------
  const solidProp = (mesh, x0, x1, z0, z1, h, cover) => {
    scene.add(mesh); W.solids.push(mesh);
    mesh.traverse(o => { if (o.isMesh && o !== mesh) W.solids.push(o); });
    W.colliders.push({ x0, x1, z0, z1, h, cover }); return mesh;
  };
  const glassTex = simpleTex(16, 8, (g) => { g.fillStyle = '#121a2a'; g.fillRect(0, 0, 16, 8); g.fillStyle = '#3a5078'; g.fillRect(1, 1, 3, 2); g.fillRect(9, 1, 2, 2); g.fillStyle = '#0a0a10'; g.fillRect(7, 0, 1, 8); });
  function car(x, z, alongX, color, kind = '') {
    const len = 4.4, wid = 1.8, g = new THREE.Group();
    const side = (kind === 'police' || kind === 'hearse') && EX['prop:' + kind];
    if (side) {
      const t = tex(side), L = kind === 'hearse' ? 5.2 : len, H = L * side.height / side.width;
      const sm = new THREE.MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
      const core = new THREE.Mesh(new THREE.BoxGeometry(alongX ? L * 0.9 : wid * 0.96, H * 0.5, alongX ? wid * 0.96 : L * 0.9), lamb({ color: 0x1c1c22 }));
      core.position.y = H * 0.3; g.add(core);
      for (const sgn of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(L, H), sm);
        if (alongX) { p.position.set(0, H / 2, sgn * wid / 2); } else { p.rotation.y = Math.PI / 2; p.position.set(sgn * wid / 2, H / 2, 0); }
        g.add(p);
      }
      if (kind === 'police') {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(alongX ? 0.3 : 1.2, 0.15, alongX ? 1.2 : 0.3), lamb({ color: 0x000000, emissive: 0xff2030 }));
        bar.position.y = H * 0.95; g.add(bar); W.anim.push({ t: 'police', m: bar });
      }
      const hl = lamb({ color: 0x000000, emissive: 0xfff0c0 });
      for (const b of [-0.6, 0.6]) { const h = new THREE.Mesh(new THREE.BoxGeometry(alongX ? 0.05 : 0.35, 0.18, alongX ? 0.35 : 0.05), hl); h.position.set(alongX ? L * 0.46 : b, 0.75, alongX ? b : L * 0.46); g.add(h); }
      g.position.set(x, 0, z);
      const hx = (alongX ? L : wid) / 2, hz = (alongX ? wid : L) / 2;
      return solidProp(g, x - hx, x + hx, z - hz, z + hz, 1.5, true);
    }
    const bodyTex = simpleTex(32, 8, (c) => {
      c.fillStyle = color; c.fillRect(0, 0, 32, 8); c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(0, 6, 32, 2); c.fillRect(12, 0, 1, 6); c.fillRect(20, 0, 1, 6);
      c.fillStyle = 'rgba(255,255,255,0.2)'; c.fillRect(0, 0, 32, 1);
      if (kind === 'taxi') { for (let i = 0; i < 32; i += 2) { c.fillStyle = (i / 2) % 2 ? '#111' : '#eee'; c.fillRect(i, 3, 2, 1); } }
      if (kind === 'police') { c.fillStyle = '#e8e8ee'; c.fillRect(8, 0, 16, 6); c.fillStyle = '#1a2a6a'; c.fillRect(10, 2, 12, 1); }
    });
    const bm = lamb({ map: bodyTex });
    const body = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len : wid, 0.75, alongX ? wid : len), bm); body.position.y = 0.6; g.add(body);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len * 0.52 : wid * 0.92, 0.55, alongX ? wid * 0.92 : len * 0.52), [lamb({ map: glassTex }), lamb({ map: glassTex }), lamb({ color: color }), lamb({ color: 0x111111 }), lamb({ map: glassTex }), lamb({ map: glassTex })]);
    cab.position.set(alongX ? -0.2 : 0, 1.25, alongX ? 0 : -0.2); g.add(cab);
    const wheelM = lamb({ color: 0x0c0c0e });
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const wh = new THREE.Mesh(new THREE.BoxGeometry(alongX ? 0.7 : 0.25, 0.6, alongX ? 0.25 : 0.7), wheelM);
      wh.position.set(alongX ? a * 1.35 : b * 0.9, 0.3, alongX ? b * 0.9 : a * 1.35); g.add(wh);
    }
    const hl = lamb({ color: 0x000000, emissive: kind === 'wreck' ? 0x000000 : 0xfff0c0 });
    for (const b of [-0.6, 0.6]) { const h = new THREE.Mesh(new THREE.BoxGeometry(alongX ? 0.05 : 0.35, 0.18, alongX ? 0.35 : 0.05), hl); h.position.set(alongX ? len / 2 : b, 0.7, alongX ? b : len / 2); g.add(h); }
    if (kind === 'police') {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(alongX ? 0.3 : 1.2, 0.15, alongX ? 1.2 : 0.3), lamb({ color: 0x000000, emissive: 0xff2030 }));
      bar.position.y = 1.6; g.add(bar); W.anim.push({ t: 'police', m: bar });
    }
    g.position.set(x, 0, z);
    const hx = (alongX ? len : wid) / 2, hz = (alongX ? wid : len) / 2;
    return solidProp(g, x - hx, x + hx, z - hz, z + hz, 1.5, true);
  }
  const dumpTex = simpleTex(16, 8, (c) => { const r = rng(3); noiseFill(c, 16, 8, '#2f5a3a', 0.4, r); c.fillStyle = '#6b4a2a'; for (let i = 0; i < 6; i++) c.fillRect((r() * 16) | 0, (r() * 8) | 0, 2, 1); c.fillStyle = '#1e3a26'; c.fillRect(0, 0, 16, 1); });
  const DF = propFace('dumpster-front', '#141a16'), DS = propFace('dumpster-side', '#141a16');
  function dumpster(x, z, alongX) {
    const w = alongX ? 1.8 : 1.3, d = alongX ? 1.3 : 1.8;
    const g = new THREE.Group();
    if (DF) { // hand-drawn faces: long sides show the front, short sides the side view
      const L = lamb({ map: DF }), S = lamb({ map: DS }), top = lamb({ color: 0x1c1e22 });
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, 1.4, d), alongX ? [S, S, top, top, L, L] : [L, L, top, top, S, S]); b.position.y = 0.7; g.add(b);
    } else {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, 1.25, d), lamb({ map: dumpTex })); b.position.y = 0.66; g.add(b);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.1, d + 0.08), lamb({ color: 0x1a2c20 })); lid.position.y = 1.32; g.add(lid);
    }
    g.position.set(x, 0, z);
    return solidProp(g, x - w / 2, x + w / 2, z - d / 2, z + d / 2, 1.37, true);
  }
  const crateTex = simpleTex(8, 8, (c) => { c.fillStyle = '#7a5530'; c.fillRect(0, 0, 8, 8); c.fillStyle = '#4e341c'; c.fillRect(0, 0, 8, 1); c.fillRect(0, 7, 8, 1); c.fillRect(0, 0, 1, 8); c.fillRect(7, 0, 1, 8); c.fillRect(1, 1, 6, 6); c.fillStyle = '#8f6438'; c.fillRect(2, 2, 4, 4); c.fillStyle = '#4e341c'; for (let i = 1; i < 7; i++) c.fillRect(i, i, 1, 1); });
  const CF = propFace('crate', '#3a2614');
  function crates(x, z, w, d, h = 1.3) {
    const ct = CF || crateTex;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lamb({ map: ct })); m.material.map = ct.clone(); m.material.map.wrapS = m.material.map.wrapT = THREE.RepeatWrapping; m.material.map.repeat.set(Math.max(1, Math.round(Math.max(w, d) / (CF ? 1.1 : 0.7))), Math.max(1, Math.round(h / (CF ? 1.1 : 0.7))));
    m.position.set(x, h / 2, z);
    return solidProp(m, x - w / 2, x + w / 2, z - d / 2, z + d / 2, h, true);
  }
  const fireTex = tex(glowTexCanvas(64, 'rgba(255,240,180,1)', 'rgba(255,110,30,0.6)'));
  W.fireTex = fireTex;
  const BF = propFace('barrel', '#2a1a12'); if (BF) { BF.wrapS = THREE.RepeatWrapping; BF.repeat.x = 2; }
  function barrel(x, z, fire) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.0, 10), BF ? [lamb({ map: BF }), lamb({ color: 0x2a1a12 }), lamb({ color: 0x2a1a12 })] : lamb({ color: 0x5a3a28 })); m.position.set(x, 0.5, z);
    solidProp(m, x - 0.35, x + 0.35, z - 0.35, z + 0.35, 1.0, false);
    const rec = { mesh: m, pos: new THREE.Vector3(x, 0.5, z), col: W.colliders[W.colliders.length - 1], fire: null, lamp: null, alive: true };
    m.userData.barrel = rec; (W.barrels = W.barrels || []).push(rec);
    if (fire) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: fireTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      s.position.set(x, 1.3, z); s.scale.set(1.3, 1.8, 1); scene.add(s); W.anim.push({ t: 'fire', m: s, o: Math.random() * 9 });
      W.lamps.push(new THREE.Vector3(x, 1.6, z)); W.lamps[W.lamps.length - 1].fire = true;
      rec.fire = s; rec.lamp = W.lamps[W.lamps.length - 1];
    }
  }
  const stripeTex = simpleTex(16, 4, (c) => { for (let x = 0; x < 16; x++) { c.fillStyle = ((x >> 1) % 2) ? '#d8d2c2' : '#d8601a'; c.fillRect(x, 0, 1, 4); } c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(0, 3, 16, 1); });
  function barricade(x0, x1, z0, z1) {
    const w = x1 - x0, d = z1 - z0, m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, d), lamb({ map: stripeTex }));
    m.material.map = stripeTex.clone(); m.material.map.wrapS = THREE.RepeatWrapping; m.material.map.repeat.set(Math.max(w, d) / 2, 1);
    m.position.set((x0 + x1) / 2, 0.9, (z0 + z1) / 2);
    solidProp(m, x0, x1, z0, z1, 1.4, false);
  }
  // start area
  car(3.6, 42.2, true, '#1a1a22', 'police');
  barricade(-9, 9, 50.4, 51.2);
  car(-3.2, 30, false, '#3a4a6a'); dumpster(-8, 24, false); crates(8, 28, 1.2, 1.2, 1.0);
  // newsstand
  {
    const NF = propFace('newsstand', '#1c1610'), nh = NF ? 2.4 : 2.2;
    const nsm = NF ? [lamb({ color: 0x2a2018 }), lamb({ map: NF }), lamb({ color: 0x3a2c20 }), lamb({ color: 0x2a2018 }), lamb({ color: 0x2a2018 }), lamb({ color: 0x2a2018 })] : lamb({ color: 0x2a4a3a });
    const ns = new THREE.Mesh(new THREE.BoxGeometry(1.4, nh, 3), nsm); ns.position.set(8.1, nh / 2, 12);
    solidProp(ns, 7.4, 8.8, 10.5, 13.5, nh, false);
    if (!NF) { const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.4), lamb({ color: 0x000000, emissive: 0xffb43c })); sg.position.set(7.38, 2.0, 12); sg.rotation.y = -Math.PI / 2; scene.add(sg); }
  }
  // Encounter A: Rook Street (west)
  car(-24.5, -0.2, false, '#d9b21c', 'taxi');
  dumpster(-24.2, 6.9, true);
  car(-38.6, 3.4, false, '#2d4f8a', 'wreck');
  car(-33.8, -3.6, true, '#8a2d2d', 'wreck');
  dumpster(-33.2, -7.7, true);
  crates(-45.5, -0.5, 1.4, 1.4); crates(-46, 5.5, 1.2, 2.4); barrel(-29, 5, true); barrel(-43, -6.5, true);
  barricade(-54.8, -54, -9, 9);
  // Encounter B: Night Market (east)
  crates(24.3, -0.5, 1.4, 4.0, 1.3); crates(24.3, -7.0, 1.4, 1.6, 1.3);
  car(34.2, -1, false, '#c9c2b0', 'wreck');
  crates(37.1, 4.2, 1.4, 3.2, 1.3); crates(37.3, -7.4, 1.4, 1.6, 1.3); crates(44, 1.5, 1.2, 1.2);
  barrel(29, 6.5, true); barrel(45, -5.5, true);
  barricade(54, 54.8, -9, 9);
  // market tents (visual only, high up)
  for (const [x, z, col] of [[29, -7.4, 0x8a2430], [41, 7.4, 0x24508a], [47, -7.4, 0x2f7a3c], [29, 7.4, 0x6a2a8a]]) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 2.0), lamb({ color: col })); t.position.set(x, 2.7, z); scene.add(t);
    crates(x, z + (z > 0 ? 0.3 : -0.3), 2.2, 1.0, 0.9);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.4 }));
    s.position.set(x, 2.5, z); s.scale.set(2, 2, 1); scene.add(s);
    for (const dx of [-1.3, 1.3]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.7, 0.08), postMat); p.position.set(x + dx, 1.35, z + (z > 0 ? 0.9 : -0.9)); scene.add(p); }
  }
  // Plaza: fountain, hearse, statue plinth
  {
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 1.15, 12), lamb({ color: 0x5a5866 })); basin.position.set(0, 0.58, -54);
    solidProp(basin, -2.5, 2.5, -56.5, -51.5, 1.2, true);
    const water = new THREE.Mesh(new THREE.CircleGeometry(2.3, 12), new THREE.MeshPhongMaterial({ color: 0x300810, specular: 0xff6070, shininess: 80 }));
    water.rotation.x = -Math.PI / 2; water.position.set(0, 1.1, -54); scene.add(water);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 1.5, 8), lamb({ color: 0x4a4854 })); col.position.set(0, 0.75, -54); scene.add(col); W.solids.push(col);
    car(-8.2, -52.7, false, '#121016', 'wreck');
    const pl = new THREE.Mesh(new THREE.BoxGeometry(2, 1.6, 2), lamb({ color: 0x4f4d58 })); pl.position.set(7.8, 0.8, -52);
    solidProp(pl, 6.8, 8.8, -53, -51, 1.6, true);
    const urn = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.25, 0.9, 8), lamb({ color: 0x6a6070 })); urn.position.set(7.8, 2.05, -52); scene.add(urn);
    barrel(-15, -45, true); barrel(15, -45, true);
  }
  // ---- The Narrows (long alley west) -------------------------------------------
  dumpster(-39.35, 28, false); crates(-37.6, 37, 0.8, 1.2, 1.0); barrel(-37.5, 50.5, true);
  dumpster(-39.2, 41.6, true); // haunting cover (pushed to the west wall so the alley stays open to Tanner's Yard)
  crates(-55, 60.8, 1.2, 0.9, 0.9); dumpster(-70, 59, true); barrel(-77, 61.3, false);
  // ---- Tanner's Yard (sealed) ---------------------------------------------------
  {
    const vatMat = lamb({ color: 0x4a3a2c }), liq = lamb({ color: 0x2a0408, emissive: 0x300008 });
    const vat = (x, z) => {
      const v = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.3, 1.5, 10), vatMat); v.position.set(x, 0.75, z);
      solidProp(v, x - 1.15, x + 1.15, z - 1.15, z + 1.15, 1.5, true);
      const top = new THREE.Mesh(new THREE.CircleGeometry(1.05, 10), liq); top.rotation.x = -Math.PI / 2; top.position.set(x, 1.48, z); scene.add(top);
    };
    vat(-98, 44); vat(-87, 42); vat(-100, 58);
    crates(-92, 54, 2.4, 1.2); dumpster(-86, 54.1, true);
    car(-93, 37, true, '#5a3a2a', 'wreck'); crates(-84.5, 36, 1.2, 1.2); crates(-101, 47.5, 1.2, 2.0); barrel(-84, 68, true); barrel(-102, 30.5, true);
    for (const z of [64, 68]) { const r = new THREE.Mesh(new THREE.BoxGeometry(6, 0.1, 0.1), postMat); r.position.set(-94, 2.4, z); scene.add(r);
      for (let i = 0; i < 4; i++) { const h = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.6), lamb({ color: 0x6a4a34, side: THREE.DoubleSide })); h.position.set(-96.2 + i * 1.5, 1.6, z); scene.add(h); } }
  }
  // ---- Canal Walk (long alley east, canal on the east side) -------------------------
  {
    const water = new THREE.Mesh(new THREE.PlaneGeometry(4, 60.8), waterMat([1, 15], 0x0a1424));
    water.rotation.x = -Math.PI / 2; water.position.set(52, 0.03, -39.6); scene.add(water); W.anim.push({ t: 'water', m: water });
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 60.8), postMat); rail.position.set(50.06, 0.5, -39.6); scene.add(rail);
    for (let z = -10; z > -70; z -= 3) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 0.14), postMat); p.position.set(50.06, 0.52, z); scene.add(p); }
    W.colliders.push({ x0: 50, x1: 54, z0: -70, z1: -9.2, h: 1.0 });
    crates(48.5, -52, 1.4, 1.4); // haunting cover
    dumpster(47.6, -30, false); barrel(49.4, -44, true); crates(47.6, -62, 0.9, 1.4, 1.0); barrel(62, -71, true);
  }
  // ---- Old Ironworks (trial) ------------------------------------------------------
  {
    const fur = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 3), lamb({ color: 0x2a2228 })); fur.position.set(66.5, 1.5, -88); solidProp(fur, 64.5, 68.5, -89.5, -86.5, 3, false);
    const mouth = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.1), lamb({ color: 0x000000, emissive: 0xff7a20 })); mouth.position.set(66.5, 0.9, -86.48); scene.add(mouth);
    const chim = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1, 14, 8), lamb({ color: 0x3a2a26 })); chim.position.set(66.5, 8, -89); scene.add(chim);
    W.lamps.push(new THREE.Vector3(66.5, 1.4, -85.5)); W.lamps[W.lamps.length - 1].fire = true;
    crates(72.5, -59.5, 1.4, 1.4); crates(89.5, -59.5, 1.4, 1.4); dumpster(80, -85.8, true);
    car(76, -80, true, '#3a3a40', 'wreck'); crates(84, -66, 1.4, 1.4); crates(91, -78, 1.2, 2.4); barrel(70, -72, true); barrel(90, -88, true);
    for (const [x, z] of [[78, -68], [86, -74]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(3, 0.4, 0.4), lamb({ color: 0x4a4a52 })); b.position.set(x, 0.2, z); scene.add(b); }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), lamb({ color: 0x2a2630 })); floor.rotation.x = -Math.PI / 2; floor.position.set(100, 0.02, -72); scene.add(floor);
    // blood candles
    W.props.candles = [[70, -56], [92, -56], [80, -89.5]].map(([x, z]) => {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.8, 0.7), lamb({ color: 0x4a4852 })); base.position.set(x, 0.4, z); solidProp(base, x - 0.35, x + 0.35, z - 0.35, z + 0.35, 0.8, false);
      const cdl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.5, 6), lamb({ color: 0x5a0a14, emissive: 0x200004 })); cdl.position.set(x, 1.05, z); scene.add(cdl);
      const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff2040, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      fl.position.set(x, 1.45, z); fl.scale.set(0.9, 1.3, 1); scene.add(fl); W.anim.push({ t: 'fire', m: fl, o: x, s: 0.6 });
      const lp = new THREE.Vector3(x, 1.6, z); lp.fire = true; W.lamps.push(lp);
      return { pos: new THREE.Vector3(x, 0, z), flame: fl, light: lp, snuffed: false };
    });
  }
  // Alley: thorns + chest
  let thornMat;
  {
    const thornC = canvas(32, 32), g = thornC.getContext('2d'), r = rng(9);
    for (let i = 0; i < 40; i++) {
      g.strokeStyle = i % 3 ? '#3b1a22' : '#5a2632'; g.lineWidth = 1; g.beginPath();
      let x = r() * 32, y = 32; g.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 12; y -= 6 + r() * 4; g.lineTo(x, y); }
      g.stroke();
    }
    g.fillStyle = '#d8c8c0'; for (let i = 0; i < 40; i++) g.fillRect((r() * 32) | 0, (r() * 32) | 0, 1, 1);
    const tt = tex(thornC); const tm = lamb({ map: tt, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0x501020 }); thornMat = tm;
    const hedge = new THREE.Group();
    for (let i = 0; i < 5; i++) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.6), tm); pl.position.set(14 + (i % 2) * 0.4, 1.3, 17.6 + i * 0.75); pl.rotation.y = Math.PI / 2 + (i % 2 ? 0.4 : -0.4); hedge.add(pl); }
    scene.add(hedge);
    const col = { x0: 13.4, x1: 15, z0: 17, z1: 21, h: 2.6 }; W.colliders.push(col);
    W.props.hedge = { group: hedge, col, pos: new THREE.Vector3(14, 0, 19) };
  }
  const chestTex = simpleTex(8, 6, (c) => { c.fillStyle = '#6b3a1e'; c.fillRect(0, 0, 8, 6); c.fillStyle = '#d6a845'; c.fillRect(0, 2, 8, 1); c.fillRect(3, 2, 2, 2); c.fillStyle = '#3a1e0e'; c.fillRect(0, 0, 8, 1); });
  function makeChest(x, z) {
    const chest = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.8), lamb({ map: chestTex })); chest.position.set(x, 0.46, z);
    solidProp(chest, x - 0.6, x + 0.6, z - 0.4, z + 0.4, 0.8, false);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.2, 0.84), lamb({ color: 0x5a3018 })); lid.position.set(x, 0.96, z); scene.add(lid);
    return { mesh: chest, lid, pos: new THREE.Vector3(x, 0, z), opened: false };
  }
  W.props.chest = makeChest(31.5, 19);
  W.props.vaultChest = makeChest(101.5, -72);
  // thorn wall that can spring up to seal an area (starts hidden, collider off)
  function thornWall(x0, x1, z0, z1, shown) {
    const g = new THREE.Group(), alongZ = (z1 - z0) > (x1 - x0), len = alongZ ? z1 - z0 : x1 - x0, n = Math.ceil(len / 0.8) + 1;
    for (let i = 0; i < n; i++) {
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.0), thornMat);
      const t = i / (n - 1);
      pl.position.set(alongZ ? (x0 + x1) / 2 + (i % 2) * 0.3 : x0 + t * len, 1.5, alongZ ? z0 + t * len : (z0 + z1) / 2 + (i % 2) * 0.3);
      pl.rotation.y = (alongZ ? Math.PI / 2 : 0) + (i % 2 ? 0.4 : -0.4); g.add(pl);
    }
    scene.add(g); g.visible = !!shown; g.scale.y = shown ? 1 : 0.01;
    const col = { x0, x1, z0, z1, h: 3, off: !shown }; W.colliders.push(col);
    return { group: g, col };
  }
  W.props.seals = { tanner: thornWall(-82.6, -81.6, 58, 62, false) };
  // ---- blood ward gates -------------------------------------------------------
  let gateTex;
  {
    const c = canvas(64, 64), g = c.getContext('2d'), r = rng(11);
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,${(r() * 60) | 0},${(r() * 80) | 0},${0.3 + r() * 0.7})`; g.fillRect((r() * 64) | 0, (r() * 64) | 0, 1 + ((r() * 3) | 0), 1); }
    for (let i = 0; i < 10; i++) { const x = (r() * 58) | 0, y = (r() * 58) | 0; g.strokeStyle = '#ff3a5a'; g.strokeRect(x, y, 5, 5); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 5, y + 5); g.stroke(); }
    gateTex = EX['world:ward'] || c;
  }
  function wardGate(cx, cz, width, height, alongZ) {
    const t = tex(gateTex); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(width / (EX['world:ward'] ? 2.2 : 4.5), height / (EX['world:ward'] ? 2.2 : 4));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, color: 0xff6070 }));
    m.position.set(cx, height / 2, cz); if (alongZ) m.rotation.y = Math.PI / 2; scene.add(m);
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ color: 0x500010, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
    veil.position.set(cx + (alongZ ? 0.05 : 0), height / 2, cz - (alongZ ? 0 : 0.05)); if (alongZ) veil.rotation.y = Math.PI / 2; scene.add(veil);
    const col = alongZ ? { x0: cx - 0.4, x1: cx + 0.4, z0: cz - width / 2, z1: cz + width / 2, h: height, gate: true }
      : { x0: cx - width / 2, x1: cx + width / 2, z0: cz - 0.4, z1: cz + 0.4, h: height, gate: true };
    W.colliders.push(col);
    W.anim.push({ t: 'gate', m, tex: t });
    return { mesh: m, veil, tex: t, col, active: true };
  }
  W.props.gate = wardGate(0, -33, 18, 12, false);
  W.props.vaultGate = wardGate(96, -72, 8, 6, true);
  // ============ ACT II: Bell Street, the river, the Iron Bridge and the Wharf ============
  {
    const g2 = new THREE.Mesh(new THREE.PlaneGeometry(270, 130), lamb({ map: tex(groundTex('asphalt'), [68, 32]) }));
    g2.rotation.x = -Math.PI / 2; g2.position.set(0, 0, -185); scene.add(g2); W.solids.push(g2);
    // Bell Street (behind the church)
    slab(-9, -6, -108, -86, swTex); slab(6, 9, -108, -86, swTex);
    for (let z = -92; z > -106; z -= 4) dash(0, z, false);
    car(-3.2, -100, true, '#101014', 'hearse');
    [[-60, -9, -108, -86, 10, 'brick', 1], [9, 60, -108, -86, 11, 'stone', 1],
     // north bank
     [-140, -70, -200, -134, 7, 'brown', 1], [-70, -40, -170, -134, 10, 'brick', 1], [-40, -14, -214, -164, 9, 'stone', 1],
     [-14, -4, -168, -134, 12, 'brown', 1], [4, 20, -168, -134, 11, 'brick', 1], [14, 20, -214, -168, 9, 'cream', 0],
     [23, 70, -186, -134, 9, 'cream', 1], [20, 60, -224, -212, 10, 'brick', 0], [50, 60, -212, -186, 10, 'stone', 1],
     [60, 140, -200, -134, 7, 'brick', 1]].forEach(b => building(...b));
    // the river
    const river = new THREE.Mesh(new THREE.PlaneGeometry(280, 16), waterMat([50, 4], 0x0a1222)); river.material.emissive.setHex(0x020610);
    river.rotation.x = -Math.PI / 2; river.position.set(0, -0.05, -116); scene.add(river);
    W.anim.push({ t: 'water', m: river });
    const quay = lamb({ color: 0x3a3842 });
    for (const [x0, x1] of [[-140, -4.6], [4.6, 140]]) for (const z of [-108.3, -123.7]) {
      const q = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.5, 0.6), quay); q.position.set((x0 + x1) / 2, 0.25, z); scene.add(q);
    }
    W.colliders.push({ x0: -140, x1: -4, z0: -124, z1: -108, h: 0.5 }, { x0: 4, x1: 140, z0: -124, z1: -108, h: 0.5 });
    // the Iron Bridge
    const deck = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.14, 19), lamb({ map: tex(groundTex('cobble'), [2, 5]) })); deck.position.set(0, 0, -116); scene.add(deck); W.solids.push(deck);
    const iron = lamb({ color: 0x2a2c34 });
    for (const x of [-4.3, 4.3]) {
      const g = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.1, 19), iron); g.position.set(x, 0.55, -116); scene.add(g);
      for (let z = -107; z >= -125; z -= 3) { const a = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.4, 0.25), iron); a.position.set(x, 1.7, z); scene.add(a); }
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 19), iron); top.position.set(x, 3.4, -116); scene.add(top);
    }
    crates(-2, -111.5, 1.6, 1.0); car(1.8, -112, true, '#4a3a2a', 'wreck');
    crates(-2, -119.6, 1.6, 1.0); dumpster(2, -119.6, true); barrel(-3, -123, true);
    W.props.seals.bridgeS = thornWall(-4, 4, -107.4, -106.6, false);
    W.props.seals.bridgeN = thornWall(-4, 4, -125.4, -124.6, false);
    // Wharf Road
    for (let x = -120; x < 130; x += 16) lamp(x, -125.6, [0, -1]);
    for (const x of [-100, -60, -20, 30, 80]) { crates(x, -132.6, 1.2, 1.2, 1.0); barrel(x + 2, -132.8, false); }
    crates(-53, -129, 1.0, 1.6); // haunting cover
    for (let i = 0; i < 6; i++) {
      if (cutout('net', -110 + i * 40, -133.7, 2.0, 0, 0.2)) continue;
      const n = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.6), lamb({ color: 0x3a4a3a, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })); n.position.set(-110 + i * 40, 1.6, -133.9); scene.add(n);
    }
    // quay furniture
    for (const x of [-130, -90, -50, -30, 20, 50, 90, 125]) cutout('bollard', x, -124.7, 0.75, 0, 0.3);
    cutout('ferrysign', 10.6, -129.6, 1.9, 0, 0.2); cutout('lanternpost', 5.6, -125.0, 3.0);
    cutout('boat', -12, -133.2, 1.0, 0, 0.6); cutout('pots', 32, -133.4, 1.1, 0, 0.5); cutout('ropepost', -70, -124.9, 1.1, 0, 0.3);
    // Fish Market (x -40..-14, z -164..-134)
    slab(-40, -14, -164, -134, cobTex, 0.06);
    for (const [x, z, col] of [[-34, -142, 0x6a2a2a], [-34, -156, 0x2a4a6a], [-20, -148, 0x5a5a2a]]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 2.4), lamb({ color: col })); t.position.set(x, 2.6, z); scene.add(t);
      const fc = crates(x, z + 0.4, 2.6, 0.9, 0.9), FC = propFace('fishcrates', '#2a1c10');
      if (FC) { const cm = fc.material; fc.material = [cm, cm, lamb({ color: 0x3a2614 }), cm, lamb({ map: FC }), lamb({ map: FC })]; }
      for (const dx of [-1.5, 1.5]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.6, 0.08), postMat); p.position.set(x + dx, 1.3, z - 0.9); scene.add(p); }
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.4 })); s.position.set(x, 2.4, z); s.scale.set(2.4, 2.4, 1); scene.add(s);
    }
    const saint = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.2, 1.6), lamb({ color: 0x4a4852 })); saint.position.set(-27, 1.1, -158); scene.add(saint);
    W.colliders.push({ x0: -27.8, x1: -26.2, z0: -158.8, z1: -157.2, h: 2.2 });
    lamp(-38, -160, [0, 0]); lamp(-16, -138, [0, 0]);
    // Warehouse Row (x 20..23) and Warehouse 9 yard (x 20..50, z -212..-186)
    for (const z of [-146, -162, -178]) lamp(22.8, z, [-1, 0]);
    dumpster(21.0, -155, false); barrel(22.3, -170, true);
    slab(20, 50, -212, -186, cobTex, 0.05);
    crates(24.5, -194, 1.0, 1.8); crates(24.5, -203, 1.0, 1.8); crates(34.5, -196, 1.0, 1.8); crates(34.5, -204, 1.0, 1.8);
    for (const [x, z] of [[42, -192], [44, -206]]) { const it = exTex('iron', [3, 2]), c2 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.6, 5), it ? lamb({ map: it, color: 0xc89080 }) : lamb({ color: 0x5a2a24 })); c2.position.set(x, 1.3, z); solidProp(c2, x - 1.2, x + 1.2, z - 2.5, z + 2.5, 2.6, true); }
    barrel(29, -190, true); barrel(47, -210, true);
    for (const [x, z] of [[27, -208], [46, -188]]) lamp(x, z, [0, 0]);
    W.props.seals.w9 = thornWall(20, 23, -185.7, -185.1, false);
    // Pier Lane (x -4..4) and the Black Pier (x -14..14, z -206..-168)
    for (const z of [-142, -156]) { lamp(-3.6, z, [1, 0]); }
    const plank = simpleTex(16, 16, (c) => { const r = rng(21); noiseFill(c, 16, 16, '#4a3626', 0.3, r); c.fillStyle = '#2a1c12'; for (let y = 0; y < 16; y += 4) c.fillRect(0, y, 16, 1); });
    plank.wrapS = plank.wrapT = THREE.RepeatWrapping; plank.repeat.set(14, 19);
    const pier = new THREE.Mesh(new THREE.BoxGeometry(28, 0.1, 38), lamb({ map: exTex('planks', [10, 19]) || plank })); pier.position.set(0, 0.03, -187); scene.add(pier); W.solids.push(pier);
    const harbor = new THREE.Mesh(new THREE.PlaneGeometry(120, 40), waterMat([22, 10], 0x08101e)); W.anim.push({ t: 'water', m: harbor });
    harbor.rotation.x = -Math.PI / 2; harbor.position.set(0, -0.05, -226); scene.add(harbor);
    W.colliders.push({ x0: -20, x1: 20, z0: -250, z1: -206.5, h: 0.5 });
    for (const x of [-13, 13]) for (let z = -172; z > -206; z -= 6) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.8, 6), iron); b.position.set(x, 0.4, z); scene.add(b); }
    crates(-7, -178, 1.6, 1.0); crates(0, -179, 1.8, 1.0); crates(7, -178, 1.6, 1.0);
    cutout('pots', 10.5, -186, 1.1, Math.PI / 2, 0.5); cutout('boat', -11, -200, 1.0, Math.PI / 2, 0.6); cutout('ropepost', 12.5, -197, 1.1, Math.PI / 2, 0.3); cutout('ropepost', -12.5, -183, 1.1, Math.PI / 2, 0.3);
    cutout('lanternpost', -13.4, -188, 3.0, Math.PI / 2); cutout('lanternpost', 13.4, -192, 3.0, -Math.PI / 2); barrel(-11, -190, true); barrel(11, -194, true);
    lamp(-13, -170, [0, 0]); lamp(13, -170, [0, 0]); lamp(-13, -204, [0, 0]); lamp(13, -204, [0, 0]);
    // the Count's black barge
    const hull = new THREE.Mesh(new THREE.BoxGeometry(34, 4, 9), lamb({ color: 0x120e14 })); hull.position.set(0, 1.2, -219); scene.add(hull);
    if (EX['prop:bargeside']) for (let i = 0; i < 5; i++) { const b = cutout('bargeside', -13.6 + i * 6.8, -214.45, 3.85); if (b) b.position.y = 3.85 / 2 - 0.75; }
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(10, 4, 6), lamb({ color: 0x1c1420 })); cabin.position.set(4, 5, -219); scene.add(cabin);
    for (const x of [-6, 0, 8]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1), lamb({ color: 0x000000, emissive: 0xff2040 })); w.position.set(x + 1, 5.2, -215.95); scene.add(w); }
    for (const [x, h] of [[-8, 16], [10, 13]]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, h, 6), iron); m.position.set(x, 3 + h / 2, -219); scene.add(m);
      const sail = new THREE.Mesh(new THREE.PlaneGeometry(7, h * 0.55), lamb({ color: 0x2a0a14, side: THREE.DoubleSide })); sail.position.set(x, 5 + h * 0.45, -218.6); scene.add(sail);
    }
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xd8d8ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 })); moon.position.set(-20, 40, -260); moon.scale.set(30, 30, 1); scene.add(moon);
  }
  // ---- rain -----------------------------------------------------------------
  {
    const N = 700, pos = new Float32Array(N * 6);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x8a9ac8, transparent: true, opacity: 0.35 }));
    rain.frustumCulled = false; scene.add(rain);
    const drops = []; for (let i = 0; i < N; i++) drops.push([(Math.random() - 0.5) * 40, Math.random() * 18, (Math.random() - 0.5) * 40]);
    W.rain = { mesh: rain, drops, pos };
  }
  return W;
}

export function updateWorldAnim(W, t, dt, center) {
  for (const a of W.anim) {
    if (a.t === 'fire') { const f = 1 + Math.sin(t * 17 + a.o) * 0.12 + Math.sin(t * 7.3 + a.o) * 0.1, k = a.s || 1; a.m.scale.set(1.3 * f * k, 1.8 * (2 - f) * k, 1); }
    else if (a.t === 'water') { a.m.material.emissive.setRGB(0.008 + Math.sin(t * 1.3) * 0.004, 0.02, 0.05); if (a.m.material.map) { a.m.material.map.offset.x += dt * 0.02; a.m.material.map.offset.y = Math.sin(t * 0.4) * 0.05; } }
    else if (a.t === 'police') a.m.material.emissive.setHex(Math.floor(t * 3) % 2 ? 0xff2030 : 0x2050ff);
    else if (a.t === 'gate' && a.m.visible) { a.tex.offset.y -= dt * 0.15; a.tex.offset.x = Math.sin(t * 0.7) * 0.05; a.m.material.opacity = 0.75 + Math.sin(t * 3) * 0.2; }
  }
  const R = W.rain, p = R.pos;
  for (let i = 0; i < R.drops.length; i++) {
    const d = R.drops[i]; d[1] -= dt * 22;
    if (d[1] < 0) { d[1] = 14 + Math.random() * 6; d[0] = (Math.random() - 0.5) * 40; d[2] = (Math.random() - 0.5) * 40; }
    const x = center.x + d[0], z = center.z + d[2];
    p[i * 6] = x; p[i * 6 + 1] = d[1]; p[i * 6 + 2] = z; p[i * 6 + 3] = x + 0.05; p[i * 6 + 4] = d[1] + 0.55; p[i * 6 + 5] = z;
  }
  R.mesh.geometry.attributes.position.needsUpdate = true;
}

export function roofY(W, x, z) {
  for (const c of W.colliders) if (!c.thin && x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1) return c.h;
  return 0;
}
