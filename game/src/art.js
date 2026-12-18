// art.js — all procedural canvas painting: the trench, the bathyscaphe,
// five rivals, and the cards themselves. No images anywhere; every glow is
// a radial gradient and every creature is a path that breathes with time.

import { SUITS } from './cards.js';

export const W = 1280;
export const H = 800;

export function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function text(ctx, s, x, y, size, color, align = 'center', weight = 700, font = 'Georgia, serif') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

export function wrap(ctx, s, x, y, maxW, size, color, lh = size * 1.28, weight = 400) {
  ctx.font = `${weight} ${size}px Georgia, serif`;
  const words = s.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; }
    else line = t;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => text(ctx, l, x, y + i * lh, size, color, 'center', weight));
  return lines.length * lh;
}

// Deterministic plankton field so screenshots are stable and pretty.
const PLANKTON = [];
{
  let seed = 987654321;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = 0; i < 170; i++) {
    PLANKTON.push({ x: rnd() * W, y: rnd() * H, r: 0.7 + rnd() * 2.1, p: rnd() * Math.PI * 2, s: 2 + rnd() * 7 });
  }
}

// The trench: depth-darkened water, rock walls closing in, drifting snow
// of the deep, and a faint sonar ring expanding from your lamp.
export function drawTrench(ctx, t, depth, danger) {
  const dark = Math.min(1, depth / 2600);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, mix('#0a3a5c', '#02060f', dark));
  g.addColorStop(0.55, mix('#062a47', '#01040a', dark));
  g.addColorStop(1, '#010309');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // god-ray remnants, only near the surface of the dive
  if (dark < 0.55) {
    ctx.save();
    ctx.globalAlpha = (0.55 - dark) * 0.35;
    ctx.fillStyle = '#bfe9ff';
    for (let i = 0; i < 5; i++) {
      const x = 180 + i * 230 + Math.sin(t * 0.12 + i) * 26;
      ctx.beginPath();
      ctx.moveTo(x, 0); ctx.lineTo(x + 90, 0); ctx.lineTo(x + 210, H); ctx.lineTo(x - 40, H);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  // rock walls, jagged and closer the deeper you go
  const squeeze = 60 + dark * 90;
  for (const side of [0, 1]) {
    ctx.beginPath();
    const baseX = side === 0 ? 0 : W;
    const dir = side === 0 ? 1 : -1;
    ctx.moveTo(baseX, 0);
    for (let y = 0; y <= H; y += 46) {
      const jag = squeeze + Math.sin(y * 0.021 + side * 7) * 34 + Math.sin(y * 0.11 + side * 3) * 12;
      ctx.lineTo(baseX + dir * jag, y);
    }
    ctx.lineTo(baseX, H);
    ctx.closePath();
    const rg = ctx.createLinearGradient(baseX, 0, baseX + dir * (squeeze + 70), 0);
    rg.addColorStop(0, '#0d1526');
    rg.addColorStop(1, 'rgba(13,21,38,0)');
    ctx.fillStyle = rg;
    ctx.fill();
  }

  // marine snow
  for (const p of PLANKTON) {
    const y = (p.y + t * p.s) % H;
    const x = p.x + Math.sin(t * 0.4 + p.p) * 9;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.9 + p.p));
    ctx.fillStyle = `rgba(190,235,255,${0.16 * tw + 0.05})`;
    ctx.beginPath(); ctx.arc(x, y, p.r, 0, Math.PI * 2); ctx.fill();
  }

  // danger vignette: the water itself warns you
  if (danger > 0) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.34, W / 2, H / 2, H * 0.85);
    vg.addColorStop(0, 'rgba(255,60,40,0)');
    vg.addColorStop(1, `rgba(255,50,30,${0.28 * danger * (0.6 + 0.4 * pulse)})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }
}

function mix(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(',')})`;
}

