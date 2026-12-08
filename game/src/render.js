// Rendering: a neon rooftop pitch above a night city — skyline, animated
// crowd tiers, banners, floodlights, the metro track below, weather,
// kit-patterned players with run cycles, ball trail, confetti and gusts.
import { VIEW_W, VIEW_H, PITCH, SCREEN_PITCH, sx, sy, clamp, makeRng } from './config.js';

const rng = makeRng(20261207);
const BUILDINGS = Array.from({ length: 46 }, (_, i) => ({
  x: i * 29 + rng() * 8, w: 20 + rng() * 22, h: 34 + rng() * 74,
  hue: ['#131a33', '#1a1430', '#0f2233', '#221431'][(rng() * 4) | 0],
  windows: Array.from({ length: 26 }, () => ({ dx: rng(), dy: rng(),
    c: ['#ffd60a', '#00e5ff', '#ff7bce', '#ffffff'][(rng() * 4) | 0], on: rng() < 0.72 })),
}));
const CROWD = Array.from({ length: 2600 }, () => ({
  x: rng(), y: rng(), c: ['#8a93b8', '#5f74b8', '#c9d4ff', '#ffd60a', '#e63946', '#00b4d8', '#f1faee', '#ff7b00'][(rng() * 8) | 0],
  phase: rng() * 6.28,
}));
const STARS = Array.from({ length: 130 }, () => ({ x: rng() * VIEW_W, y: rng() * 90, r: rng() * 1.4 + 0.4 }));
const RAIN = Array.from({ length: 240 }, () => ({ x: rng() * VIEW_W, y: rng() * VIEW_H, v: 520 + rng() * 320 }));

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
export function panel(ctx, x, y, w, h, fill = 'rgba(8,12,28,0.88)', stroke = 'rgba(0,229,255,0.55)') {
  roundRect(ctx, x, y, w, h, 10); ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.stroke();
}
export function text(ctx, str, x, y, size = 16, color = '#fff', align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}

function drawSkyline(ctx, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, 150);
  grad.addColorStop(0, '#070b24'); grad.addColorStop(0.65, '#14204a'); grad.addColorStop(1, '#2a1a4e');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  for (const s of STARS) { ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 2 + s.x);
    ctx.fillStyle = '#cfe8ff'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.29); ctx.fill(); }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#f4f1de'; ctx.beginPath(); ctx.arc(1186, 40, 19, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#14204a'; ctx.beginPath(); ctx.arc(1196, 34, 16, 0, 6.29); ctx.fill();
  for (const b of BUILDINGS) {
    ctx.fillStyle = b.hue; ctx.fillRect(b.x, 128 - b.h, b.w, b.h);
    for (const w of b.windows) if (w.on) {
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(time * 1.3 + w.dx * 20);
      ctx.fillStyle = w.c; ctx.fillRect(b.x + 2 + w.dx * (b.w - 5), 128 - b.h + 4 + w.dy * (b.h - 9), 2.6, 3.4);
    }
    ctx.globalAlpha = 1;
  }
  // Neon signs on the towers.
  const signs = [['ROOF LEAGUE', 150, 52, '#00e5ff'], ['METRO ↓', 470, 38, '#ffd60a'],
    ['SKY DERBY', 790, 56, '#ff7bce'], ['HOTEL LUMEN', 1050, 42, '#06d6a0']];
  for (const [label, x, y, c] of signs) {
    ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = 14;
    text(ctx, label, x, y, 17, c, 'center', 900); ctx.restore();
  }
}

function crowdTier(ctx, x, y, w, h, time, excitement, seedOffset) {
  ctx.fillStyle = '#101736'; ctx.fillRect(x, y, w, h);
  const n = Math.floor(w * h / 95);
  for (let i = 0; i < n; i++) {
    const c = CROWD[(i * 7 + seedOffset) % CROWD.length];
    const bounce = Math.abs(Math.sin(time * (3 + excitement * 6) + c.phase)) * (1 + excitement * 3.4);
    ctx.fillStyle = c.c;
    ctx.beginPath(); ctx.arc(x + c.x * w, y + 4 + c.y * (h - 8) - bounce, 1.75, 0, 6.29); ctx.fill();
  }
}

