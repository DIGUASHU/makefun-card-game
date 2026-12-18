// game.js — ABYSSAL PRESSURE: dive or die by cards.
//
// You captain a brass bathyscaphe down a trench of five rivals. The whole
// game is one held breath: every card you play sinks you 40 m, pressure
// tiers make every hit heavier, and ending a turn below your rated depth
// lets the trench crush your hull. The rival's next move is always face-up,
// so you only ever lose to your own greed. Between rivals you draft one
// sharper tooth from the dark. Keyboard and mouse, WebAudio sonar, no
// network, no assets — everything is drawn and synthesized in code.

import { CARDS, SUITS, STARTER_DECK, DRAFT_POOL, RIVALS, RULES, pressureTier, crushDamage } from './cards.js';
import { W, H, rr, text, wrap, drawTrench, drawBathyscaphe, drawRival, drawCard, drawCardBack } from './art.js';
import { audioReady, toggleMute, isMuted, sfx } from './audio.js';
import { shotFromUrl, BATTLE_POSE, WIN_POSE, LOSE_POSE } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

// ------------------------------------------------------------- state
let screen = 'title'; // title | battle | draft | win | lose
let G = null;         // run state
let mouse = { x: -99, y: -99 };
let hoverCard = -1;
let selected = 0;     // keyboard-selected hand index
let buttons = [];     // rebuilt every frame: {x,y,w,h,action,label}
let particles = [];
let floaters = [];
let shake = 0;
let enemyFlash = 0;
let hurtFlash = 0;
let banner = null;    // {text, color, until}
let startTime = performance.now();

function now() { return (performance.now() - startTime) / 1000; }
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function log(msg) {
  G.log.push(msg);
  if (G.log.length > 4) G.log.shift();
  statusEl.textContent = msg;
}
function showBanner(msg, color = '#ffe98a') {
  banner = { text: msg, color, until: now() + 1.6 };
}
function floater(x, y, msg, color, size = 30) {
  floaters.push({ x, y, msg, color, size, born: now() });
}
function burst(x, y, color, n = 22, speed = 190) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.9);
    particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
      r: 2 + Math.random() * 4.5, color, born: now(), life: 0.7 + Math.random() * 0.7,
    });
  }
}

function newRun() {
  G = {
    hull: RULES.hull, hullMax: RULES.hull,
    deck: shuffle([...STARTER_DECK]),
    rivalIndex: 0, score: 0, turns: 0, damageDealt: 0, deepest: 0,
    log: [],
  };
  startBattle(0);
}

function startBattle(idx) {
  const r = RIVALS[idx];
  G.rivalIndex = idx;
  G.enemyHp = r.hp; G.enemyHpMax = r.hp; G.enemyBlock = 0;
  G.intentIndex = 0; G.charge = 0; G.weak = 0; G.vuln = 0;
  G.depth = r.depth;
  G.drawPile = shuffle([...G.deck]);
  G.discard = [];
  G.hand = [];
  G.turnInBattle = 0;
  screen = 'battle';
  log(`${r.name} — ${r.line}`);
  startTurn(true);
}

function rival() { return RIVALS[G.rivalIndex]; }
function intent() { return rival().intents[G.intentIndex % rival().intents.length]; }

function drawCards(n) {
  for (let i = 0; i < n; i++) {
    if (G.drawPile.length === 0) {
      if (G.discard.length === 0) return;
      G.drawPile = shuffle(G.discard);
      G.discard = [];
      log('Discard reshuffled into the deck.');
    }
    if (G.hand.length < 7) G.hand.push(G.drawPile.pop());
  }
}

function startTurn(first = false) {
  G.turnInBattle++;
  G.turns++;
  G.oxygen = RULES.oxygen + (G.oxygenBonus || 0);
  G.oxygenBonus = 0;
  G.block = 0;
  G.played = { fang: 0, shell: 0, glow: 0, tide: 0 };
  G.surged = {};
  drawCards(RULES.handSize);
  selected = 0;
  if (!first) sfx.ping();
}

function dealDamage(base, pierce = false, label = '') {
  const tier = pressureTier(G.depth);
  let dmg = base + tier + (G.vuln > 0 ? 2 : 0);
  const blocked = pierce ? 0 : Math.min(G.enemyBlock, dmg);
  G.enemyBlock -= blocked;
  dmg -= blocked;
  G.enemyHp -= dmg;
  G.damageDealt += dmg;
  G.score += dmg * 10;
  enemyFlash = 1;
  shake = Math.max(shake, dmg >= 14 ? 9 : 5);
  burst(820, 250, '#ffb199', dmg >= 14 ? 34 : 20);
  floater(820, 190, `-${dmg}`, '#ff9d7a', dmg >= 14 ? 42 : 32);
  if (blocked) floater(820, 232, `blocked ${blocked}`, '#ffd166', 20);
  log(`${label} dealt ${dmg}${tier ? ` (pressure +${tier})` : ''}.`);
  if (dmg >= 14) sfx.bigHit(); else sfx.hit();
  checkEnemyDown();
}