// Your bathyscaphe: brass sphere, porthole with a brave silhouette, lamp
// cone, propeller, bubbles. Drawn small at the left of the table; it is
// YOU, and the hull bar above it is your life.
export function drawBathyscaphe(ctx, x, y, t, hurtFlash) {
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 1.1) * 5);
  // lamp cone toward the rival
  const cone = ctx.createRadialGradient(46, -6, 6, 46, -6, 330);
  cone.addColorStop(0, 'rgba(255,236,170,0.30)');
  cone.addColorStop(1, 'rgba(255,236,170,0)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(46, -6); ctx.lineTo(370, -120); ctx.lineTo(370, 96); ctx.closePath(); ctx.fill();
  // float tank
  const tank = ctx.createLinearGradient(0, -64, 0, -18);
  tank.addColorStop(0, '#e8b34b'); tank.addColorStop(1, '#9a6a1e');
  ctx.fillStyle = tank;
  rr(ctx, -58, -64, 116, 40, 20); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  rr(ctx, -58, -36, 116, 7, 3); ctx.fill();
  text(ctx, 'ABYSSAL', 0, -45, 13, '#4a3208', 'center', 800, 'Verdana, sans-serif');
  // struts
  ctx.strokeStyle = '#6e5218'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-34, -24); ctx.lineTo(-22, 6); ctx.moveTo(34, -24); ctx.lineTo(22, 6); ctx.stroke();
  // sphere
  const sph = ctx.createRadialGradient(-16, -8, 8, 0, 22, 62);
  sph.addColorStop(0, hurtFlash > 0 ? '#ffb199' : '#ffe1a0');
  sph.addColorStop(0.55, '#c98f2e');
  sph.addColorStop(1, '#6e4a12');
  ctx.fillStyle = sph;
  ctx.beginPath(); ctx.arc(0, 22, 54, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(60,38,6,0.65)'; ctx.lineWidth = 3; ctx.stroke();
  // rivets
  ctx.fillStyle = 'rgba(70,45,8,0.8)';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(Math.cos(a) * 47, 22 + Math.sin(a) * 47, 2.6, 0, Math.PI * 2); ctx.fill();
  }
  // porthole + captain
  ctx.fillStyle = '#0b2c44';
  ctx.beginPath(); ctx.arc(8, 16, 27, 0, Math.PI * 2); ctx.fill();
  const pg = ctx.createRadialGradient(0, 6, 4, 8, 16, 27);
  pg.addColorStop(0, 'rgba(150,225,255,0.75)'); pg.addColorStop(1, 'rgba(20,80,120,0.15)');
  ctx.fillStyle = pg;
  ctx.beginPath(); ctx.arc(8, 16, 27, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#12344d';
  ctx.beginPath(); ctx.arc(8, 22, 12, 0, Math.PI * 2); ctx.fill(); // head
  ctx.beginPath(); ctx.ellipse(8, 42, 17, 10, 0, Math.PI, 0); ctx.fill(); // shoulders
  ctx.strokeStyle = '#e8b34b'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(8, 16, 27, 0, Math.PI * 2); ctx.stroke();
  // lamp
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(48, -6, 9, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#6e5218'; ctx.lineWidth = 3; ctx.stroke();
  // propeller
  ctx.save();
  ctx.translate(-56, 30); ctx.rotate(t * 9);
  ctx.fillStyle = 'rgba(220,180,90,0.85)';
  for (let i = 0; i < 3; i++) {
    ctx.rotate((Math.PI * 2) / 3);
    ctx.beginPath(); ctx.ellipse(0, -15, 5, 15, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // bubbles from the vent
  ctx.strokeStyle = 'rgba(190,235,255,0.65)'; ctx.lineWidth = 1.6;
  for (let i = 0; i < 6; i++) {
    const bt = (t * 0.35 + i / 6) % 1;
    ctx.beginPath();
    ctx.arc(-30 + Math.sin(bt * 9 + i) * 7, -58 - bt * 92, 2.5 + bt * 4.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- rivals
// Each rival is drawn facing left, toward your lamp, around (0,0) in a box
// roughly 380x300. `flash` whitens it when hit; `t` makes it breathe.

export function drawRival(ctx, kind, x, y, t, flash, scale = 1) {
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 0.9) * 7);
  ctx.scale(scale, scale);
  const glow = ctx.createRadialGradient(0, 0, 20, 0, 0, 250);
  glow.addColorStop(0, 'rgba(110,220,255,0.16)');
  glow.addColorStop(1, 'rgba(110,220,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-260, -210, 520, 420);
  if (kind === 'eel') drawEel(ctx, t, flash);
  else if (kind === 'isopod') drawIsopod(ctx, t, flash);
  else if (kind === 'jelly') drawJelly(ctx, t, flash);
  else if (kind === 'leviathan') drawLeviathan(ctx, t, flash);
  else drawHeart(ctx, t, flash);
  ctx.restore();
}

function bodyFill(ctx, c1, c2, flash) {
  if (flash > 0.4) return '#ffffff';
  const g = ctx.createLinearGradient(0, -130, 0, 130);
  g.addColorStop(0, c1); g.addColorStop(1, c2);
  return g;
}

function drawEel(ctx, t, flash) {
  // a long glass ribbon of a body, organs glowing through it
  ctx.lineCap = 'round';
  for (const [wdt, col] of [[54, 'rgba(150,225,255,0.20)'], [34, 'rgba(190,240,255,0.30)']]) {
    ctx.strokeStyle = flash > 0.4 ? '#fff' : col;
    ctx.lineWidth = wdt;
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const px = -150 + i * 14;
      const py = Math.sin(i * 0.55 + t * 2.2) * 42 - i * 1.1;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  // glowing spine + organs
  for (let i = 1; i < 22; i += 2) {
    const px = -150 + i * 14;
    const py = Math.sin(i * 0.55 + t * 2.2) * 42 - i * 1.1;
    ctx.fillStyle = i % 4 === 1 ? 'rgba(255,122,89,0.9)' : 'rgba(123,241,211,0.9)';
    ctx.beginPath(); ctx.arc(px, py, i % 4 === 1 ? 7 : 4.5, 0, Math.PI * 2); ctx.fill();
  }
  // head: jaw, needle teeth, one huge eye
  const hy = Math.sin(t * 2.2) * 42;
  ctx.fillStyle = flash > 0.4 ? '#fff' : 'rgba(200,242,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-158, hy, 44, 27, -0.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#dff7ff';
  for (let i = 0; i < 7; i++) {
    const tx = -196 + i * 9;
    ctx.beginPath(); ctx.moveTo(tx, hy + 10); ctx.lineTo(tx + 4, hy + 26); ctx.lineTo(tx + 8, hy + 10); ctx.fill();
    ctx.beginPath(); ctx.moveTo(tx, hy - 14); ctx.lineTo(tx + 4, hy - 27); ctx.lineTo(tx + 8, hy - 14); ctx.fill();
  }
  ctx.fillStyle = '#062a47';
  ctx.beginPath(); ctx.arc(-168, hy - 8, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7bf1d3';
  ctx.beginPath(); ctx.arc(-171, hy - 11, 4, 0, Math.PI * 2); ctx.fill();
}

function drawIsopod(ctx, t, flash) {
  // segmented iron shell, too many legs, antennae tasting the water
  ctx.strokeStyle = flash > 0.4 ? '#fff' : '#8a94a8';
  ctx.lineWidth = 7; ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const lx = -110 + i * 36;
    const kick = Math.sin(t * 5 + i * 1.3) * 12;
    ctx.beginPath(); ctx.moveTo(lx, 62); ctx.lineTo(lx - 18, 104 + kick); ctx.lineTo(lx - 34, 128 + kick); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(lx, -62); ctx.lineTo(lx - 14, -96 - kick); ctx.stroke();
  }
  for (let i = 6; i >= 0; i--) {
    const sx = -128 + i * 40;
    const sh = 118 - Math.abs(i - 2.4) * 13;
    ctx.fillStyle = bodyFill(ctx, i % 2 ? '#5b6a85' : '#71809c', '#2c3648', flash);
    ctx.beginPath(); ctx.ellipse(sx, 0, 30, sh, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(10,16,28,0.55)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = 'rgba(255,209,102,0.5)';
    ctx.beginPath(); ctx.ellipse(sx - 8, -sh * 0.45, 9, 16, 0.3, 0, Math.PI * 2); ctx.fill();
  }
  // face plate + eyes + mandibles
  ctx.fillStyle = bodyFill(ctx, '#8494b0', '#39455c', flash);
  ctx.beginPath(); ctx.ellipse(-152, 0, 34, 62, 0, 0, Math.PI * 2); ctx.fill();
  for (const ey of [-26, 26]) {
    ctx.fillStyle = '#0a1420';
    ctx.beginPath(); ctx.arc(-168, ey, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(-172, ey - 3, 4.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = '#d7deeb'; ctx.lineWidth = 6;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-178, s * 30);
    ctx.quadraticCurveTo(-216, s * 52, -228, s * 14 + Math.sin(t * 3) * 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-160, s * 54);
    ctx.quadraticCurveTo(-220, s * 96, -262, s * 88 + Math.sin(t * 1.7 + s) * 10);
    ctx.lineWidth = 4; ctx.stroke(); ctx.lineWidth = 6;
  }
}

function drawJelly(ctx, t, flash) {
  const pulse = 1 + Math.sin(t * 2.4) * 0.06;
  // tentacles first, a choir of them
  for (let i = 0; i < 15; i++) {
    const tx = -128 + i * 18;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,150,200,0.75)' : 'rgba(160,190,255,0.6)';
    ctx.lineWidth = i % 3 === 0 ? 5 : 3;
    ctx.beginPath(); ctx.moveTo(tx, 18);
    for (let sIdx = 1; sIdx <= 6; sIdx++) {
      ctx.lineTo(tx + Math.sin(t * 2 + i * 0.8 + sIdx * 0.9) * (8 + sIdx * 4), 18 + sIdx * 30);
    }
    ctx.stroke();
    // a tiny mouth-light at each tip: the choir
    const tipX = tx + Math.sin(t * 2 + i * 0.8 + 5.4) * 32;
    ctx.fillStyle = 'rgba(255,220,240,0.95)';
    ctx.beginPath(); ctx.arc(tipX, 198, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  // bell
  ctx.save(); ctx.scale(pulse, 2 - pulse > 1 ? 1 / pulse : 1);
  const bell = ctx.createRadialGradient(-40, -70, 20, 0, -10, 180);
  bell.addColorStop(0, flash > 0.4 ? '#ffffff' : 'rgba(255,205,235,0.95)');
  bell.addColorStop(0.6, 'rgba(200,140,255,0.55)');
  bell.addColorStop(1, 'rgba(120,90,255,0.18)');
  ctx.fillStyle = bell;
  ctx.beginPath();
  ctx.moveTo(-150, 26);
  ctx.bezierCurveTo(-150, -110, -70, -152, 0, -152);
  ctx.bezierCurveTo(80, -152, 150, -104, 150, 26);
  for (let i = 0; i < 6; i++) {
    ctx.quadraticCurveTo(125 - i * 50, 52, 100 - i * 50, 26);
  }
  ctx.closePath(); ctx.fill();
  // inner organs / faces
  for (let i = 0; i < 5; i++) {
    const ox = -88 + i * 44, oy = -66 + Math.sin(t * 2 + i * 2) * 8;
    ctx.fillStyle = 'rgba(255,120,190,0.65)';
    ctx.beginPath(); ctx.ellipse(ox, oy, 17, 26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a0a2e';
    ctx.beginPath(); ctx.ellipse(ox, oy + 8, 6, 9 + Math.sin(t * 3 + i) * 3, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawLeviathan(ctx, t, flash) {
  // mostly silhouette and teeth: the water is afraid of it
  ctx.fillStyle = bodyFill(ctx, '#274b63', '#081826', flash);
  ctx.beginPath();
  ctx.moveTo(-196, 26);
  ctx.bezierCurveTo(-190, -78, -90, -118, 10, -112);
  ctx.bezierCurveTo(120, -106, 196, -56, 210, 6);
  ctx.bezierCurveTo(150, 66, 40, 92, -60, 84);
  ctx.bezierCurveTo(-140, 78, -188, 62, -196, 26);
  ctx.closePath(); ctx.fill();
  // dorsal spines
  ctx.fillStyle = flash > 0.4 ? '#fff' : '#17364c';
  for (let i = 0; i < 7; i++) {
    const sx = -120 + i * 46, sy = -104 + Math.abs(i - 3) * 9;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 16, sy - 44 - Math.sin(t * 2 + i) * 4); ctx.lineTo(sx + 32, sy + 4); ctx.fill();
  }
  // tail fluke
  ctx.beginPath();
  ctx.moveTo(202, 0); ctx.lineTo(272, -62 + Math.sin(t * 1.8) * 12); ctx.lineTo(258, 4);
  ctx.lineTo(274, 66 + Math.sin(t * 1.8) * 12); ctx.closePath(); ctx.fill();
  // the maw: a crescent of teeth, opening slowly
  const gape = 26 + Math.sin(t * 1.1) * 12;
  ctx.fillStyle = '#3d0d16';
  ctx.beginPath(); ctx.ellipse(-158, 30, 62, gape, 0.12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f4ead2';
  for (let i = 0; i < 9; i++) {
    const tx = -208 + i * 13;
    ctx.beginPath(); ctx.moveTo(tx, 30 - gape + 8); ctx.lineTo(tx + 6, 30 - gape + 34); ctx.lineTo(tx + 12, 30 - gape + 8); ctx.fill();
    ctx.beginPath(); ctx.moveTo(tx, 30 + gape - 8); ctx.lineTo(tx + 6, 30 + gape - 32); ctx.lineTo(tx + 12, 30 + gape - 8); ctx.fill();
  }
  // lure light + eye
  ctx.strokeStyle = '#3d6a86'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-120, -96); ctx.quadraticCurveTo(-190, -150, -228, -118 + Math.sin(t * 2) * 8); ctx.stroke();
  const lg = ctx.createRadialGradient(-230, -116, 2, -230, -116, 44);
  lg.addColorStop(0, 'rgba(190,255,230,1)'); lg.addColorStop(1, 'rgba(123,241,211,0)');
  ctx.fillStyle = lg;
  ctx.beginPath(); ctx.arc(-230, -116 + Math.sin(t * 2) * 8, 44, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff6d8';
  ctx.beginPath(); ctx.ellipse(-128, -52, 17, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffb703';
  ctx.beginPath(); ctx.arc(-130, -52, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0a1420';
  ctx.beginPath(); ctx.arc(-132, -52, 4.5, 0, Math.PI * 2); ctx.fill();
  // glowing flank spots
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = `rgba(123,241,211,${0.5 + 0.4 * Math.sin(t * 3 + i * 1.4)})`;
    ctx.beginPath(); ctx.arc(-60 + i * 34, 44 - Math.sin(i) * 10, 4.5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawHeart(ctx, t, flash) {
  const beat = 1 + Math.max(0, Math.sin(t * 3.4)) ** 3 * 0.09;
  ctx.save(); ctx.scale(beat, beat);
  // arteries reaching into the dark
  ctx.strokeStyle = flash > 0.4 ? '#fff' : '#7a1f33';
  ctx.lineCap = 'round';
  for (const [x2, y2, wdt] of [[-230, -120, 26], [-250, 30, 20], [190, -150, 30], [240, 60, 22], [60, -190, 24], [-60, 180, 18]]) {
    ctx.lineWidth = wdt;
    ctx.beginPath(); ctx.moveTo(0, -40);
    ctx.quadraticCurveTo(x2 * 0.5, y2 * 0.4 - 30, x2, y2 + Math.sin(t * 2 + x2) * 8);
    ctx.stroke();
  }
  // the heart itself
  const hg = ctx.createRadialGradient(-46, -66, 24, 0, 0, 190);
  hg.addColorStop(0, flash > 0.4 ? '#ffffff' : '#ff8fa3');
  hg.addColorStop(0.45, '#d63a55');
  hg.addColorStop(1, '#5c1024');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.moveTo(0, 148);
  ctx.bezierCurveTo(-168, 44, -152, -96, -72, -112);
  ctx.bezierCurveTo(-28, -120, -4, -92, 0, -66);
  ctx.bezierCurveTo(6, -94, 34, -122, 76, -110);
  ctx.bezierCurveTo(154, -88, 164, 46, 0, 148);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(40,4,14,0.6)'; ctx.lineWidth = 4; ctx.stroke();
  // veins of light
  ctx.strokeStyle = 'rgba(255,205,215,0.55)'; ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(-90 + i * 34, -70 + (i % 3) * 22);
    ctx.quadraticCurveTo(-60 + i * 30, 10, -16 + i * 12, 96 - i * 8);
    ctx.stroke();
  }
  // one eye, in the middle, that has seen the surface exactly never
  ctx.fillStyle = '#fff4f6';
  ctx.beginPath(); ctx.ellipse(0, -18, 40, 27, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5c1024';
  ctx.beginPath(); ctx.arc(Math.sin(t * 0.7) * 9, -18, 15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#12030a';
  ctx.beginPath(); ctx.arc(Math.sin(t * 0.7) * 9, -18, 7, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // sonar rings it emits
  for (let i = 0; i < 3; i++) {
    const rt = (t * 0.4 + i / 3) % 1;
    ctx.strokeStyle = `rgba(255,143,163,${0.35 * (1 - rt)})`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 90 + rt * 190, 0, Math.PI * 2); ctx.stroke();
  }
}

// ---------------------------------------------------------------- cards
// A card is a brass-rimmed porthole plate: suit colour band, big glyph,
// oxygen bubbles for cost, name, rules text, and the sink warning every
// card carries ("▼40 m") — the price of playing anything at all.

export function drawCard(ctx, card, x, y, w, h, opts = {}) {
  const suit = SUITS[card.suit];
  ctx.save();
  ctx.translate(x, y);
  if (opts.angle) ctx.rotate(opts.angle);
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  // shadow + body
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  rr(ctx, -w / 2 + 4, -h / 2 + 8, w, h, 16); ctx.fill();
  const bg = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  bg.addColorStop(0, '#f7ecd2');
  bg.addColorStop(0.5, '#efe0bd');
  bg.addColorStop(1, '#e2cd9c');
  ctx.fillStyle = opts.dim ? '#b8ab8c' : bg;
  rr(ctx, -w / 2, -h / 2, w, h, 16); ctx.fill();
  ctx.strokeStyle = opts.selected ? '#ffe98a' : '#8a6a2a';
  ctx.lineWidth = opts.selected ? 5 : 3;
  rr(ctx, -w / 2, -h / 2, w, h, 16); ctx.stroke();
  // suit band
  ctx.save();
  rr(ctx, -w / 2, -h / 2, w, h, 16); ctx.clip();
  const band = ctx.createLinearGradient(0, -h / 2, 0, -h / 2 + h * 0.44);
  band.addColorStop(0, suit.color);
  band.addColorStop(1, suit.deep);
  ctx.fillStyle = band;
  ctx.fillRect(-w / 2, -h / 2, w, h * 0.44);
  // big glyph watermark + centre emblem
  text(ctx, suit.glyph, 0, -h / 2 + h * 0.23, h * 0.34, 'rgba(255,255,255,0.92)', 'center', 800, 'Verdana, sans-serif');
  text(ctx, suit.glyph, w / 2 - 16, h / 2 - 18, 22, 'rgba(90,64,20,0.35)', 'center', 800, 'Verdana, sans-serif');
  ctx.restore();
  // cost bubbles
  for (let i = 0; i < Math.max(1, card.cost); i++) {
    const bx = -w / 2 + 17 + i * 21, by = -h / 2 + 17;
    ctx.fillStyle = card.cost === 0 ? 'rgba(255,255,255,0.35)' : '#bfe9ff';
    ctx.beginPath(); ctx.arc(bx, by, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#144a73'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(bx - 3, by - 3, 3, 0, Math.PI * 2); ctx.fill();
  }
  if (card.cost === 0) text(ctx, '0', -w / 2 + 17, -h / 2 + 18, 13, '#144a73', 'center', 800, 'Verdana, sans-serif');
  // suit name, top right
  text(ctx, suit.name, w / 2 - 10, -h / 2 + 18, 13, 'rgba(255,255,255,0.95)', 'right', 800, 'Verdana, sans-serif');
  // name + text
  const nameSize = w > 150 ? 19 : 16;
  wrap(ctx, card.name.toUpperCase(), 0, -h / 2 + h * 0.52, w - 18, nameSize, '#3a2a10', nameSize * 1.12, 800);
  wrap(ctx, card.text, 0, -h / 2 + h * 0.68, w - 20, w > 150 ? 15.5 : 13.5, '#54401c', 19, 400);
  // the price of playing: you sink
  text(ctx, '▼ sinks 40 m', 0, h / 2 - 15, 12.5, '#8a4a2a', 'center', 700, 'Verdana, sans-serif');
  ctx.restore();
}

// A face-down card: the rival's hand. Brass back, sonar rings, a question
// the trench is about to answer.
export function drawCardBack(ctx, x, y, w, h, angle = 0, label = '') {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(angle);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  rr(ctx, -w / 2 + 3, -h / 2 + 6, w, h, 13); ctx.fill();
  const bg = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  bg.addColorStop(0, '#123a5c'); bg.addColorStop(1, '#061a2e');
  ctx.fillStyle = bg;
  rr(ctx, -w / 2, -h / 2, w, h, 13); ctx.fill();
  ctx.strokeStyle = '#c98f2e'; ctx.lineWidth = 3;
  rr(ctx, -w / 2, -h / 2, w, h, 13); ctx.stroke();
  ctx.strokeStyle = 'rgba(123,241,211,0.5)'; ctx.lineWidth = 2;
  for (const r of [14, 26, 38]) {
    ctx.beginPath(); ctx.arc(0, -6, r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#7bf1d3';
  ctx.beginPath(); ctx.arc(0, -6, 5, 0, Math.PI * 2); ctx.fill();
  if (label) text(ctx, label, 0, h / 2 - 16, 12, '#bfe9ff', 'center', 800, 'Verdana, sans-serif');
  ctx.restore();
}