function drawStandsAndTrack(ctx, match) {
  const t = match.time, ex = match.crowdLevel;
  crowdTier(ctx, 0, 76, 84, 52, t, ex, 0); crowdTier(ctx, 1196, 76, 84, 52, t, ex, 300);
  crowdTier(ctx, 0, 640, VIEW_W, 40, t, ex, 900);         // bottom tier
  crowdTier(ctx, 0, 128, 84, 512, t, ex, 400);            // left tier
  crowdTier(ctx, 1196, 128, 84, 512, t, ex, 1400);        // right tier
  // Banner boards with both clubs + mottos.
  const [a, b] = match.teams;
  const boards = [
    [`${a.club.short} — ${a.club.motto}`, a.club.primary, '#0b1026'],
    ['ROOFTOP DERBY', '#00e5ff', '#0b1026'],
    [`${b.club.short} — ${b.club.motto}`, b.club.primary, '#0b1026'],
    ['MIND THE TRAIN-WIND', '#ffd60a', '#0b1026'],
  ];
  boards.forEach(([label, bg, fg], i) => {
    const x = 86 + i * 277;
    ctx.fillStyle = bg; roundRect(ctx, x, 104, 268, 22, 5); ctx.fill();
    text(ctx, label, x + 134, 115, label.length > 30 ? 11 : 13.5, fg, 'center', 900);
  });
  const countBoards = [
    '⚽ 11v11 · 8 CLUBS · 144 PLAYERS',
    '6 FORMATIONS · 5 MENTALITIES',
    '4 SKILL MOVES · 6 SET PIECES',
    'LEAGUE · 4 DERBIES · VAR · CUP',
  ];
  countBoards.forEach((label, i) => {
    const x = 86 + i * 277;
    ctx.fillStyle = i % 2 ? '#0b1026' : boards[i][1];
    roundRect(ctx, x, 642, 268, 20, 5); ctx.fill();
    text(ctx, label, x + 134, 652, 12, i % 2 ? '#9be7ff' : boards[i][2], 'center', 900);
  });
  // Elevated metro track beside the roof — the train-wind source, always visible.
  ctx.fillStyle = '#0a0d1f'; ctx.fillRect(84, 76, 1112, 26);
  ctx.strokeStyle = '#3d4a7a'; ctx.lineWidth = 2.4;
  for (const ry of [84, 95]) { ctx.beginPath(); ctx.moveTo(84, ry); ctx.lineTo(1196, ry); ctx.stroke(); }
  ctx.fillStyle = '#232c52';
  for (let x = 90; x < 1190; x += 26) ctx.fillRect(x, 80, 12, 18);
  if (match.train.state !== 'gust')
    text(ctx, '🚇 METRO LINE 9 — ELEVATED PAST THE ROOF · ITS GUST PUSHES THE BALL', 640, 89.5, 11.5, '#7d92cc', 'center', 800);
  drawTrain(ctx, match);
  // Floodlight pylons.
  for (const [x, y] of [[44, 118], [1236, 118], [44, 650], [1236, 650]]) {
    ctx.strokeStyle = '#46538c'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x, y + 26); ctx.lineTo(x, y - 18); ctx.stroke();
    const glow = ctx.createRadialGradient(x, y - 24, 2, x, y - 24, 90);
    glow.addColorStop(0, 'rgba(255,250,200,0.5)'); glow.addColorStop(1, 'rgba(255,250,200,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y - 24, 90, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff8d6'; roundRect(ctx, x - 17, y - 34, 34, 18, 4); ctx.fill();
    ctx.fillStyle = '#8a93b8';
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++)
      ctx.fillRect(x - 13 + c * 7.4, y - 30 + r * 7.4, 5, 5);
  }
}

function drawTrain(ctx, match) {
  const tr = match.train;
  if (tr.state !== 'gust') return;
  const x = tr.x;
  for (let car = 0; car < 5; car++) {
    const cx = x + car * 118 * (tr.dir > 0 ? 1 : -1) - (tr.dir > 0 ? 0 : 108);
    const grad = ctx.createLinearGradient(cx, 77, cx, 101);
    grad.addColorStop(0, '#e8ecf7'); grad.addColorStop(0.5, '#9fb2d8'); grad.addColorStop(1, '#5f74b8');
    ctx.fillStyle = grad; roundRect(ctx, cx, 77, 108, 24, 7); ctx.fill();
    ctx.fillStyle = '#e63946'; ctx.fillRect(cx, 93, 108, 5);
    ctx.fillStyle = '#ffe9a8';
    for (let w = 0; w < 6; w++) ctx.fillRect(cx + 8 + w * 16.5, 81, 12, 9);
    text(ctx, 'LINE 9', cx + 54, 86, 8, '#24305e', 'center', 900);
  }
  ctx.save(); ctx.shadowColor = '#fff6c9'; ctx.shadowBlur = 22;
  ctx.fillStyle = '#fff6c9';
  ctx.beginPath(); ctx.arc(tr.dir > 0 ? x + 592 : x - 592, 89, 6, 0, 6.29); ctx.fill();
  ctx.restore();
}

