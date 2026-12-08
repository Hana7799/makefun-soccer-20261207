// HUD and screens: scoreboard + clock, train-wind warning, momentum meter,
// commentary ticker, live stats, set-piece panel, menus, tournament bracket,
// half-time / full-time / shootout overlays and screenshot annotations.
import { VIEW_W, VIEW_H, CONTROLS, MENTALITIES, clamp, sx, sy } from './config.js';
import { CLUBS } from './teams.js';
import { leagueTable, goldenBoot } from './season.js';
import { clockLabel, matchMinute, topRated } from './world.js';
import { panel, roundRect, text } from './render.js';

// Draw text at `size`, shrinking it just enough to fit `maxW` so a long
// label (a cup round, a gust warning) never spills past its panel edge and
// gets covered by the neighbouring panel drawn after it.
function fitText(ctx, str, x, y, size, color, align, weight, maxW) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  const measured = ctx.measureText(str).width;
  const fitted = measured > maxW ? Math.max(9, size * maxW / measured) : size;
  text(ctx, str, x, y, fitted, color, align, weight);
}

export function drawScoreboard(ctx, match, ui) {
  const [a, b] = match.teams;
  panel(ctx, 14, 12, 392, 62);
  ctx.fillStyle = a.club.primary; roundRect(ctx, 24, 22, 14, 42, 4); ctx.fill();
  ctx.fillStyle = b.club.primary; roundRect(ctx, 218, 22, 14, 42, 4); ctx.fill();
  text(ctx, a.club.short, 46, 34, 19, '#fff', 'left', 900);
  text(ctx, b.club.short, 240, 34, 19, '#fff', 'left', 900);
  text(ctx, `${a.score} – ${b.score}`, 196, 38, 34, '#ffd60a', 'center', 900);
  const half = match.goldenGoal ? 'GOLDEN GOAL' : match.half === 1 ? '1ST HALF' : '2ND HALF';
  text(ctx, `${clockLabel(match)}  ·  ${half}`, 46, 58, 14.5, '#9be7ff', 'left', 800);
  // Round label shares the scoreboard's second row: 240..398 is all it gets,
  // so "ROOF CUP · QUARTER-FINAL" shrinks instead of truncating at the edge.
  fitText(ctx, match.roundLabel, 240, 58, 13, '#c9d4ff', 'left', 800, 158);
  // Weather + difficulty chip.
  panel(ctx, 416, 12, 196, 62);
  fitText(ctx, `${match.weather.icon} ${match.weather.name}`, 514, 30, 16, '#fff', 'center', 900, 180);
  fitText(ctx, `${match.difficulty.name} · ${match.weather.note.split(':')[0]}`, 514, 54, 11.5, '#9be7ff', 'center', 700, 180);
  // Train-wind status: countdown, warning arrow with m/s, live gust.
  const tr = match.train;
  const hot = tr.state !== 'idle';
  panel(ctx, 622, 12, 300, 62, hot ? 'rgba(80,52,0,0.92)' : 'rgba(8,12,28,0.88)',
    hot ? '#ffd60a' : 'rgba(0,229,255,0.55)');
  // Every train-wind line is fit to the 300px panel (284 usable): the gust
  // line at full size used to run under the momentum panel and lose its tail.
  if (tr.state === 'warn') {
    const blink = Math.sin(match.time * 10) > 0;
    fitText(ctx, `🚇 TRAIN-WIND ${tr.dir > 0 ? '→→→' : '←←←'} ${tr.speed.toFixed(1)} m/s`,
      772, 30, 18, blink ? '#ffd60a' : '#fff', 'center', 900, 284);
    fitText(ctx, `GUST IN ${Math.ceil(tr.warnT)}s — SECURE THE BALL`, 772, 55, 12.5, '#ffe9a8', 'center', 800, 284);
  } else if (tr.state === 'gust') {
    fitText(ctx, `💨 GUST ${tr.dir > 0 ? '→' : '←'} ${tr.speed.toFixed(1)} m/s — BALL PUSHED!`,
      772, 32, 17, '#ffd60a', 'center', 900, 284);
    fitText(ctx, 'THE METRO SHAKES THE ROOF', 772, 55, 12, '#ffe9a8', 'center', 800, 284);
  } else {
    fitText(ctx, '🚇 NEXT TRAIN-WIND', 772, 30, 15, '#c9d4ff', 'center', 900, 284);
    fitText(ctx, `~${Math.ceil(tr.timer)}s · gust pushes a loose ball`, 772, 54, 12.5, '#9be7ff', 'center', 700, 284);
  }
  // Momentum meter.
  panel(ctx, 932, 12, 334, 62);
  text(ctx, 'MOMENTUM', 1099, 26, 12, '#c9d4ff', 'center', 900);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; roundRect(ctx, 952, 40, 294, 14, 7); ctx.fill();
  const mid = 952 + 147, wdt = match.momentum * 147;
  ctx.fillStyle = match.momentum >= 0 ? a.club.primary : b.club.primary;
  roundRect(ctx, Math.min(mid, mid + wdt), 40, Math.abs(wdt), 14, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillRect(mid - 1, 38, 2, 18);
  text(ctx, a.club.short, 952, 66, 11, a.club.primary, 'left', 900);
  text(ctx, b.club.short, 1246, 66, 11, b.club.primary, 'right', 900);
  if (ui && ui.muted) text(ctx, '🔇 MUTED (M)', 1246, 92, 12, '#ffb3c1', 'right', 800);
  // Mentality: 5-segment dials for both benches (T cycles yours).
  const ment = match.mentality || [2,2];
  panel(ctx, 14, 80, 392, 30, 'rgba(8,12,28,0.88)', 'rgba(255,214,10,0.6)');
  panel(ctx, 932, 80, 334, 30, 'rgba(8,12,28,0.88)', 'rgba(255,214,10,0.6)');
  const dial = (teamIdx, x0) => {
    text(ctx, match.teams[teamIdx].club.short, x0, 96, 11, match.teams[teamIdx].club.primary, 'left', 900);
    for (let i=0;i<5;i++){ ctx.fillStyle = i<=ment[teamIdx] ? (i>=3?'#e63946':i===2?'#ffd60a':'#06d6a0') : 'rgba(255,255,255,0.16)';
      roundRect(ctx, x0+52+i*17, 88, 13, 13, 3); ctx.fill(); }
    fitText(ctx, MENTALITIES[ment[teamIdx]].name, x0+142, 96, 11.5, '#fff', 'left', 900, 104);
  };
  dial(0, 28); dial(1, 946);
  text(ctx, 'T = mentality', 330, 96, 11, '#ffd60a', 'center', 900);
  if (match.varCheck) {
    panel(ctx, 340, 116, 600, 40, 'rgba(60,8,20,0.95)', '#e63946');
    fitText(ctx, `▣ ${match.varCheck.text}`, 640, 137, 16, '#fff', 'center', 900, 580);
    if (match.varCheck.lineX != null) { ctx.strokeStyle='#e63946'; ctx.lineWidth=3; ctx.setLineDash([8,6]);
      ctx.beginPath(); ctx.moveTo(sx(match.varCheck.lineX),128); ctx.lineTo(sx(match.varCheck.lineX),640); ctx.stroke(); ctx.setLineDash([]);
      text(ctx,'OFFSIDE LINE',sx(match.varCheck.lineX),146,11,'#ff8fa3','center',900); }
  }
  if (match.skillFlash) {
    const p = match.skillFlash.player;
    panel(ctx, sx(p.x)-110, sy(p.y)-86, 220, 30, 'rgba(40,10,70,0.94)', '#c77dff');
    fitText(ctx, `✨ ${match.skillFlash.move}!`, sx(p.x), sy(p.y)-70, 14.5, '#fff', 'center', 900, 208);
  }
}
export function drawRatingsPanel(ctx, match, x, y, w) {
  const rows = topRated(match, 5); const h = 36 + rows.length*23;
  panel(ctx, x, y, w, h, 'rgba(8,12,28,0.94)', '#c77dff');
  text(ctx, '⭐ LIVE PLAYER RATINGS', x+w/2, y+20, 14.5, '#ffd60a', 'center', 900);
  rows.forEach((p,i)=>{ const ry=y+42+i*23;
    ctx.fillStyle = match.teams[p.team].club.primary; ctx.fillRect(x+12, ry-8, 10, 13);
    text(ctx, `${i+1}. ${p.short} (${p.role})${p.goals?` ⚽${p.goals}`:''}${p.assists?` A${p.assists}`:''}`, x+30, ry, 13, '#fff', 'left', 800);
    const col = p.formRating>=8?'#06d6a0':p.formRating>=7?'#ffd60a':'#9be7ff';
    panel(ctx, x+w-58, ry-11, 46, 20, 'rgba(20,28,64,0.95)', col);
    text(ctx, p.formRating.toFixed(1), x+w-35, ry, 14, col, 'center', 900); });
  return h;
}
export function drawShotMapPanel(ctx, match, x, y, w) {
  const h = 166; panel(ctx, x, y, w, h, 'rgba(8,12,28,0.94)', '#00e5ff');
  text(ctx, '◎ SHOT MAP + TOUCH HEATMAP', x+w/2, y+20, 14.5, '#ffd60a', 'center', 900);
  const px=x+16, py=y+32, pw=w-32, ph=104;
  const heat = match.touchHeat||[]; const maxH = Math.max(1,...heat);
  for (let gy=0;gy<9;gy++) for (let gx=0;gx<14;gx++){ const v=(heat[gy*14+gx]||0)/maxH;
    ctx.fillStyle = `rgba(${30+v*225|0},${110+v*110|0},40,${0.35+v*0.65})`;
    ctx.fillRect(px+gx*pw/14, py+gy*ph/9, pw/14+1, ph/9+1); }
  ctx.strokeStyle='rgba(255,255,255,0.9)'; ctx.lineWidth=1.6; ctx.strokeRect(px,py,pw,ph);
  ctx.beginPath(); ctx.moveTo(px+pw/2,py); ctx.lineTo(px+pw/2,py+ph); ctx.stroke();
  ctx.beginPath(); ctx.arc(px+pw/2,py+ph/2,17,0,6.29); ctx.stroke();
  ctx.strokeRect(px,py+ph*0.22,pw*0.16,ph*0.56); ctx.strokeRect(px+pw*0.84,py+ph*0.22,pw*0.16,ph*0.56);
  for (const s of match.shotMap||[]) {
    const cx=px+s.x/105*pw, cy=py+s.y/68*ph, r=4.5+s.xg*8;
    ctx.fillStyle = s.goal ? '#ffd60a' : match.teams[s.team].club.primary;
    ctx.strokeStyle='#fff'; ctx.lineWidth=1.2;
    ctx.beginPath(); ctx.arc(cx,cy,r,0,6.29); ctx.fill(); ctx.stroke();
    if (s.goal) text(ctx,'⚽',cx,cy,10,'#fff','center',900);
  }
  text(ctx, `● shot (size = xG)  ⚽ goal  ·  ${(match.shotMap||[]).length} shots charted`, x+w/2, y+h-14, 11.5, '#9be7ff', 'center', 800);
  return h;
}

export function drawTicker(ctx, match) {
  panel(ctx, 14, 664, 880, 46);
  const latest = match.commentary[0];
  text(ctx, '🎙', 34, 687, 19, '#fff', 'center');
  if (latest) text(ctx, `${latest.minute}'  ${latest.text}`, 56, 687, 16.5, '#ffffff', 'left', 750);
  panel(ctx, 904, 664, 362, 46);
  text(ctx, 'WASD move · J pass · K through · SPACE shoot', 1085, 680, 12.5, '#9be7ff', 'center', 800);
  text(ctx, 'R skill · T mentality · F tackle · E switch · B sub', 1085, 698, 12.5, '#9be7ff', 'center', 800);
}

export function statsRows(match) {
  const [a, b] = match.teams;
  const poss = a.stats.possession + b.stats.possession || 1;
  const passPct = (t) => t.stats.passes ? Math.round(100 * t.stats.passesDone / t.stats.passes) : 0;
  return [
    ['POSSESSION', `${Math.round(100 * a.stats.possession / poss)}%`, `${Math.round(100 * b.stats.possession / poss)}%`],
    ['SHOTS (ON TARGET)', `${a.stats.shots} (${a.stats.onTarget})`, `${b.stats.shots} (${b.stats.onTarget})`],
    ['EXPECTED GOALS xG', a.stats.xg.toFixed(2), b.stats.xg.toFixed(2)],
    ['PASS ACCURACY', `${passPct(a)}%`, `${passPct(b)}%`],
    ['TACKLES WON', a.stats.tackles, b.stats.tackles],
    ['FOULS', a.stats.fouls, b.stats.fouls],
    ['CORNERS', a.stats.corners, b.stats.corners],
    ['SUBS USED', `${a.subsUsed}/5`, `${b.subsUsed}/5`],
    ['SKILL MOVES', a.stats.skills||0, b.stats.skills||0],
    ['OFFSIDES (VAR)', a.stats.offsides||0, b.stats.offsides||0],
  ];
}

export function drawStatsPanel(ctx, match, x, y, w, title = 'LIVE STATS') {
  const rows = statsRows(match);
  const h = 44 + rows.length * 24;
  panel(ctx, x, y, w, h);
  const [a, b] = match.teams;
  text(ctx, title, x + w / 2, y + 20, 15, '#ffd60a', 'center', 900);
  text(ctx, a.club.short, x + 44, y + 20, 13, a.club.primary, 'center', 900);
  text(ctx, b.club.short, x + w - 44, y + 20, 13, b.club.primary, 'center', 900);
  rows.forEach(([label, va, vb], i) => {
    const ry = y + 48 + i * 24;
    if (i % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(x + 8, ry - 11, w - 16, 22); }
    text(ctx, String(va), x + 44, ry, 14.5, '#fff', 'center', 850);
    text(ctx, label, x + w / 2, ry, 12, '#c9d4ff', 'center', 800);
    text(ctx, String(vb), x + w - 44, ry, 14.5, '#fff', 'center', 850);
  });
  return h;
}

export function drawSetPiecePanel(ctx, match) {
  const sp = match.setPiece; if (!sp) return;
  const names = { corner: 'CORNER KICK', freekick: 'FREE KICK', penalty: 'PENALTY KICK',
    throwin: 'THROW-IN', goalkick: 'GOAL KICK' };
  const hints = { corner: 'Aim with mouse · J / CLICK to whip it in',
    freekick: 'Aim with mouse · J to deliver · SPACE to shoot',
    penalty: 'Aim at a corner with mouse · CLICK / SPACE to strike',
    throwin: 'Aim at a team-mate · J / CLICK to throw',
    goalkick: 'J / CLICK to launch it long' };
  panel(ctx, 440, 84, 400, 66, 'rgba(20,16,48,0.94)', '#ffd60a');
  text(ctx, `${names[sp.kind]} — ${match.teams[sp.team].club.name}`, 640, 106, 19, '#ffd60a', 'center', 900);
  text(ctx, sp.team === 0 ? hints[sp.kind] : `${sp.taker.short} to take it…`, 640, 132, 13.5, '#fff', 'center', 750);
}

export function drawBanner(ctx, match) {
  if (match.bannerT <= 0 || !match.banner) return;
  const scale = 1 + Math.max(0, match.bannerT - 2.4) * 0.8;
  ctx.save(); ctx.translate(640, 300); ctx.scale(scale, scale);
  // Dark backing strip so the goal banner stays legible over the pitch,
  // confetti and player labels behind it.
  panel(ctx, -470, -42, 940, 104, 'rgba(5,8,22,0.55)', 'rgba(255,214,10,0.35)');
  ctx.shadowColor = '#ffd60a'; ctx.shadowBlur = 26;
  ctx.font = '900 52px "Segoe UI", system-ui, sans-serif';
  const bw = ctx.measureText(match.banner).width;
  text(ctx, match.banner, 0, 0, bw > 1120 ? 52 * 1120 / bw : 52, '#ffffff', 'center', 900);
  ctx.shadowBlur = 0;
  if (match.lastScorer && match.lastScorer.player)
    text(ctx, `${match.lastScorer.player.short} · ${match.lastScorer.minute}' · xG ${match.lastScorer.xg.toFixed(2)}`,
      0, 44, 21, '#ffd60a', 'center', 850);
  ctx.restore();
}

export function callout(ctx, x, y, w, title, lines, accent = '#ffd60a', anchor = null) {
  const h = 34 + lines.length * 19;
  panel(ctx, x, y, w, h, 'rgba(8,12,28,0.94)', accent);
  fitText(ctx, title, x + 14, y + 19, 15.5, accent, 'left', 900, w - 28);
  lines.forEach((line, i) =>
    fitText(ctx, line, x + 14, y + 42 + i * 19, 13.5, '#ffffff', 'left', 700, w - 28));
  if (anchor) {
    ctx.strokeStyle = accent; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(x + w / 2, y + h); ctx.lineTo(anchor.x, anchor.y); ctx.stroke();
    ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(anchor.x, anchor.y, 5, 0, 6.29); ctx.fill();
  }
  return h;
}

export function drawAimAndCharge(ctx, match, aim) {
  if (!['play', 'setpiece', 'shootout'].includes(match.phase)) return;
  const x = sx(clamp(aim.x, 0, 105)), y = sy(clamp(aim.y, 0, 68));
  ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(x, y, 11, 0, 6.29); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 16, y); ctx.lineTo(x - 6, y); ctx.moveTo(x + 6, y);
  ctx.lineTo(x + 16, y); ctx.moveTo(x, y - 16); ctx.lineTo(x, y - 6);
  ctx.moveTo(x, y + 6); ctx.lineTo(x, y + 16); ctx.stroke();
  if (match.charge > 0.02 && match.controlled) {
    const px = sx(match.controlled.x), py = sy(match.controlled.y) - 44;
    panel(ctx, px - 34, py - 9, 68, 15, 'rgba(8,12,28,0.85)', 'rgba(255,255,255,0.4)');
    ctx.fillStyle = match.charge > 0.85 ? '#e63946' : '#ffd60a';
    roundRect(ctx, px - 31, py - 6, 62 * match.charge, 9, 4); ctx.fill();
    text(ctx, 'POWER', px, py - 18, 10, '#fff', 'center', 900);
  }
}