function hurtPlayer(raw, source) {
  const blocked = Math.min(G.block, raw);
  G.block -= blocked;
  const dmg = raw - blocked;
  G.hull -= dmg;
  hurtFlash = 1;
  shake = Math.max(shake, 8);
  burst(215, 470, '#ff7a59', 24);
  floater(215, 395, dmg > 0 ? `-${dmg} HULL` : 'BLOCKED!', dmg > 0 ? '#ff8a70' : '#ffd166', 30);
  log(blocked ? `${source}: ${raw}, block ate ${blocked}.` : `${source}: ${dmg} to your hull.`);
  if (dmg > 0) sfx.hurt(); else sfx.block();
  if (G.hull <= 0) {
    G.hull = 0;
    screen = 'lose';
    sfx.lose();
    burst(215, 470, '#ffe1a0', 70, 300);
  }
}

function checkEnemyDown() {
  if (G.enemyHp > 0 || screen !== 'battle') return;
  G.enemyHp = 0;
  G.score += 300 + G.rivalIndex * 150;
  burst(820, 260, '#7bf1d3', 60, 280);
  if (G.rivalIndex >= RIVALS.length - 1) {
    screen = 'win';
    G.score += G.hull * 15;
    sfx.win();
  } else {
    openDraft();
  }
}

function openDraft() {
  screen = 'draft';
  G.draftChoices = shuffle([...DRAFT_POOL]).slice(0, 3);
  sfx.draft();
  log(`${rival().name} defeated. The trench offers a sharper tooth.`);
}

function pickDraft(i) {
  if (i < 3) {
    const id = G.draftChoices[i];
    G.deck.push(id);
    log(`${CARDS[id].name} added to your deck (${G.deck.length} cards).`);
  } else {
    G.hull = Math.min(G.hullMax, G.hull + 12);
    log('Riveted and patched: +12 hull.');
  }
  sfx.play();
  startBattle(G.rivalIndex + 1);
}

function playCard(i) {
  if (screen !== 'battle' || i < 0 || i >= G.hand.length) return;
  const id = G.hand[i];
  const card = CARDS[id];
  if (card.cost > G.oxygen) {
    sfx.deny();
    showBanner('NOT ENOUGH OXYGEN', '#ff9d7a');
    return;
  }
  G.oxygen -= card.cost;
  G.hand.splice(i, 1);
  G.discard.push(id);
  selected = Math.min(selected, Math.max(0, G.hand.length - 1));
  sfx.play();
  // The price of playing anything at all: you sink.
  G.depth += RULES.sinkPerCard + (card.sink || 0);
  if (card.vent) { G.depth = Math.max(120, G.depth - card.vent); sfx.vent(); }
  G.deepest = Math.max(G.deepest, G.depth);
  floater(640, 512, `${G.depth.toLocaleString()} m`, '#6ecbff', 22);

  if (card.block) { G.block += card.block; floater(215, 400, `+${card.block} BLOCK`, '#ffd166', 24); sfx.block(); }
  if (card.heal) {
    G.hull = Math.min(G.hullMax, G.hull + card.heal);
    floater(215, 368, `+${card.heal} HULL`, '#7bf1d3', 24);
  }
  if (card.weak) { G.weak = 2; log(`${rival().name} is dazzled: -${card.weak} damage.`); }
  if (card.vuln) { G.vuln = card.vuln; }
  if (card.oxygen) { G.oxygen += card.oxygen; floater(1120, 560, `+${card.oxygen} O₂`, '#bfe9ff', 26); sfx.bubble(); }
  if (card.dmg) {
    const extra = card.perTier ? card.perTier * pressureTier(G.depth) : 0;
    dealDamage(card.dmg + extra, card.pierce, card.name);
    if (screen !== 'battle') return;
  }
  if (card.draw) { drawCards(card.draw); sfx.draw(); }

  // Suit surge: three of a kind in one turn, once per suit.
  G.played[card.suit]++;
  if (G.played[card.suit] >= RULES.surgeAt && !G.surged[card.suit]) {
    G.surged[card.suit] = true;
    const suit = SUITS[card.suit];
    showBanner(suit.surge, suit.color);
    sfx.surge();
    burst(640, 420, suit.color, 40, 260);
    if (card.suit === 'fang') { dealDamage(8, false, 'FANG SURGE'); if (screen !== 'battle') return; }
    if (card.suit === 'shell') G.block += 10;
    if (card.suit === 'glow') { drawCards(2); G.oxygen += 1; }
    if (card.suit === 'tide') {
      G.depth = Math.max(120, G.depth - 240);
      G.hull = Math.min(G.hullMax, G.hull + 4);
    }
  }
}