function drawPitch(ctx, match) {
  const { x, y, w, h } = SCREEN_PITCH;
  ctx.save();
  ctx.shadowColor = 'rgba(0,229,255,0.65)'; ctx.shadowBlur = 26;
  ctx.fillStyle = '#0d5c36'; ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
  ctx.restore();
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 ? '#17a35a' : '#11914e';
    ctx.fillRect(x + (w / 14) * i, y, w / 14 + 1, h);
  }
  // Sheen so the roof pitch reads wet-neon under floodlights.
  const sheen = ctx.createLinearGradient(x, y, x + w, y + h);
  sheen.addColorStop(0, 'rgba(0,229,255,0.10)'); sheen.addColorStop(0.5, 'rgba(255,255,255,0.03)');
  sheen.addColorStop(1, 'rgba(157,78,221,0.10)');
  ctx.fillStyle = sheen; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 2.4;
  ctx.strokeRect(x, y, w, h);
  ctx.beginPath(); ctx.moveTo(sx(52.5), y); ctx.lineTo(sx(52.5), y + h); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(sx(52.5), sy(34), 9.15 * w / 105, 9.15 * h / 68, 0, 0, 6.29); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx(52.5), sy(34), 3.4, 0, 6.29); ctx.fill();
  for (const side of [0, 1]) {
    const gx = side === 0 ? 0 : 105, dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(sx(gx), sx(gx + dir * PITCH.boxDepth)), sy(34 - PITCH.boxWidth / 2),
      PITCH.boxDepth * w / 105, PITCH.boxWidth * h / 68);
    ctx.strokeRect(Math.min(sx(gx), sx(gx + dir * PITCH.sixDepth)), sy(34 - PITCH.sixWidth / 2),
      PITCH.sixDepth * w / 105, PITCH.sixWidth * h / 68);
    ctx.beginPath(); ctx.arc(sx(gx + dir * PITCH.penaltySpot), sy(34), 3.2, 0, 6.29); ctx.fill();
    ctx.beginPath();
    ctx.ellipse(sx(gx + dir * PITCH.penaltySpot), sy(34), 9.15 * w / 105, 9.15 * h / 68, 0,
      side === 0 ? -0.93 : Math.PI - 0.93, side === 0 ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
    // Goal frame + net.
    const nx = sx(gx) - (side === 0 ? 26 : -2);
    ctx.fillStyle = 'rgba(220,240,255,0.20)'; ctx.fillRect(nx, sy(34 - 3.66), 24, 7.32 * h / 68);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 0.8;
    for (let i = 0; i <= 4; i++) { ctx.beginPath();
      ctx.moveTo(nx + i * 6, sy(34 - 3.66)); ctx.lineTo(nx + i * 6, sy(34 + 3.66)); ctx.stroke(); }
    for (let i = 0; i <= 6; i++) { ctx.beginPath();
      ctx.moveTo(nx, sy(34 - 3.66) + i * (7.32 * h / 68) / 6);
      ctx.lineTo(nx + 24, sy(34 - 3.66) + i * (7.32 * h / 68) / 6); ctx.stroke(); }
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(sx(gx), sy(34 - 3.66)); ctx.lineTo(sx(gx), sy(34 + 3.66)); ctx.stroke();
    ctx.fillStyle = '#ffd60a';
    for (const gy of [34 - 3.66, 34 + 3.66]) { ctx.beginPath(); ctx.arc(sx(gx), sy(gy), 4.2, 0, 6.29); ctx.fill(); }
  }
  for (const [cx, cy] of [[0, 0], [105, 0], [0, 68], [105, 68]]) {
    ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(sx(cx), sy(cy), 11, 8, 0, 0, 6.29); ctx.stroke();
    ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(sx(cx), sy(cy)); ctx.lineTo(sx(cx), sy(cy) + (cy === 0 ? -13 : 13)); ctx.stroke();
  }
}