// ---- Menu screen. Returns clickable buttons for main.js. ----
export function drawMenu(ctx, ui, time) {
  const buttons = [];
  ctx.fillStyle = 'rgba(5,8,22,0.74)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save(); ctx.shadowColor = '#00e5ff'; ctx.shadowBlur = 24;
  text(ctx, 'ROOFTOP DERBY', 640, 62, 58, '#ffffff', 'center', 900); ctx.restore();
  text(ctx, 'OUTRUN THE TRAIN-WIND — 11v11 ON A NEON ROOF, A METRO GUST EVERY ~20s',
    640, 102, 17, '#ffd60a', 'center', 900);
  fitText(ctx, '8 clubs · 144 players · 6 formations · 5 mentalities · 4 skill moves · 6 set pieces · 4 weathers · VAR · ratings · shot map · Roof Cup · 7-day League · 4 derbies',
    640, 126, 14, '#9be7ff', 'center', 800, 1240);

  text(ctx, 'YOUR CLUB', 70, 158, 15, '#ffd60a', 'left', 900);
  CLUBS.forEach((club, i) => {
    const x = 70 + (i % 4) * 178, y = 172 + Math.floor(i / 4) * 92, w = 166, h = 82;
    const selected = ui.club === i;
    panel(ctx, x, y, w, h, selected ? 'rgba(24,34,80,0.96)' : 'rgba(8,12,28,0.88)',
      selected ? '#ffd60a' : club.primary);
    ctx.fillStyle = club.primary; roundRect(ctx, x + 10, y + 10, 30, 34, 6); ctx.fill();
    ctx.fillStyle = club.secondary; roundRect(ctx, x + 10, y + 30, 30, 14, 6); ctx.fill();
    text(ctx, club.short, x + 50, y + 20, 16.5, '#fff', 'left', 900);
    text(ctx, club.city, x + 50, y + 38, 11, '#9be7ff', 'left', 700);
    text(ctx, `ATT ${club.att} MID ${club.mid} DEF ${club.def}`, x + 12, y + 58, 12, '#c9d4ff', 'left', 800);
    text(ctx, `★ ${club.star}`, x + 12, y + 73, 11, '#ffd60a', 'left', 800);
    buttons.push({ x, y, w, h, action: 'club', value: i });
  });

  const optionRow = (label, options, current, y, action, itemW = 140) => {
    text(ctx, label, 70, y + 16, 14, '#ffd60a', 'left', 900);
    options.forEach((opt, i) => {
      const x = 210 + i * (itemW + 8), w = itemW, h = 32;
      const selected = current === i;
      panel(ctx, x, y, w, h, selected ? 'rgba(0,90,120,0.95)' : 'rgba(8,12,28,0.88)',
        selected ? '#00e5ff' : 'rgba(160,180,230,0.5)');
      text(ctx, opt, x + w / 2, y + 17, 13.5, '#fff', 'center', 850);
      buttons.push({ x, y, w, h, action, value: i });
    });
  };
  optionRow('FORMATION', ui.formations.map(f => f.name.split(' ')[0]), ui.formation, 366, 'formation', 88);
  optionRow('DIFFICULTY', ['ROOKIE', 'PRO', 'LEGEND'], ui.difficulty, 408, 'difficulty');
  optionRow('MATCH', ['2 MIN', '4 MIN', '6 MIN'], ui.length, 450, 'length');
  optionRow('WEATHER', ui.weathers.map(w => `${w.icon} ${w.name}`), ui.weather, 492, 'weather');
  optionRow('MODE', ['FRIENDLY', '🏆 ROOF CUP QF→F', '📋 LEAGUE · 7 DAYS'], ui.mode, 534, 'mode', 150);

  // Controls card.
  panel(ctx, 800, 366, 410, 200);
  text(ctx, 'CONTROLS — KEYBOARD + MOUSE', 1005, 388, 15, '#ffd60a', 'center', 900);
  CONTROLS.forEach(([key, what], i) => {
    const cx = i < 7 ? 818 : 1032, cy = 412 + (i < 7 ? i : i - 7) * 20;
    text(ctx, key, cx, cy, 11.5, '#00e5ff', 'left', 900);
    text(ctx, what, cx + 100, cy, 11.5, '#fff', 'left', 700);
  });
  text(ctx, '🚇 Train-wind warning = 3s to secure the ball!', 1005, 552, 13, '#ffd60a', 'center', 850);

  const pulse = 1 + Math.sin(time * 4) * 0.02;
  ctx.save(); ctx.translate(430, 622); ctx.scale(pulse, pulse);
  panel(ctx, -230, -30, 460, 60, 'rgba(6,120,70,0.96)', '#06d6a0');
  text(ctx, ui.mode === 1 ? '▶  KICK OFF THE CUP' : ui.mode === 2 ? '▶  KICK OFF THE LEAGUE' : '▶  KICK OFF', 0, 2, 25, '#ffffff', 'center', 900);
  ctx.restore();
  buttons.push({ x: 200, y: 592, w: 460, h: 60, action: 'start' });
  if (ui.league && !ui.league.champion && ui.league.day > 0) {
    panel(ctx, 700, 592, 380, 60, 'rgba(10,60,50,0.95)', '#06d6a0');
    text(ctx, `📋 LEAGUE: MATCHDAY ${ui.league.day + 1}/7 — CONTINUE`, 890, 622, 18, '#fff', 'center', 900);
    buttons.push({ x: 700, y: 592, w: 380, h: 60, action: 'continueLeague' });
  } else if (ui.cup && ui.cup.alive) {
    panel(ctx, 700, 592, 380, 60, 'rgba(60,30,90,0.95)', '#9d4edd');
    text(ctx, `🏆 CUP: ${ui.cup.roundLabel} — CONTINUE`, 890, 622, 19, '#fff', 'center', 900);
    buttons.push({ x: 700, y: 592, w: 380, h: 60, action: 'continueCup' });
  } else {
    text(ctx, 'Progress, cup bracket + league table save in this browser.', 890, 622, 14, '#9be7ff', 'center', 750);
  }
  return buttons;
}