function endTurn() {
  if (screen !== 'battle') return;
  sfx.click();
  // The trench collects its rent first.
  const crush = crushDamage(G.depth, rival().safe);
  if (crush > 0) {
    showBanner(`CRUSH DEPTH! -${crush} HULL`, '#ff7a59');
    sfx.crush();
    // Crush ignores block: the water does not care about your plating.
    G.hull -= crush;
    hurtFlash = 1;
    shake = Math.max(shake, 9);
    floater(215, 395, `-${crush} CRUSH`, '#ff8a70', 30);
    log(`The trench crushes you for ${crush} (block ignored).`);
    if (G.hull <= 0) {
      G.hull = 0;
      screen = 'lose';
      sfx.lose();
      return;
    }
  }
  // Discard the hand, then the rival plays its face-up card.
  G.discard.push(...G.hand);
  G.hand = [];
  G.enemyBlock = 0;
  const it = intent();
  G.intentIndex++;
  sfx.enemy();
  const weakCut = G.weak > 0 ? 3 : 0;
  if (it.kind === 'hit') {
    hurtPlayer(Math.max(0, it.n + G.charge - weakCut), `${rival().name} — ${it.label}`);
    G.charge = 0;
  } else if (it.kind === 'guard') {
    G.enemyBlock += it.n;
    floater(820, 200, `+${it.n} BLOCK`, '#ffd166', 26);
    log(`${rival().name} guards (+${it.n} block).`);
  } else if (it.kind === 'charge') {
    G.charge += it.n;
    floater(820, 200, `NEXT HIT +${G.charge}`, '#ff9d7a', 26);
    log(`${rival().name} is winding up (+${it.n}).`);
  } else if (it.kind === 'drag') {
    G.depth += it.n;
    G.deepest = Math.max(G.deepest, G.depth);
    floater(640, 512, `DRAGGED TO ${G.depth.toLocaleString()} m`, '#6ecbff', 26);
    log(`${rival().name} drags you ${it.n} m deeper.`);
    sfx.vent();
  } else if (it.kind === 'ink') {
    log(`${rival().name} stings: your next hand shrinks.`);
    G.oxygenBonus = -1; // a stunned turn: one less oxygen (min handled below)
    showBanner('STUNG! -1 OXYGEN NEXT TURN', '#ff9d7a');
  } else if (it.kind === 'mend') {
    G.enemyHp = Math.min(G.enemyHpMax, G.enemyHp + it.n);
    floater(820, 200, `+${it.n} HP`, '#7bf1d3', 26);
    log(`${rival().name} regrows ${it.n} HP.`);
  }
  if (G.weak > 0) G.weak--;
  if (G.vuln > 0) G.vuln--;
  if (screen !== 'battle') return;
  const bonus = G.oxygenBonus;
  startTurn();
  if (bonus < 0) G.oxygen = Math.max(1, G.oxygen + bonus);
}

// ------------------------------------------------------------- drawing
function bar(x, y, w, h, frac, color, back = 'rgba(6,20,36,0.85)') {
  ctx.fillStyle = back; rr(ctx, x, y, w, h, h / 2); ctx.fill();
  if (frac > 0) {
    ctx.fillStyle = color;
    rr(ctx, x + 2, y + 2, Math.max(h - 4, (w - 4) * Math.min(1, frac)), h - 4, (h - 4) / 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(232,179,75,0.55)'; ctx.lineWidth = 1.6;
  rr(ctx, x, y, w, h, h / 2); ctx.stroke();
}

function button(x, y, w, h, label, action, opts = {}) {
  const hot = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, hot ? '#f2c14e' : '#c98f2e');
  g.addColorStop(1, hot ? '#c98f2e' : '#8a5f16');
  ctx.fillStyle = g; rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = '#ffe1a0'; ctx.lineWidth = hot ? 3 : 2;
  rr(ctx, x, y, w, h, 14); ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 21, '#2e1f04', 'center', 800, 'Verdana, sans-serif');
  buttons.push({ x, y, w, h, action });
  return hot;
}

