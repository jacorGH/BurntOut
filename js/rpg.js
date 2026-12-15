// RPG layer: levels, boons (pick 1 of 3), lore pages to study, bestiary knowledge,
// plus the Grimoire and boon-picker screens.

export const XP_FOR = { zombie: 10, ghoul: 15, vampire: 25, wraith: 20, drowned: 15, anchor: 60, boss: 0 };
export const LEVELS = [0, 80, 200, 360, 560, 800, 1080, 1400, 1800];

export const PATHS = {
  gun: { name: 'GUNSLINGER', icon: 'gunslinger', color: '#ffd04a' },
  ward: { name: 'WARDEN', icon: 'warden', color: '#6ff7ff' },
  magic: { name: 'EVOKER', icon: 'evoker', color: '#ff8a3c' },
};
const BICON = { drowned: 'brine', count: 'bat', anchor: 'anchor', boss: 'skull', wraith: 'wisp' };
const pathIco = (p) => `<img class="pi" src="assets/icons/${p.icon}.png">`;

export const BOONS = {
  silver: { path: 'gun', name: 'Silver Rounds', max: 2, desc: ['Bullets deal +50% damage.', 'Bullets deal +100% damage.'] },
  cylinder: { path: 'gun', name: 'Long Cylinder', max: 2, desc: ['+2 rounds before reloading.', '+2 more rounds (10 total).'] },
  loader: { path: 'gun', name: 'Speed Loader', max: 1, desc: ['Reload twice as fast, ducked or standing.'] },
  deadeye: { path: 'gun', name: 'Deadeye', max: 1, desc: ['Headshots deal triple damage instead of double.'] },
  hollow: { path: 'gun', name: 'Hollow Points', max: 1, desc: ['Shooting an enemy mid-attack staggers it and cancels the hit.'] },
  wideward: { path: 'ward', name: 'Wide Ward', max: 2, desc: ['Your parry window is 50% longer.', 'Your parry window is twice as long.'] },
  ironwill: { path: 'ward', name: 'Iron Will', max: 2, desc: ['+25 max Will.', '+25 more max Will.'] },
  thorns: { path: 'ward', name: 'Thorned Ward', max: 1, desc: ['Blocking a melee hit wounds the attacker.'] },
  mirror: { path: 'ward', name: 'Mirror Ward', max: 1, desc: ['Blocked bolts bounce back at the thrower (parries still hit harder).'] },
  sense: { path: 'ward', name: "Hunter's Sense", max: 1, desc: ['When something winds up to hit you from off-screen, time slows for a moment.'] },
  scars: { path: 'ward', name: 'Old Scars', max: 2, desc: ['+1 max heart, and heal fully.', '+1 more max heart, and heal fully.'] },
  wildfire: { path: 'magic', name: 'Wildfire', max: 2, desc: ['FLARE blast is bigger and burns hotter.', 'FLARE blast is huge and burns hotter still.'] },
  kindling: { path: 'magic', name: 'Kindling', max: 2, desc: ['FLARE costs 10 less Will.', 'FLARE costs 10 less again.'] },
  cyclone: { path: 'magic', name: 'Cyclone', max: 1, desc: ['GALE stuns longer and hits much harder.'] },
  harvest: { path: 'magic', name: 'Soul Harvest', max: 2, desc: ['Each kill restores 5 Will.', 'Each kill restores 10 Will.'] },
  bloodprice: { path: 'magic', name: 'Blood Price', max: 1, desc: ['Every parry heals half a heart.'] },
  scholar: { path: 'magic', name: 'Scholar', max: 1, desc: ['+1 RECALL charge per fight. (RECALL comes from studying lore pages.)'], needsStudy: true },
  chains: { path: 'magic', name: 'Iron Chains', max: 1, desc: ['BIND holds enemies twice as long.'], needsBind: true },
  shackle: { path: 'gun', name: 'Shackle Shot', max: 1, desc: ['Bullets deal double damage to bound enemies.'], needsBind: true },
};