function drawPlayer(ctx, match, p) {
  const club = match.teams[p.team].club;
  const x = sx(p.x), y = sy(p.y);
  const speed = Math.hypot(p.vx, p.vy);
  const bob = Math.abs(Math.sin(p.runPhase * 3.2)) * clamp(speed / 7, 0, 1) * 2.2;
  const diveLean = p.dive > 0 ? p.diveDir * 9 : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(x + 3, y + 13, 11, 4.4, 0, 0, 6.29); ctx.fill();
  if (p === match.controlled && p.team === 0 && match.phase === 'play') {
    ctx.strokeStyle = '#00e5ff'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(x, y + 12, 15, 6, 0, 0, 6.29); ctx.stroke();
    ctx.strokeStyle = p.stamina > 0.3 ? '#06d6a0' : '#e63946';
    ctx.beginPath(); ctx.ellipse(x, y + 12, 15, 6, 0, -Math.PI / 2, -Math.PI / 2 + p.stamina * 6.28); ctx.stroke();
  }
  if (match.ball.owner === p) {
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath(); ctx.moveTo(x, y - 27); ctx.lineTo(x - 6, y - 36); ctx.lineTo(x + 6, y - 36);
    ctx.closePath(); ctx.fill();
  }
  ctx.save(); ctx.translate(x + diveLean, y - bob); ctx.scale(1.24, 1.24);
  if (p.dive > 0) ctx.rotate(p.diveDir * 0.85);
  // Legs in run cycle, boots, socks.
  const swing = Math.sin(p.runPhase * 3.2) * clamp(speed / 6, 0, 1) * 7;
  ctx.strokeStyle = p.skin; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-3.4, 6); ctx.lineTo(-3.4 + swing, 14); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(3.4, 6); ctx.lineTo(3.4 - swing, 14); ctx.stroke();
  ctx.strokeStyle = club.secondary; ctx.lineWidth = 4.8;
  ctx.beginPath(); ctx.moveTo(-3.4 + swing * 0.7, 11); ctx.lineTo(-3.4 + swing, 14.5); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(3.4 - swing * 0.7, 11); ctx.lineTo(3.4 - swing, 14.5); ctx.stroke();
  // Shorts + torso with the club's kit pattern.
  ctx.fillStyle = club.secondary; roundRect(ctx, -7.5, 1, 15, 8, 3); ctx.fill();
  ctx.save(); roundRect(ctx, -8.5, -12, 17, 15, 5); ctx.clip();
  ctx.fillStyle = p.role === 'GK' ? '#111111' : club.primary; ctx.fillRect(-9, -13, 18, 17);
  ctx.fillStyle = p.role === 'GK' ? '#ffd60a' : club.secondary;
  if (club.pattern === 'stripes') for (let i = -1; i < 2; i++) ctx.fillRect(i * 7 - 2, -13, 4, 17);
  else if (club.pattern === 'sash') { ctx.save(); ctx.rotate(0.7); ctx.fillRect(-13, -3, 26, 5.4); ctx.restore(); }
  else if (club.pattern === 'halves') ctx.fillRect(0, -13, 9, 17);
  else if (club.pattern === 'hoops') for (let i = 0; i < 3; i++) ctx.fillRect(-9, -10 + i * 6, 18, 3);
  ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1;
  roundRect(ctx, -8.5, -12, 17, 15, 5); ctx.stroke();
  text(ctx, String(p.number), 0, -4.5, 10.5, club.trim, 'center', 900);
  // Arms swing opposite the legs; keeper gloves are bright.
  ctx.strokeStyle = p.skin; ctx.lineWidth = 3.8;
  ctx.beginPath(); ctx.moveTo(-8, -9); ctx.lineTo(-11, -1 - swing * 0.55); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8, -9); ctx.lineTo(11, -1 + swing * 0.55); ctx.stroke();
  if (p.role === 'GK') { ctx.fillStyle = '#ffd60a';
    ctx.beginPath(); ctx.arc(-11, -1 - swing * 0.55, 3.4, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(11, -1 + swing * 0.55, 3.4, 0, 6.29); ctx.fill(); }
  // Head + hair.
  ctx.fillStyle = p.skin; ctx.beginPath(); ctx.arc(0, -17.5, 5.6, 0, 6.29); ctx.fill();
  ctx.fillStyle = p.hair; ctx.beginPath(); ctx.arc(0, -19.4, 5.4, Math.PI, 6.29); ctx.fill();
  ctx.restore();
  if (p.yellow > 0) { ctx.fillStyle = '#ffd60a'; ctx.fillRect(x + 9, y - 26, 6, 8); }
  const label = match.shotLabels && (match.ball.owner === p || p === match.controlled ||
    p.role === 'GK' || p.number === 9);
  if (label) {
    ctx.font = '800 10.5px "Segoe UI", system-ui, sans-serif';
    const w = ctx.measureText(p.short).width + 10;
    panel(ctx, x - w / 2, y - 48, w, 15, 'rgba(8,12,28,0.82)', club.primary);
    text(ctx, p.short, x, y - 40.5, 10.5, '#fff', 'center', 800);
  }
}