function panel(x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(4,18,34,${alpha})`;
  rr(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(110,203,255,0.35)'; ctx.lineWidth = 1.6;
  rr(ctx, x, y, w, h, 16); ctx.stroke();
}

// The depth gauge: a vertical ruler on the right edge. The gold band is
// safe water, the red is where the trench starts billing your hull, and
// the brass needle is you. This one widget teaches the whole game.
function drawDepthGauge() {
  const x = 1190, y0 = 96, y1 = 548;
  const maxD = 2800;
  const yOf = (d) => y0 + (Math.min(d, maxD) / maxD) * (y1 - y0);
  panel(x - 14, y0 - 34, 72, y1 - y0 + 76, 0.55);
  text(ctx, 'DEPTH', x + 22, y0 - 18, 13, '#bfe9ff', 'center', 800, 'Verdana, sans-serif');
  const safeY = yOf(rival().safe);
  ctx.fillStyle = 'rgba(123,241,211,0.30)';
  ctx.fillRect(x, y0, 16, safeY - y0);
  ctx.fillStyle = 'rgba(255,80,55,0.42)';
  ctx.fillRect(x, safeY, 16, y1 - safeY);
  ctx.strokeStyle = 'rgba(255,233,138,0.8)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x - 6, safeY); ctx.lineTo(x + 22, safeY); ctx.stroke();
  text(ctx, `safe ${rival().safe}`, x + 8, safeY - 13, 11.5, '#ffe98a', 'center', 700, 'Verdana, sans-serif');
  for (let d = 0; d <= maxD; d += 400) {
    ctx.fillStyle = 'rgba(191,233,255,0.6)';
    ctx.fillRect(x + 16, yOf(d), 7, 1.6);
    text(ctx, `${d}`, x + 27, yOf(d), 10, 'rgba(191,233,255,0.75)', 'left', 400, 'Verdana, sans-serif');
  }
  // needle = you, sinking in real time as you play cards
  const ny = yOf(G.depth);
  const danger = G.depth > rival().safe;
  ctx.fillStyle = danger ? '#ff5a3c' : '#ffe98a';
  ctx.beginPath();
  ctx.moveTo(x - 12, ny); ctx.lineTo(x + 2, ny - 9); ctx.lineTo(x + 2, ny + 9);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(x, ny - 2, 16, 4);
  text(ctx, `${G.depth.toLocaleString()} m`, x + 22, y1 + 24, 17, danger ? '#ff8a70' : '#ffe98a', 'center', 800, 'Verdana, sans-serif');
  const tier = pressureTier(G.depth);
  text(ctx, `PRESSURE +${tier}`, x + 22, y1 + 47, 12.5, '#7bf1d3', 'center', 800, 'Verdana, sans-serif');
}

function drawTopBar() {
  panel(18, 14, 1244, 58, 0.66);
  text(ctx, '⚓ ABYSSAL PRESSURE', 36, 44, 21, '#ffe1a0', 'left', 800);
  // campaign pips: five rivals, beaten ones lit
  for (let i = 0; i < RIVALS.length; i++) {
    const cx = 430 + i * 44;
    ctx.fillStyle = i < G.rivalIndex ? '#7bf1d3' : i === G.rivalIndex ? '#ffe98a' : 'rgba(140,170,200,0.35)';
    ctx.beginPath(); ctx.arc(cx, 43, i === G.rivalIndex ? 11 : 8, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1}`, cx, 44, 12, '#06203a', 'center', 800, 'Verdana, sans-serif');
  }
  text(ctx, `RIVAL ${G.rivalIndex + 1} / 5`, 430, 64, 11, 'rgba(191,233,255,0.8)', 'left', 700, 'Verdana, sans-serif');
  text(ctx, `SCORE ${G.score.toLocaleString()}`, 880, 44, 20, '#bfe9ff', 'right', 800, 'Verdana, sans-serif');
  text(ctx, `TURN ${G.turnInBattle}`, 1010, 44, 17, 'rgba(191,233,255,0.85)', 'right', 700, 'Verdana, sans-serif');
  text(ctx, isMuted() ? 'M: SOUND OFF' : 'M: SOUND ON', 1244, 44, 13, 'rgba(191,233,255,0.7)', 'right', 700, 'Verdana, sans-serif');
}