export const PAGES = [
  { id: 'primer', pos: [7.6, 33], title: "Ashby's Primer, p.12 — On Will",
    text: ["Magic isn't a battery. It's a muscle, and it tears when you're careless.", "Every ward you raise is you telling the world no. Say it like you mean it, and breathe out before you push."],
    effect: '+25 max Will.' },
  { id: 'coroner', pos: [-7.6, 15], title: 'Coroner’s Note, Tag #4471',
    text: ['Subject sat up on the slab at 12:14. Subject walked out at 12:20.', 'Note for whoever finds this: the brain is the last thing to rot. Nothing else I tried slowed it down. Take the head.'],
    effect: 'Headshots on the walking dead deal +1 damage.' },
  { id: 'ghoulguide', pos: [-44, 7.4], title: 'Torn Field Guide: Ghouls',
    text: ['Ghouls hunt crouched behind cover and wait for you to reload. They smell fear the way dogs smell meat.', 'A trained mind can feel one hiding: a cold draft that pulls against the wind.'],
    effect: 'Hidden ghouls glow through cover. +50% damage to ghouls.' },
  { id: 'redletter', pos: [44, -7.4], title: 'A Letter Sealed in Red Wax',
    text: ['To the Mother, from the Vesper Court: the city is yours for one night. Do not embarrass us.', 'Remember that mist is a courtesy, not a defense. A wizard who has read your name can pin you where you stand.'],
    effect: 'Vampires can no longer mist away from your bullets. +50% damage to vampires.' },
  { id: 'restless', pos: [24, 18.4], title: 'Chalk on an Alley Wall: The Restless',
    text: ['Lead passes through grief. Everybody knows that.', 'But iron that has been sworn over remembers what it was for. Swear at your bullets. It helps.'],
    effect: 'Your bullets can wound wraiths (half damage).' },
  { id: 'parish', pos: [-7.6, -25], title: 'St. Varna Parish Journal, Last Entry',
    text: ['She came in through the rose window and sang the candles out. Her lance is slow, but it goes through stone.', 'Her crown of thorns is where she is still mortal. I saw her flinch when the light touched it.'],
    effect: "Mother Sanguine's weak spot is larger, and her Crimson Lance is easier to parry." },
  { id: 'ledger', pos: [-100, 33], title: "Tanner's Ledger, Back Page",
    text: ['Hides bought: 0. Hides sold: 0. Blood bought: 40 barrels, paid in teeth.', 'Remedy for the shakes after a night on the vats: half a tonic, then the other half. Never drink it all at once. Wasteful.'],
    effect: 'Tonics and dropped hearts heal twice as much.' },
  { id: 'foundry', pos: [102.6, -69.6], title: 'Foundry Sigil Plate',
    text: ['Stamped into iron: a ring of names, every one a smith who stayed late and remembered too much.', 'Run your thumb along it and you can hold a thought steady while the world races past.'],
    effect: '+1 RECALL charge per fight.' },
  { id: 'bellrope', pos: [-7.6, -100], title: 'A Bell Rope, Knotted With Notes',
    text: ['Someone tied a prayer into every knot of this rope, one for each night the bells rang without a ringer.', 'The last knot reads: hold them still and they cannot hurt you. Hold them gently and it costs you less.'],
    effect: 'BIND costs 10 less Will.' },
  { id: 'manifest', pos: [30, -129.6], title: 'Barge Manifest, Waterlogged',
    text: ['Cargo: 12 crates soil (home), 40 sailors (drowned, kept wet), 1 Count (do not wake before the tide).', 'Note in the margin: the drowned are heavy with river. They break like wet bread if you hit them where it counts.'],
    effect: '+50% damage to the drowned.' },
  { id: 'invitation', pos: [0, -150], title: 'An Invitation, Black Card, Silver Ink',
    text: ['The Vesper Court requests the pleasure of your city. Dress: formal. Blood: optional, but expected.', 'Count Vesper sends his bats ahead of him. They are slow to turn, and so, beneath the mask, is he.'],
    effect: "Count Vesper's weak spot is larger, his bats are slower, and his Night Spear is easier to parry." },
];

export const BESTIARY = {
  zombie: { name: 'The Walking Dead', lore: 'Raised by blood magic soaked into the gutters. Slow, stubborn, and they hit like a falling wall.', tips: ['Weak spot: the head.', 'Shield a swing to knock them back.'] },
  ghoul: { name: 'Ghoul', lore: 'Scavengers that wear the dark like a coat. They leap from cover to cover and strike when you look away.', tips: ['They hide behind cars. Change cover to get an angle.', 'GALE throws them off you.'] },
  vampire: { name: 'Vesper Vampire', lore: 'Courtiers of the Mother. They perch on ledges and throw blood that burns.', tips: ['Shield just as the bolt lands to PARRY it back.', 'Fire does triple damage.'] },
  wraith: { name: 'Wraith', lore: 'Grief with a shape. Bullets pass through it like rain through smoke.', tips: ['Only magic hurts it — unless you know better.', 'Blocking with your shield wounds it.'] },
  count: { name: 'Count Vesper', lore: 'Envoy of the Vesper Court, come up the river on a black barge to collect the city the Mother lost.', tips: ['His bats fly in a fan. Duck or shield.', 'His Night Spear goes through cover. Parry it or move.'] },
  anchor: { name: 'Blood Anchor', lore: 'An obelisk of clotted ritual that feeds the ward. It guards itself until its defenders fall.', tips: ['Exposed after the last wave.', 'FLARE hits it hard.'] },
  drowned: { name: 'The Drowned', lore: 'Sailors the Count fed to the river, kept wet for his arrival. They climb out of the water and spit brine.', tips: ['They spit from range. Duck or shield it.', 'BIND holds them in place.'] },
  boss: { name: 'Mother Sanguine', lore: 'Matriarch of the Vesper Court, given this city for a single night. She means to keep it.', tips: ['Her Crimson Lance goes through cover. Parry it or move.', 'GALE staggers her mid-cast.'] },
};
export const TIERS = [{ kills: 0, name: 'Glimpsed', bonus: 0 }, { kills: 3, name: 'Studied', bonus: 0.2 }, { kills: 8, name: 'Mastered', bonus: 0.4 }];