function drawBall(ctx, match) {
  const b = match.ball;
  for (let i = 0; i < b.trail.length; i++) {
    const t = b.trail[i];
    ctx.globalAlpha = (i / b.trail.length) * 0.4;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(sx(t.x), sy(t.y) - t.z * 9, 3 + i * 0.22, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const x = sx(b.x), groundY = sy(b.y), y = groundY - b.z * 10;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(x, groundY + 4, 7 - clamp(b.z, 0, 3), 2.8, 0, 0, 6.29); ctx.fill();
  ctx.save(); ctx.shadowColor = 'rgba(255,255,255,0.8)'; ctx.shadowBlur = 9;
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, 6.4, 0, 6.29); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#14213d';
  const rot = match.time * (2 + Math.hypot(b.vx, b.vy));
  for (let i = 0; i < 5; i++) {
    const a = rot + i * 1.257;
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * 3.6, y + Math.sin(a) * 3.6, 1.7, 0, 6.29); ctx.fill();
  }
  ctx.beginPath(); ctx.arc(x, y, 2, 0, 6.29); ctx.fill();
}

function drawWeatherAndGust(ctx, match) {
  const t = match.time;
  if (match.weather.id === 'rain') {
    ctx.strokeStyle = 'rgba(160,210,255,0.5)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (const r of RAIN) {
      const y = (r.y + t * r.v) % VIEW_H, x = (r.x + t * 90) % VIEW_W;
      ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 13);
    }
    ctx.stroke();
  }
  if (match.weather.id === 'fog') {
    for (let i = 0; i < 7; i++) {
      const x = ((i * 210 + t * 16) % (VIEW_W + 320)) - 160, y = 170 + (i % 3) * 170;
      const g = ctx.createRadialGradient(x, y, 10, x, y, 190);
      g.addColorStop(0, 'rgba(210,225,245,0.30)'); g.addColorStop(1, 'rgba(210,225,245,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 190, 0, 6.29); ctx.fill();
    }
  }
  if (match.weather.id === 'wind' || match.train.state === 'gust') {
    const dir = match.train.state === 'gust' ? match.train.dir : 1;
    ctx.strokeStyle = match.train.state === 'gust' ? 'rgba(255,214,10,0.55)' : 'rgba(190,240,255,0.4)';
    ctx.lineWidth = 2.2; ctx.beginPath();
    for (let i = 0; i < 26; i++) {
      const speed = match.train.state === 'gust' ? 640 : 300;
      const x = ((i * 173 + t * speed * dir) % (VIEW_W + 200) + VIEW_W + 200) % (VIEW_W + 200) - 100;
      const y = 150 + ((i * 67) % 470);
      ctx.moveTo(x, y); ctx.lineTo(x + dir * 44, y + Math.sin(t * 4 + i) * 3);
    }
    ctx.stroke();
  }
}

export function drawScene(ctx, match) {
  ctx.save();
  if (match.shake > 0) ctx.translate((Math.random() - 0.5) * match.shake * 9,
    (Math.random() - 0.5) * match.shake * 9);
  drawSkyline(ctx, match.time);
  drawStandsAndTrack(ctx, match);
  drawPitch(ctx, match);
  const players = match.teams.flatMap(t => t.players.filter(p => p.active))
    .sort((a, b) => a.y - b.y);
  for (const p of players) drawPlayer(ctx, match, p);
  drawBall(ctx, match);
  for (const c of match.confetti) {
    ctx.save(); ctx.translate(sx(c.x), sy(c.y) - c.z * 10); ctx.rotate(c.rot);
    ctx.fillStyle = c.color; ctx.fillRect(-3.4, -2, 6.8, 4); ctx.restore();
  }
  drawWeatherAndGust(ctx, match);
  ctx.restore();
}