function drawBattle(t) {
  const r = rival();
  const danger = G.depth > r.safe ? Math.min(1, (G.depth - r.safe) / 320) : 0;
  drawTrench(ctx, t, G.depth, danger);
  ctx.save();
  if (shake > 0.2) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  drawTopBar();

  // --- rival: name, life, intent card, and its face-down hand
  text(ctx, r.name, 740, 104, 33, '#f2f8ff', 'center', 800);
  text(ctx, r.line, 740, 132, 16, 'rgba(191,233,255,0.85)', 'center', 400);
  drawRival(ctx, r.kind, 780, 288, t, enemyFlash, r.kind === 'heart' ? 0.92 : 1);
  bar(600, 438, 360, 26, G.enemyHp / G.enemyHpMax, '#ff5a6e');
  text(ctx, `♥ ${G.enemyHp} / ${G.enemyHpMax}${G.enemyBlock ? `   ⬢ ${G.enemyBlock} BLOCK` : ''}`,
    780, 452, 17, '#ffffff', 'center', 800, 'Verdana, sans-serif');
  if (G.weak > 0) text(ctx, 'DAZZLED: -3 DAMAGE', 700, 482, 13, '#7bf1d3', 'center', 800, 'Verdana, sans-serif');
  if (G.vuln > 0) text(ctx, 'EXPOSED: +2 PER HIT', 940, 482, 13, '#ffb199', 'center', 800, 'Verdana, sans-serif');

  // the rival's hand: face-down, except the next move, face-up and honest
  text(ctx, "RIVAL'S HAND", 1064, 96, 13, 'rgba(191,233,255,0.85)', 'center', 800, 'Verdana, sans-serif');
  for (let i = 0; i < 3; i++) {
    drawCardBack(ctx, 1022 + i * 44, 168, 68, 96, (i - 1) * 0.14);
  }
  const it = intent();
  panel(972, 238, 184, 104, 0.82);
  text(ctx, 'NEXT MOVE', 1064, 260, 13, '#ffb199', 'center', 800, 'Verdana, sans-serif');
  wrap(ctx, it.label, 1064, 290, 168, 20, '#ffffff', 24, 800);
  text(ctx, it.kind === 'hit'
    ? `hits for ${it.n + G.charge}${G.weak > 0 ? ' −3 dazzled' : ''} — block or vent!`
    : it.kind === 'drag' ? 'it pulls you deeper'
    : it.kind === 'ink' ? 'your next turn loses oxygen'
    : it.kind === 'charge' ? 'its next hit grows'
    : it.kind === 'mend' ? 'it heals itself' : 'it armours up',
    1064, 324, 12, 'rgba(191,233,255,0.9)', 'center', 400, 'Verdana, sans-serif');

  // --- you: bathyscaphe, hull, block, oxygen
  drawBathyscaphe(ctx, 215, 452, t, hurtFlash);
  text(ctx, 'YOUR BATHYSCAPHE', 215, 348, 15, '#ffe1a0', 'center', 800, 'Verdana, sans-serif');
  bar(78, 548, 222, 26, G.hull / G.hullMax, G.hull <= 18 ? '#ff5a3c' : '#7bf1d3');
  text(ctx, `HULL ${G.hull} / ${G.hullMax}${G.block ? `   ⬢ ${G.block}` : ''}`,
    189, 562, 16, '#ffffff', 'center', 800, 'Verdana, sans-serif');
  // oxygen bubbles
  text(ctx, 'OXYGEN', 1096, 512, 13, '#bfe9ff', 'center', 800, 'Verdana, sans-serif');
  for (let i = 0; i < Math.max(3, G.oxygen); i++) {
    const bx = 1050 + i * 34, by = 544;
    ctx.fillStyle = i < G.oxygen ? '#bfe9ff' : 'rgba(120,160,190,0.25)';
    ctx.beginPath(); ctx.arc(bx, by, 14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6ecbff'; ctx.lineWidth = 2; ctx.stroke();
    if (i < G.oxygen) {
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath(); ctx.arc(bx - 4, by - 4, 4, 0, Math.PI * 2); ctx.fill();
    }
  }

  // crush warning, impossible to miss
  const crush = crushDamage(G.depth, r.safe);
  if (crush > 0) {
    const pulse = 0.65 + 0.35 * Math.sin(t * 5);
    panel(468, 488, 344, 40, 0.8);
    text(ctx, `⚠ BELOW SAFE DEPTH — CRUSH -${crush} AT TURN END`,
      640, 509, 15.5, `rgba(255,${Math.floor(120 + 60 * pulse)},90,1)`, 'center', 800, 'Verdana, sans-serif');
  } else {
    text(ctx, `safe to ${r.safe.toLocaleString()} m · every card sinks you 40 m · pressure +${pressureTier(G.depth)} damage`,
      640, 509, 15, 'rgba(191,233,255,0.8)', 'center', 400, 'Verdana, sans-serif');
  }

  // --- log, bottom-left above the piles
  panel(18, 86, 308, 118, 0.5);
  G.log.slice(-4).forEach((m, i) => {
    ctx.font = '400 13.5px Verdana, sans-serif';
    ctx.fillStyle = i === G.log.length - 1 ? '#eaf6ff' : 'rgba(191,233,255,0.62)';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(m.length > 43 ? m.slice(0, 42) + '…' : m, 32, 112 + i * 26);
  });
  // deck + discard piles
  drawCardBack(ctx, 70, 736, 58, 80, -0.06, `${G.drawPile.length}`);
  text(ctx, 'DECK', 70, 690, 11, 'rgba(191,233,255,0.8)', 'center', 800, 'Verdana, sans-serif');
  ctx.save();
  ctx.globalAlpha = 0.75;
  drawCardBack(ctx, 150, 736, 58, 80, 0.09, `${G.discard.length}`);
  ctx.restore();
  text(ctx, 'DISCARD', 150, 690, 11, 'rgba(191,233,255,0.8)', 'center', 800, 'Verdana, sans-serif');

  // --- your hand: fanned, hover lifts, number keys printed under each
  const n = G.hand.length;
  const cw = 150, ch = 214;
  const spread = Math.min(154, 770 / Math.max(1, n));
  const x0 = 640 - ((n - 1) * spread) / 2;
  hoverCard = -1;
  const rects = G.hand.map((id, i) => {
    const lift = (i === selected ? 16 : 0);
    return { x: x0 + i * spread, y: 662 - lift, angle: (i - (n - 1) / 2) * 0.045 };
  });
  // topmost card wins the hover
  for (let i = n - 1; i >= 0; i--) {
    const rc = rects[i];
    if (Math.abs(mouse.x - rc.x) < cw / 2 && Math.abs(mouse.y - rc.y) < ch / 2) { hoverCard = i; break; }
  }
  G.hand.forEach((id, i) => {
    const card = CARDS[id];
    const rc = rects[i];
    const lift = i === hoverCard ? 34 : 0;
    drawCard(ctx, card, rc.x, rc.y - lift, cw, ch, {
      angle: i === hoverCard ? 0 : rc.angle,
      dim: card.cost > G.oxygen,
      selected: i === hoverCard || i === selected,
    });
    text(ctx, `${i + 1}`, rc.x, 782, 13, 'rgba(191,233,255,0.75)', 'center', 800, 'Verdana, sans-serif');
  });
  G._handRects = rects.map((rc, i) => ({ ...rc, y: rc.y - (i === hoverCard ? 34 : 0), w: cw, h: ch }));

  // suit surge tracker: three pips per suit, so the combo is always visible
  let sx = 368;
  for (const key of Object.keys(SUITS)) {
    const suit = SUITS[key];
    text(ctx, suit.glyph, sx, 540, 17, suit.color, 'center', 800, 'Verdana, sans-serif');
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = G.played[key] > i ? suit.color : 'rgba(140,170,200,0.3)';
      ctx.beginPath(); ctx.arc(sx + 20 + i * 15, 540, 5.5, 0, Math.PI * 2); ctx.fill();
    }
    sx += 82;
  }
  text(ctx, '3 of a suit = SURGE', 820, 540, 11.5, 'rgba(191,233,255,0.7)', 'left', 400, 'Verdana, sans-serif');

  button(1018, 592, 156, 62, 'END TURN ▸', () => endTurn(), { size: 20 });
  text(ctx, 'E / SPACE', 1096, 672, 12, 'rgba(191,233,255,0.7)', 'center', 700, 'Verdana, sans-serif');

  drawDepthGauge();
  ctx.restore();
  drawFx(t);
}