export function rank(G, id) { return G.boons[id] || 0; }
export function studied(G, id) { return !!(G.pages[id] && G.pages[id].studied); }
export function tierOf(G, type) {
  const k = G.kills[type] || 0; let t = 0;
  for (let i = 0; i < TIERS.length; i++) if (k >= TIERS[i].kills) t = i;
  return t;
}
export function nextLevelXp(G) { return LEVELS[G.level] ?? (LEVELS[LEVELS.length - 1] + 400 * (G.level - LEVELS.length + 1)); }

function rollChoices(G, n = 3) {
  const anyStudy = PAGES.some(p => studied(G, p.id));
  const pool = Object.keys(BOONS).filter(id => rank(G, id) < BOONS[id].max && (!BOONS[id].needsStudy || anyStudy) && (!BOONS[id].needsBind || G.hasBind));
  for (let i = pool.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [pool[i], pool[j]] = [pool[j], pool[i]]; }
  // prefer one from each path
  const out = [];
  for (const path of ['gun', 'ward', 'magic']) { const id = pool.find(x => BOONS[x].path === path && !out.includes(x)); if (id) out.push(id); }
  for (const id of pool) { if (out.length >= n) break; if (!out.includes(id)) out.push(id); }
  return out.slice(0, n);
}

// ---------------------------------------------------------------- UI
const $ = (id) => document.getElementById(id);
function tap(el, fn) {
  let down = null;
  el.addEventListener('pointerdown', (e) => { e.stopPropagation(); down = e.pointerId; });
  el.addEventListener('pointerup', (e) => { if (down === e.pointerId) { down = null; fn(e); } });
  el.addEventListener('pointercancel', () => { down = null; });
}
const roman = (n) => ['', 'I', 'II', 'III'][n] || n;

// Show boon choices for each queued pick, then call done().
export function runPicks(api, done) {
  const G = api.G;
  if (!G.pickQueue.length) { done(); return; }
  const label = G.pickQueue.shift();
  const choices = rollChoices(G);
  if (!choices.length) { runPicks(api, done); return; }
  $('pickTitle').textContent = label;
  $('pickSub').textContent = G.pickQueue.length ? `Choose a boon · ${G.pickQueue.length} more after this` : 'Choose a boon';
  const box = $('pickCards'); box.innerHTML = '';
  for (const id of choices) {
    const b = BOONS[id], p = PATHS[b.path], r = rank(G, id);
    const c = document.createElement('div'); c.className = 'card';
    c.style.setProperty('--pc', p.color);
    c.innerHTML = `<div class="cPath">${pathIco(p)} ${p.name}</div><div class="cName">${b.name}</div>
      <div class="cRank">${r ? 'Rank ' + roman(r) + ' → ' + roman(r + 1) : 'New'}</div><div class="cDesc">${b.desc[r]}</div>`;
    tap(c, () => {
      G.boons[id] = r + 1; api.onBoon(id);
      $('picker').classList.remove('show');
      setTimeout(() => runPicks(api, done), 180);
    });
    box.appendChild(c);
  }
  $('picker').classList.add('show');
  api.sfx.pickup();
}

// Grimoire: hunter sheet, bestiary, lore pages.
let gTab = 'hunter', gPage = null, gApi = null;
export function initGrimoire(api) {
  gApi = api;
  for (const t of ['hunter', 'bestiary', 'pages']) tap($('tab_' + t), () => { gTab = t; gPage = null; renderGrimoire(); });
  tap($('grimClose'), () => { $('grimoire').classList.remove('show'); api.onClose(); });
}
export function openGrimoire(tab) {
  if (tab) gTab = tab;
  gPage = null; renderGrimoire(); $('grimoire').classList.add('show');
}
export function unreadPages(G) { return PAGES.some(p => G.pages[p.id] && G.pages[p.id].found && !G.pages[p.id].studied); }