export function drawBracket(ctx, cup, x, y, w) {
  panel(ctx, x, y, w, 252, 'rgba(8,12,28,0.94)', '#ffd60a');
  text(ctx, '🏆 ROOF CUP BRACKET', x + w / 2, y + 24, 17, '#ffd60a', 'center', 900);
  const rounds = [['QUARTER-FINALS', cup.qf], ['SEMI-FINALS', cup.sf], ['FINAL', cup.f]];
  rounds.forEach(([label, ties], r) => {
    const ry = y + 52 + r * 66;
    text(ctx, label, x + 16, ry, 12, '#9be7ff', 'left', 900);
    (ties || []).forEach((tie, i) => {
      const tx = x + 16 + i * ((w - 32) / Math.max(1, ties.length));
      const tw = (w - 32) / Math.max(1, ties.length) - 8;
      panel(ctx, tx, ry + 10, tw, 42, 'rgba(20,28,64,0.9)',
        tie.winner === cup.playerClub ? '#ffd60a' : 'rgba(140,165,230,0.45)');
      const line = (clubId, score, ly, won) => {
        const club = CLUBS.find(c => c.id === clubId);
        if (!club) { text(ctx, '— TBD —', tx + tw / 2, ly, 12, '#8fa3d9', 'center', 800); return; }
        ctx.fillStyle = club.primary; ctx.fillRect(tx + 7, ly - 6, 10, 12);
        text(ctx, club.short, tx + 22, ly, 12.5, won ? '#ffd60a' : '#fff', 'left', 900);
        if (score !== null && score !== undefined)
          text(ctx, String(score), tx + tw - 12, ly, 13, '#fff', 'right', 900);
      };
      line(tie.home, tie.homeScore, ry + 24, tie.winner === tie.home);
      line(tie.away, tie.awayScore, ry + 42, tie.winner === tie.away);
    });
  });
}