function drawFx(t) {
  particles = particles.filter((p) => t - p.born < p.life);
  for (const p of particles) {
    const age = t - p.born;
    ctx.globalAlpha = Math.max(0, 1 - age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x + p.vx * age, p.y + p.vy * age - 60 * age * age, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  floaters = floaters.filter((f) => t - f.born < 1.25);
  for (const f of floaters) {
    const age = t - f.born;
    ctx.globalAlpha = Math.max(0, 1 - age / 1.25);
    text(ctx, f.msg, f.x, f.y - age * 52, f.size, f.color, 'center', 800, 'Verdana, sans-serif');
  }
  ctx.globalAlpha = 1;
  if (banner && t < banner.until) {
    const a = Math.min(1, (banner.until - t) / 0.4);
    ctx.globalAlpha = a;
    panel(340, 356, 600, 58, 0.82);
    text(ctx, banner.text, 640, 386, 27, banner.color, 'center', 800, 'Verdana, sans-serif');
    ctx.globalAlpha = 1;
  }
}

function drawTitle(t) {
  drawTrench(ctx, t, 500, 0);
  // the leviathan looms behind the title, mostly silhouette
  ctx.save(); ctx.globalAlpha = 0.5;
  drawRival(ctx, 'leviathan', 1010, 215, t, 0, 1.05);
  ctx.restore();
  drawBathyscaphe(ctx, 158, 452, t, 0);
  text(ctx, 'ABYSSAL', 640, 118, 92, '#f2f8ff', 'center', 800);
  text(ctx, 'P R E S S U R E', 640, 196, 64, '#ffe98a', 'center', 800);
  text(ctx, 'Dive or die by cards.', 640, 252, 30, '#7bf1d3', 'center', 400);
  panel(300, 292, 680, 150, 0.72);
  wrap(ctx, 'Every card you play sinks your bathyscaphe 40 m deeper. Pressure makes every hit heavier — but end a turn below your rated depth and the trench crushes your hull.',
    640, 330, 620, 20, '#eaf6ff', 27);
  wrap(ctx, 'Beat five trench rivals. Their next move is always face-up: you only lose to your own greed.',
    640, 402, 620, 18, 'rgba(191,233,255,0.92)', 24);
  // the five rivals, a promise of the dive
  RIVALS.forEach((r, i) => {
    const cx = 348 + i * 160;
    drawRival(ctx, r.kind, cx, 540, t + i, 0, 0.34);
    text(ctx, `${i + 1}. ${r.name}`, cx, 618, 12, '#ffe1a0', 'center', 800, 'Verdana, sans-serif');
    text(ctx, `${r.depth.toLocaleString()} m · ♥ ${r.hp}`, cx, 640, 12.5, 'rgba(191,233,255,0.85)', 'center', 400, 'Verdana, sans-serif');
  });
  button(490, 676, 300, 66, '▼  BEGIN THE DIVE', () => { audioReady(); sfx.ping(); newRun(); }, { size: 24 });
  text(ctx, 'Click cards or press 1–7 · E ends turn · 3 of a suit surges · M sound · R restart',
    640, 768, 15, 'rgba(191,233,255,0.8)', 'center', 400, 'Verdana, sans-serif');
  drawFx(t);
}

function drawDraft(t) {
  drawTrench(ctx, t, G.depth, 0);
  drawTopBar();
  text(ctx, `${rival().name} DEFEATED`, 640, 130, 44, '#7bf1d3', 'center', 800);
  text(ctx, 'The trench offers a sharper tooth. Choose one card for your deck — or patch the hull.',
    640, 178, 19, '#eaf6ff', 'center', 400);
  G.draftChoices.forEach((id, i) => {
    const cx = 330 + i * 310;
    const hot = Math.abs(mouse.x - cx) < 105 && Math.abs(mouse.y - 420) < 150;
    drawCard(ctx, CARDS[id], cx, 420 - (hot ? 16 : 0), 210, 296, { selected: hot });
    text(ctx, `press ${i + 1}`, cx, 592, 14, 'rgba(191,233,255,0.8)', 'center', 700, 'Verdana, sans-serif');
    buttons.push({ x: cx - 105, y: 272, w: 210, h: 296, action: () => pickDraft(i) });
  });
  button(490, 632, 300, 58, '⬢ REPAIR +12 HULL  (4)', () => pickDraft(3), { size: 19 });
  text(ctx, `Hull ${G.hull} / ${G.hullMax} · deck ${G.deck.length} cards · next: ${RIVALS[G.rivalIndex + 1].name} at ${RIVALS[G.rivalIndex + 1].depth.toLocaleString()} m`,
    640, 728, 16, 'rgba(191,233,255,0.9)', 'center', 400, 'Verdana, sans-serif');
  drawFx(t);
}

function statLine(label, value, y) {
  text(ctx, label, 565, y, 19, 'rgba(191,233,255,0.85)', 'right', 400, 'Verdana, sans-serif');
  text(ctx, value, 600, y, 21, '#ffffff', 'left', 800, 'Verdana, sans-serif');
}

function drawWin(t) {
  drawTrench(ctx, t, 900, 0);
  // dawn through the water: you are coming back up
  const g = ctx.createLinearGradient(0, 0, 0, 420);
  g.addColorStop(0, 'rgba(255,236,170,0.34)');
  g.addColorStop(1, 'rgba(255,236,170,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, 420);
  drawBathyscaphe(ctx, 185, 430, t, 0);
  drawRival(ctx, 'heart', 1062, 350, t, 0, 0.62);
  ctx.save(); ctx.globalAlpha = 0.9;
  text(ctx, '★', 1062, 350, 76, '#ffe98a', 'center', 800, 'Verdana, sans-serif');
  ctx.restore();
  text(ctx, 'THE TRENCH HEART STOPS', 640, 112, 52, '#ffe98a', 'center', 800);
  text(ctx, 'VICTORY — you surface into morning with a story no one will believe.',
    640, 164, 21, '#eaf6ff', 'center', 400);
  panel(340, 206, 600, 252, 0.78);
  statLine('FINAL SCORE', G.score.toLocaleString(), 248);
  statLine('RIVALS BEATEN', '5 / 5', 292);
  statLine('HULL REMAINING', `${G.hull} / ${G.hullMax}`, 336);
  statLine('DEEPEST DIVE', `${G.deepest.toLocaleString()} m`, 380);
  statLine('DAMAGE DEALT', `${G.damageDealt}`, 424);
  button(490, 500, 300, 64, '▼  DIVE AGAIN', () => { audioReady(); newRun(); }, { size: 23 });
  text(ctx, 'Press Enter to dive again', 640, 596, 15, 'rgba(191,233,255,0.8)', 'center', 400, 'Verdana, sans-serif');
  drawFx(t);
}

function drawLose(t) {
  const r = rival();
  drawTrench(ctx, t, 2600, 0.85);
  drawRival(ctx, r.kind, 1046, 340, t, 0, 0.82);
  // the wreck, tilted, lamp dying
  ctx.save();
  ctx.translate(205, 535); ctx.rotate(0.5);
  ctx.globalAlpha = 0.92;
  drawBathyscaphe(ctx, 0, 0, t, 1);
  ctx.restore();
  text(ctx, 'HULL BREACH', 640, 112, 64, '#ff7a59', 'center', 800);
  text(ctx, `The pressure always collects. ${r.name} keeps the trench — this time.`,
    640, 166, 21, '#eaf6ff', 'center', 400);
  panel(340, 206, 600, 252, 0.78);
  statLine('FINAL SCORE', G.score.toLocaleString(), 248);
  statLine('RIVALS BEATEN', `${G.rivalIndex} / 5`, 292);
  statLine('DEEPEST DIVE', `${G.deepest.toLocaleString()} m`, 336);
  statLine('DAMAGE DEALT', `${G.damageDealt}`, 380);
  statLine('TURNS SURVIVED', `${G.turns}`, 424);
  button(490, 500, 300, 64, '▼  DIVE AGAIN', () => { audioReady(); newRun(); }, { size: 23 });
  text(ctx, 'Vent earlier. The kill is not worth the crush. Press Enter to retry.',
    640, 596, 15, 'rgba(191,233,255,0.85)', 'center', 400, 'Verdana, sans-serif');
  drawFx(t);
}

// ------------------------------------------------------------- input
function toGame(e) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / W, rect.height / H);
  const ox = (rect.width - W * scale) / 2;
  const oy = (rect.height - H * scale) / 2;
  return { x: (e.clientX - rect.left - ox) / scale, y: (e.clientY - rect.top - oy) / scale };
}
canvas.addEventListener('pointermove', (e) => { mouse = toGame(e); });
canvas.addEventListener('pointerdown', (e) => {
  audioReady();
  mouse = toGame(e);
  for (const b of buttons) {
    if (mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h) {
      b.action();
      return;
    }
  }
  if (screen === 'battle' && hoverCard >= 0) playCard(hoverCard);
});
window.addEventListener('keydown', (e) => {
  audioReady();
  const k = e.key.toLowerCase();
  if (k === 'm') { toggleMute(); return; }
  if (k === 'r' && screen !== 'title') { newRun(); return; }
  if (screen === 'title' && (k === 'enter' || k === ' ')) { sfx.ping(); newRun(); return; }
  if ((screen === 'win' || screen === 'lose') && (k === 'enter' || k === ' ')) { newRun(); return; }
  if (screen === 'draft') {
    const n = parseInt(k, 10);
    if (n >= 1 && n <= 4) pickDraft(n - 1);
    return;
  }
  if (screen !== 'battle') return;
  if (k === 'e' || k === ' ') { e.preventDefault(); endTurn(); return; }
  if (k === 'arrowleft') selected = Math.max(0, selected - 1);
  else if (k === 'arrowright') selected = Math.min(G.hand.length - 1, selected + 1);
  else if (k === 'enter') playCard(selected);
  else {
    const n = parseInt(k, 10);
    if (n >= 1 && n <= G.hand.length) playCard(n - 1);
  }
});

// ------------------------------------------------------------- poses
function applyShot(name) {
  if (name === 'title') { screen = 'title'; return; }
  if (name === 'battle') {
    const p = BATTLE_POSE;
    G = {
      hull: p.hull, hullMax: p.hullMax, deck: [...STARTER_DECK, 'torpedo', 'lure', 'bulkhead', 'freefall'],
      rivalIndex: p.rivalIndex, score: p.score, turns: 17, damageDealt: p.damageDealt,
      deepest: p.depth, log: [...p.log],
      enemyHp: p.enemyHp, enemyHpMax: RIVALS[p.rivalIndex].hp, enemyBlock: p.enemyBlock,
      intentIndex: 3, charge: 0, weak: 0, vuln: 0, depth: p.depth,
      drawPile: Array(p.deckCount).fill('harpoon'),
      discard: Array(p.discardCount).fill('plate'),
      hand: [...p.hand], turnInBattle: p.turn, oxygen: p.oxygen, block: p.block,
      played: { ...p.playedThisTurn }, surged: {}, oxygenBonus: 0,
    };
    screen = 'battle';
    selected = 1;
    showBanner('FANG SURGE READY — ONE MORE FANG!', SUITS.fang.color);
    banner.until = now() + 999;
    return;
  }
  if (name === 'win') {
    G = {
      hull: WIN_POSE.hull, hullMax: WIN_POSE.hullMax, deck: Array(WIN_POSE.deckSize).fill('harpoon'),
      rivalIndex: 4, score: WIN_POSE.score, turns: WIN_POSE.turns,
      damageDealt: WIN_POSE.damageDealt, deepest: WIN_POSE.deepest, log: [],
    };
    screen = 'win';
    return;
  }
  if (name === 'lose') {
    G = {
      hull: 0, hullMax: LOSE_POSE.hullMax, deck: [...STARTER_DECK],
      rivalIndex: LOSE_POSE.rivalIndex, score: LOSE_POSE.score, turns: LOSE_POSE.turns,
      damageDealt: LOSE_POSE.damageDealt, deepest: LOSE_POSE.deepest, log: [],
      enemyHp: LOSE_POSE.enemyHp, enemyHpMax: RIVALS[4].hp,
    };
    screen = 'lose';
  }
}

// ------------------------------------------------------------- loop
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

const shot = shotFromUrl();
if (shot) applyShot(shot);

function frame() {
  const t = now();
  const scale = Math.min(canvas.width / W, canvas.height / H);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#020814';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, (canvas.width - W * scale) / 2, (canvas.height - H * scale) / 2);
  buttons = [];
  shake *= 0.86;
  enemyFlash = Math.max(0, enemyFlash - 0.045);
  hurtFlash = Math.max(0, hurtFlash - 0.03);
  if (screen === 'title') drawTitle(t);
  else if (screen === 'battle') drawBattle(t);
  else if (screen === 'draft') drawDraft(t);
  else if (screen === 'win') drawWin(t);
  else drawLose(t);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