function renderGrimoire() {
  const G = gApi.G, el = $('grimBody');
  for (const t of ['hunter', 'bestiary', 'pages']) $('tab_' + t).classList.toggle('on', t === gTab);
  $('tab_pages').classList.toggle('dot', unreadPages(G));
  let h = '';
  if (gTab === 'hunter') {
    const s = gApi.stats(), nx = nextLevelXp(G), pv = LEVELS[G.level - 1] ?? 0;
    const pct = Math.max(0, Math.min(100, (G.xp - pv) / (nx - pv) * 100));
    h += `<div class="gHead">COLE ASHBY <span>Hedge Wizard, P.I.</span></div>
      <div class="gLv">LEVEL ${G.level} <div class="xpbar"><i style="width:${pct}%"></i></div><small>${G.xp} / ${nx} XP</small></div>
      <div class="stats"><div>Hearts <b>${G.maxHearts / 2}</b></div><div>Will <b>${G.maxWill}</b></div><div>Rounds <b>${s.ammo}</b></div>
      <div>Flare cost <b>${s.flare}</b></div><div>Parry window <b>${s.parry.toFixed(2)}s</b></div><div>Recall <b>${s.recall}</b></div></div>`;
    for (const pk in PATHS) {
      const owned = Object.keys(BOONS).filter(id => BOONS[id].path === pk && rank(G, id));
      const p = PATHS[pk];
      h += `<div class="gPath" style="--pc:${p.color}">${pathIco(p)} ${p.name}</div>`;
      h += owned.length ? owned.map(id => `<div class="gBoon"><b>${BOONS[id].name} ${roman(rank(G, id))}</b> — ${BOONS[id].desc[rank(G, id) - 1]}</div>`).join('')
        : '<div class="gNone">No boons yet. Win fights and level up to choose them.</div>';
    }
  } else if (gTab === 'bestiary') {
    h += '<div class="gIntro">Knowledge grows with every kill. Studied foes take +20% damage, mastered foes +40%.</div>';
    for (const k in BESTIARY) {
      const b = BESTIARY[k];
      if (!G.seen[k]) { h += `<div class="beast unknown"><div class="bName">??? </div><div class="bLore">Not yet encountered.</div></div>`; continue; }
      const t = tierOf(G, k), kills = G.kills[k] || 0, nxt = TIERS[t + 1];
      const tierTxt = (k === 'anchor' || k === 'boss' || k === 'count') ? '' : `<span class="tier t${t}">${TIERS[t].name}</span> ${kills} slain${nxt ? ` · ${nxt.kills - kills} more to ${nxt.name}` : ''}`;
      h += `<div class="beast"><div class="bName">${BICON[k] ? `<img class="bIco" src="assets/icons/${BICON[k]}.png">` : ''}${b.name} ${tierTxt}</div><div class="bLore">${b.lore}</div>
        ${b.tips.slice(0, (k === 'anchor' || k === 'boss' || k === 'count') ? 2 : 1 + Math.min(1, t)).map(x => `<div class="bTip">▸ ${x}</div>`).join('')}</div>`;
    }
  } else {
    if (gPage) {
      const p = PAGES.find(x => x.id === gPage), st = G.pages[p.id];
      h += `<div class="pageView"><div class="pTitle">${p.title}</div>${p.text.map(t => `<p>${t}</p>`).join('')}
        <div class="pEffect">${st.studied ? 'Studied: ' : 'Studying grants: '}${p.effect}</div>
        ${st.studied ? '' : '<button id="studyBtn" class="cta">STUDY</button>'}<button id="pageBack" class="cta ghost">BACK</button></div>`;
    } else {
      h += '<div class="gIntro">Lore pages are hidden around Old Town. Study them for lasting power. Each studied page also lets you RECALL in a fight.</div>';
      for (const p of PAGES) {
        const st = G.pages[p.id];
        if (!st || !st.found) { h += '<div class="pageRow missing">— missing page —</div>'; continue; }
        h += `<div class="pageRow" data-id="${p.id}">${p.title}<span>${st.studied ? 'STUDIED' : 'NEW'}</span></div>`;
      }
    }
  }
  el.innerHTML = h;
  el.scrollTop = 0;
  el.querySelectorAll('.pageRow[data-id]').forEach(r => tap(r, () => { gPage = r.dataset.id; renderGrimoire(); }));
  if ($('pageBack')) tap($('pageBack'), () => { gPage = null; renderGrimoire(); });
  if ($('studyBtn')) tap($('studyBtn'), () => { G.pages[gPage].studied = true; gApi.onStudy(gPage); renderGrimoire(); });
}