// Rooftop League table: 8 clubs, form dots, golden-boot race and the
// trophy cabinet — the season story in one panel at full-time.
export function drawLeaguePanel(ctx, league, x, y, w, trophies) {
  panel(ctx, x, y, w, 252, 'rgba(8,12,28,0.94)', '#06d6a0');
  const done = league.day >= 7;
  text(ctx, done ? '📋 ROOFTOP LEAGUE — FINAL TABLE'
    : `📋 ROOFTOP LEAGUE — MATCHDAY ${Math.min(7, league.day + 1)}/7`,
    x + w / 2, y + 22, 16, '#ffd60a', 'center', 900);
  const cols = [['P', 196], ['W', 222], ['D', 248], ['L', 274], ['GD', 306], ['PTS', 344]];
  text(ctx, '#  CLUB', x + 16, y + 42, 11, '#9be7ff', 'left', 900);
  for (const [label, cx] of cols)
    text(ctx, label, x + cx, y + 42, 11, '#9be7ff', 'center', 900);
  text(ctx, 'FORM', x + w - 16, y + 42, 11, '#9be7ff', 'right', 900);
  leagueTable(league).forEach((r, i) => {
    const ry = y + 62 + i * 20;
    const mine = r.club.id === league.playerClub;
    if (mine) { ctx.fillStyle = 'rgba(255,214,10,0.16)'; ctx.fillRect(x + 8, ry - 10, w - 16, 19); }
    if (i === 0) text(ctx, '👑', x + 14, ry, 12, '#ffd60a', 'left', 900);
    text(ctx, String(i + 1), x + 34, ry, 12.5, mine ? '#ffd60a' : '#c9d4ff', 'center', 900);
    ctx.fillStyle = r.club.primary; ctx.fillRect(x + 46, ry - 6, 11, 12);
    text(ctx, r.club.short, x + 63, ry, 13, mine ? '#ffd60a' : '#fff', 'left', 900);
    const vals = [r.p, r.w, r.d, r.l, (r.gd > 0 ? '+' : '') + r.gd, r.pts];
    vals.forEach((v, j) => text(ctx, String(v), x + cols[j][1], ry, 13,
      j === 5 ? '#ffd60a' : '#fff', 'center', 900));
    r.form.forEach((f, j) => {
      const fx = x + w - 78 + j * 16;
      ctx.fillStyle = f === 'W' ? '#06d6a0' : f === 'D' ? '#8fa3d9' : '#e63946';
      ctx.beginPath(); ctx.arc(fx, ry - 1, 6.5, 0, 6.29); ctx.fill();
      text(ctx, f, fx, ry, 9, '#0b1026', 'center', 900);
    });
  });
  const boot = goldenBoot(league, 3)
    .map(b => `${b.name} ${b.goals}`).join('  ·  ');
  fitText(ctx, `👟 GOLDEN BOOT: ${boot}`, x + w / 2, y + 228, 12.5, '#ffe9a8', 'center', 850, w - 24);
  const t = trophies || { league: 0, cup: 0 };
  fitText(ctx, `🏆 TROPHY CABINET: League ×${t.league} · Roof Cup ×${t.cup} · Derbies won ${league.derbyWins || 0}`,
    x + w / 2, y + 246, 12, '#9be7ff', 'center', 800, w - 24);
}

export function drawOverlay(ctx, match, ui) {
  const [a, b] = match.teams;
  if (match.phase === 'halftime') {
    ctx.fillStyle = 'rgba(5,8,22,0.45)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    panel(ctx, 390, 150, 500, 150, 'rgba(8,12,28,0.95)', '#ffd60a');
    text(ctx, 'HALF-TIME', 640, 192, 40, '#fff', 'center', 900);
    text(ctx, `${a.club.name} ${a.score} – ${b.score} ${b.club.name}`, 640, 234, 21, '#ffd60a', 'center', 900);
    text(ctx, 'Teams swap ends. Stamina partly restored.', 640, 264, 14, '#9be7ff', 'center', 750);
    drawStatsPanel(ctx, match, 465, 316, 350, 'FIRST-HALF STATS');
    panel(ctx, 490, 580, 300, 52, 'rgba(6,120,70,0.96)', '#06d6a0');
    text(ctx, '▶ SECOND HALF (ENTER)', 640, 607, 19, '#fff', 'center', 900);
    return [{ x: 490, y: 580, w: 300, h: 52, action: 'secondHalf' }];
  }
  if (match.phase === 'fulltime') {
    ctx.fillStyle = 'rgba(5,8,22,0.42)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const winner = match.result && match.result.winner >= 0 ? match.teams[match.result.winner] : null;
    text(ctx, '🏆', 640, 128, 54, '#ffd60a', 'center');
    ctx.save(); ctx.shadowColor = '#ffd60a'; ctx.shadowBlur = 22;
    text(ctx, winner ? `${winner.club.name} WIN${match.result.winner === 0 ? ' THE ROOF!' : 'S THE ROOF'}` : 'HONOURS EVEN',
      640, 178, 40, '#ffffff', 'center', 900); ctx.restore();
    const pens = match.result && match.result.shootout
      ? `  ·  pens ${match.result.shootout.home}–${match.result.shootout.away}` : '';
    text(ctx, `FULL-TIME  ${a.club.short} ${a.score} – ${b.score} ${b.club.short}${pens}  ·  ${matchMinute(match)}'`,
      640, 216, 21, '#ffd60a', 'center', 900);
    if (match.motm)
      text(ctx, `⭐ MAN OF THE MATCH: ${match.motm.short} — ${match.motm.formRating.toFixed(1)}${match.motm.goals?` · ⚽${match.motm.goals}`:''}${match.motm.assists?` · A${match.motm.assists}`:''}`,
        640, 244, 16.5, '#ffd60a', 'center', 900);
    else if (match.lastScorer && match.lastScorer.player)
      text(ctx, `Last scorer: ${match.lastScorer.player.short} ${match.lastScorer.minute}' (xG ${match.lastScorer.xg.toFixed(2)})`,
        640, 244, 15, '#c9d4ff', 'center', 800);
    return [];
  }
  if (match.phase === 'shootout' && match.shootout) {
    const so = match.shootout;
    panel(ctx, 390, 84, 500, 92, 'rgba(20,16,48,0.94)', '#ffd60a');
    text(ctx, `PENALTIES  ${a.club.short} ${so.score[0]} – ${so.score[1]} ${b.club.short}`, 640, 110, 22, '#ffd60a', 'center', 900);
    text(ctx, so.message, 640, 138, 14.5, '#fff', 'center', 800);
    text(ctx, so.turn === 0 ? 'Aim at a corner · CLICK / SPACE to strike'
      : 'You are in goal: A / D or ←/→ to pick your dive side', 640, 160, 13, '#9be7ff', 'center', 750);
    so.history.forEach((h, i) => {
      ctx.fillStyle = h.scored ? '#06d6a0' : '#e63946';
      ctx.beginPath(); ctx.arc(560 + (i % 10) * 18, 196 + Math.floor(i / 10) * 18, 6, 0, 6.29); ctx.fill();
      text(ctx, h.scored ? '✓' : '✗', 560 + (i % 10) * 18, 196 + Math.floor(i / 10) * 18, 10, '#fff', 'center', 900);
    });
    return [];
  }
  if (ui && ui.paused) {
    ctx.fillStyle = 'rgba(5,8,22,0.6)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    panel(ctx, 440, 220, 400, 250);
    text(ctx, '⏸ PAUSED', 640, 262, 36, '#fff', 'center', 900);
    CONTROLS.slice(0, 8).forEach(([key, what], i) => {
      text(ctx, key, 500, 306 + i * 19, 13, '#00e5ff', 'left', 900);
      text(ctx, what, 660, 306 + i * 19, 13, '#fff', 'left', 700);
    });
    text(ctx, 'P / ESC resume · M mute · Q quit to menu', 640, 448, 13.5, '#ffd60a', 'center', 850);
  }
  return [];
}
