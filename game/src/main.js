// ROOFTOP DERBY: OUTRUN THE TRAIN-WIND — entry point.
// Screens: menu (club / formation / difficulty / length / weather / mode),
// match, half-time, full-time, penalty shootout, 8-club Roof Cup bracket.
// Deterministic ?seed=, staged ?shot=cover|buildup|setpiece|fulltime,
// and a ?test=1 headless playtest that fast-forwards a whole match.
import { VIEW_W, VIEW_H, FORMATIONS, WEATHERS, DIFFICULTIES, MATCH_LENGTHS,
  makeRng, sx, sy, clamp } from './config.js';
import { CLUBS } from './teams.js';
import { SoundEngine } from './audio.js';
import { createMatch, stepMatch, startSecondHalf, doSubstitution, doSkillMove, cycleMentality, topRated } from './world.js';
import { drawScene, panel, roundRect, text } from './render.js';
import { drawScoreboard, drawTicker, drawStatsPanel, drawSetPiecePanel, drawRatingsPanel, drawShotMapPanel,
  drawBanner, drawAimAndCharge, drawMenu, drawBracket, drawLeaguePanel, drawOverlay, callout, statsRows } from './hud.js';
import { createLeague, nextLeagueFixture, settleLeagueDay, derbyFor, demoLeague } from './season.js';
import { InputController } from './input.js';
import { stageShot, demoCup } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '7', 10);
const shotName = params.get('shot');
const canvas = document.getElementById('game');
canvas.width = VIEW_W; canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');
const sound = new SoundEngine();

const ui = { club: 0, formation: 1, difficulty: 1, length: 1, weather: 0, mode: 0,
  formations: FORMATIONS, weathers: WEATHERS, paused: false, muted: false, cup: null,
  league: null, trophies: { league: 0, cup: 0 } };
try {
  const saved = JSON.parse(localStorage.getItem('rooftop-derby') || 'null');
  if (saved) { Object.assign(ui, saved.settings || {}); ui.cup = saved.cup || null;
    ui.league = saved.league || null; ui.trophies = saved.trophies || { league: 0, cup: 0 };
    ui.formations = FORMATIONS; ui.weathers = WEATHERS; }
} catch { /* private mode: play without persistence */ }
function persist() {
  try { localStorage.setItem('rooftop-derby', JSON.stringify({
    settings: { club: ui.club, formation: ui.formation, difficulty: ui.difficulty,
      length: ui.length, weather: ui.weather, mode: ui.mode }, cup: ui.cup,
    league: ui.league, trophies: ui.trophies })); } catch {}
}

let screen = 'menu';
let match = null;
let buttons = [];
let menuTime = 0;
let cupTie = null; // {round:'qf'|'sf'|'f', index} while a cup match runs

function opponentClub(excludeId, rng) {
  const pool = CLUBS.filter(c => c.id !== excludeId);
  return pool[(rng() * pool.length) | 0];
}
function startMatch(homeClub, awayClub, roundLabel, matchSeed) {
  const rng = makeRng(matchSeed ?? (seed * 1000 + ((Math.random() * 999) | 0)));
  match = createMatch({
    rng, homeClub, awayClub,
    homeFormation: FORMATIONS[ui.formation],
    awayFormation: FORMATIONS[(rng() * FORMATIONS.length) | 0],
    difficulty: DIFFICULTIES[ui.difficulty],
    weather: WEATHERS[ui.weather],
    matchSeconds: MATCH_LENGTHS[ui.length].seconds,
    mode: ui.mode === 1 ? 'cup' : ui.mode === 2 ? 'league' : 'friendly', roundLabel,
  });
  screen = 'match'; ui.paused = false;
  sound.unlock(); sound.rainLoop(match.weather.id === 'rain'); sound.whistle(1);
}

// ---- Roof Cup: 8 clubs, QF/SF/F, other ties simulated, bracket saved. ----
function simTie(home, away, rng) {
  const strength = (c) => c.att + c.mid + c.def;
  const goals = (c, o) => clamp(Math.round((rng() * 2.6) +
    (strength(c) - strength(o)) / 22 + (rng() < 0.18 ? 1 : 0) - 0.35), 0, 5);
  let hs = goals(home, away), as = goals(away, home);
  const winner = hs > as ? home.id : as > hs ? away.id : (rng() < 0.5 ? home.id : away.id);
  return { home: home.id, away: away.id, homeScore: hs, awayScore: as, winner };
}
function newCup() {
  const rng = makeRng(seed * 31 + Date.now() % 100000);
  const player = CLUBS[ui.club];
  const others = CLUBS.filter(c => c.id !== player.id).sort(() => rng() - 0.5);
  const qf = [
    { home: player.id, away: others[0].id, homeScore: null, awayScore: null, winner: null },
    simTie(others[1], others[2], rng), simTie(others[3], others[4], rng),
    simTie(others[5], others[6], rng),
  ];
  ui.cup = { playerClub: player.id, alive: true, roundLabel: 'QUARTER-FINAL', qf, sf: [], f: [] };
  persist();
  playCupTie('qf', 0);
}
function playCupTie(round, index) {
  const tie = ui.cup[round][index];
  cupTie = { round, index };
  const home = CLUBS.find(c => c.id === tie.home);
  const away = CLUBS.find(c => c.id === tie.away);
  const label = { qf: 'ROOF CUP · QUARTER-FINAL', sf: 'ROOF CUP · SEMI-FINAL', f: 'ROOF CUP · FINAL' }[round];
  // The player's club always plays as the home side on screen.
  if (tie.away === ui.cup.playerClub) startMatch(away, home, label);
  else startMatch(home, away, label);
  match.mode = 'cup';
}
function settleCupTie() {
  if (!cupTie || !ui.cup || !match.result) return;
  const rng = makeRng(seed * 17 + Date.now() % 100000);
  const tie = ui.cup[cupTie.round][cupTie.index];
  const playerWon = match.result.winner === 0;
  const playerIsHome = tie.home === ui.cup.playerClub;
  tie.homeScore = playerIsHome ? match.result.home : match.result.away;
  tie.awayScore = playerIsHome ? match.result.away : match.result.home;
  tie.winner = playerWon ? ui.cup.playerClub
    : (playerIsHome ? tie.away : tie.home);
  if (!playerWon) { ui.cup.alive = false; cupTie = null; persist(); return; }
  const clubById = (id) => CLUBS.find(c => c.id === id);
  if (cupTie.round === 'qf') {
    const w = ui.cup.qf.map(t => t.winner);
    ui.cup.sf = [
      { home: w[0], away: w[1], homeScore: null, awayScore: null, winner: null },
      simTie(clubById(w[2]), clubById(w[3]), rng),
    ];
    ui.cup.roundLabel = 'SEMI-FINAL';
  } else if (cupTie.round === 'sf') {
    ui.cup.f = [{ home: ui.cup.sf[0].winner, away: ui.cup.sf[1].winner,
      homeScore: null, awayScore: null, winner: null }];
    ui.cup.roundLabel = 'FINAL';
  } else { ui.cup.alive = false; ui.cup.champion = ui.cup.playerClub; ui.trophies.cup++; }
  cupTie = null; persist();
}
function nextCupTie() {
  if (!ui.cup || !ui.cup.alive) return false;
  for (const round of ['qf', 'sf', 'f']) {
    const idx = (ui.cup[round] || []).findIndex(t => !t.winner &&
      (t.home === ui.cup.playerClub || t.away === ui.cup.playerClub));
    if (idx >= 0) { playCupTie(round, idx); return true; }
  }
  return false;
}

// ---- Rooftop League: 7 matchdays, table + golden boot + derbies. ----
function newLeague() {
  ui.league = createLeague(CLUBS[ui.club].id);
  persist();
  playLeagueFixture();
}
function playLeagueFixture() {
  const cur = nextLeagueFixture(ui.league);
  if (!cur) { screen = 'menu'; return false; }
  const fx = cur.fixture;
  const derby = derbyFor(fx.home, fx.away);
  const label = `LEAGUE · DAY ${cur.day + 1}/7${derby ? ' · ' + derby.name : ''}`;
  const home = CLUBS.find(c => c.id === fx.home);
  const away = CLUBS.find(c => c.id === fx.away);
  // The player's club always plays as the home side on screen.
  if (fx.away === ui.league.playerClub) startMatch(away, home, label);
  else startMatch(home, away, label);
  match.mode = 'league';
  return true;
}
function settleLeague() {
  if (!ui.league || !match.result) return;
  const cur = nextLeagueFixture(ui.league);
  if (!cur) return;
  const playerIsHome = cur.fixture.home === ui.league.playerClub;
  const scorers = [];
  match.teams.forEach((team, ti) => {
    for (const pl of team.players)
      for (let i = 0; i < (pl.goals || 0); i++)
        scorers.push({ club: team.club.id,
          name: pl.name === team.club.star ? pl.name : pl.short });
    void ti;
  });
  const rng = makeRng(seed * 53 + Date.now() % 100000);
  const { champion } = settleLeagueDay(ui.league,
    playerIsHome ? match.result.home : match.result.away,
    playerIsHome ? match.result.away : match.result.home,
    scorers, rng);
  if (champion === ui.league.playerClub) ui.trophies.league++;
  persist();
}

// Menu backdrop: a staged derby scene behind the options.
function menuBackdrop() {
  const rng = makeRng(4242);
  const demo = createMatch({ rng, homeClub: CLUBS[0], awayClub: CLUBS[1],
    homeFormation: FORMATIONS[1], awayFormation: FORMATIONS[0],
    difficulty: DIFFICULTIES[1], weather: WEATHERS[0], matchSeconds: 240,
    mode: 'friendly', roundLabel: 'ROOF CUP' });
  stageShot(demo, 'buildup');
  demo.annotations = []; demo.arrows = []; demo.statsStrip = false; demo.shotLabels = false;
  return demo;
}
const backdrop = menuBackdrop();

function drawAnnotations(m) {
  for (const a of m.annotations || [])
    callout(ctx, a.x, a.y, a.w, a.title, a.lines, a.accent, a.anchor);
  for (const arrow of m.arrows || []) {
    const x1 = sx(arrow.from.x), y1 = sy(arrow.from.y) - 8;
    const x2 = sx(arrow.to.x), y2 = sy(arrow.to.y) - 8;
    ctx.strokeStyle = arrow.color; ctx.lineWidth = 3; ctx.setLineDash([8, 6]);
    ctx.beginPath(); ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) / 2, Math.min(y1, y2) - 26, x2, y2); ctx.stroke();
    ctx.setLineDash([]);
    const ang = Math.atan2(y2 - (Math.min(y1, y2) - 26), x2 - (x1 + x2) / 2);
    ctx.fillStyle = arrow.color;
    ctx.beginPath(); ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - Math.cos(ang - 0.45) * 13, y2 - Math.sin(ang - 0.45) * 13);
    ctx.lineTo(x2 - Math.cos(ang + 0.45) * 13, y2 - Math.sin(ang + 0.45) * 13);
    ctx.closePath(); ctx.fill();
    const lx = (x1 + x2) / 2, ly = (y1 + y2) / 2 + (arrow.labelDy ?? 0);
    panel(ctx, lx - 52, ly - 10, 104, 20, 'rgba(8,12,28,0.9)', arrow.color);
    text(ctx, arrow.label, lx, ly + 0.5, 12, '#fff', 'center', 900);
  }
  if (m.roleLabels) for (const team of m.teams) for (const p of team.players) {
    if (!p.active) continue;
    panel(ctx, sx(p.x) - 17, sy(p.y) + 16, 34, 15, 'rgba(8,12,28,0.78)', team.club.primary);
    text(ctx, p.role, sx(p.x), sy(p.y) + 24, 10.5, '#fff', 'center', 900);
  }
  if (m.aimArc) {
    const { from, to, bend } = m.aimArc;
    ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3.4; ctx.setLineDash([9, 7]);
    ctx.beginPath(); ctx.moveTo(sx(from.x), sy(from.y) - 6);
    ctx.quadraticCurveTo(sx((from.x + to.x) / 2), sy((from.y + to.y) / 2 + bend) - 46,
      sx(to.x), sy(to.y) - 10);
    ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(sx(to.x), sy(to.y) - 10, 12, 0, 6.29); ctx.stroke();
    text(ctx, 'AIM', sx(to.x) - 24, sy(to.y) - 32, 12, '#ffd60a', 'center', 900);
  }
  if (m.statsStrip) {
    const rows = statsRows(m).slice(0, 5);
    panel(ctx, 250, 576, 780, 62);
    rows.forEach(([label, va, vb], i) => {
      const x = 330 + i * 156;
      text(ctx, label, x, 594, 11, '#9be7ff', 'center', 900);
      text(ctx, `${va}  ·  ${vb}`, x, 618, 17, '#fff', 'center', 900);
    });
    text(ctx, `${m.teams[0].club.short} vs ${m.teams[1].club.short}`, 640, 584, 0.1, 'rgba(0,0,0,0)', 'center');
  }
}

function drawFulltimeButtons() {
  const btns = [];
  const cupNext = ui.mode === 1 && ui.cup && ui.cup.alive && !shotName;
  const leagueNext = ui.mode === 2 && ui.league && !ui.league.champion && !shotName;
  const labels = cupNext
    ? [['▶ NEXT CUP TIE', 'nextCup'], ['MENU', 'menu']]
    : leagueNext
      ? [[`▶ MATCHDAY ${ui.league.day + 1}/7`, 'nextLeague'], ['MENU', 'menu']]
      : [['↻ REMATCH', 'rematch'], ['MENU', 'menu']];
  labels.forEach(([label, action], i) => {
    const x = 420 + i * 240, y = 596, w = 220, h = 52;
    panel(ctx, x, y, w, h, i === 0 ? 'rgba(6,120,70,0.96)' : 'rgba(8,12,28,0.92)',
      i === 0 ? '#06d6a0' : '#00e5ff');
    text(ctx, label, x + w / 2, y + 27, 18, '#fff', 'center', 900);
    btns.push({ x, y, w, h, action });
  });
  return btns;
}

function render() {
  buttons = [];
  if (screen === 'menu') {
    backdrop.time = menuTime;
    drawScene(ctx, backdrop);
    buttons = drawMenu(ctx, ui, menuTime);
    return;
  }
  drawScene(ctx, match);
  drawScoreboard(ctx, match, ui);
  drawSetPiecePanel(ctx, match);
  drawAnnotations(match);
  if (match.showBracket) drawBracket(ctx, shotName ? demoCup() : ui.cup, 806, 262, 450);
  if (match.showLeague) drawLeaguePanel(ctx,
    shotName ? demoLeague() : ui.league, 806, 262, 450,
    shotName ? { league: 1, cup: 1 } : ui.trophies);
  if (match.statsPanelAt) drawStatsPanel(ctx, match, match.statsPanelAt.x,
    match.statsPanelAt.y, match.statsPanelAt.w, 'FINAL MATCH STATS');
  if (match.showAnalysis && match.phase === 'fulltime') {
    drawRatingsPanel(ctx, match, 372, 262, 308);
    drawShotMapPanel(ctx, match, 372, 422, 308);
  }
  drawBanner(ctx, match);
  buttons = drawOverlay(ctx, match, ui) || [];
  if (match.phase === 'fulltime' && !shotName) buttons = buttons.concat(drawFulltimeButtons());
  if (match.phase === 'fulltime' && shotName) drawFulltimeButtons();
  drawTicker(ctx, match);
  if (!shotName) drawAimAndCharge(ctx, match, input.aimMeters());
}

const input = new InputController(canvas, () => sound.unlock());
let lastResultSettled = false;

function handleClick() {
  const { x, y } = input.mouse;
  for (const b of buttons) {
    if (x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h) continue;
    sound.unlock(); sound.uiPick();
    if (b.action === 'club') { ui.club = b.value; persist(); }
    else if (b.action === 'formation') { ui.formation = b.value; persist(); }
    else if (b.action === 'difficulty') { ui.difficulty = b.value; persist(); }
    else if (b.action === 'length') { ui.length = b.value; persist(); }
    else if (b.action === 'weather') { ui.weather = b.value; persist(); }
    else if (b.action === 'mode') { ui.mode = b.value; persist(); }
    else if (b.action === 'start') {
      lastResultSettled = false;
      if (ui.mode === 2) newLeague();
      else if (ui.mode === 1) newCup();
      else startMatch(CLUBS[ui.club], opponentClub(CLUBS[ui.club].id, makeRng(Date.now() % 99991)),
        'FRIENDLY');
    }
    else if (b.action === 'continueCup') { lastResultSettled = false; if (!nextCupTie()) newCup(); }
    else if (b.action === 'continueLeague') { lastResultSettled = false; ui.mode = 2; if (!playLeagueFixture()) newLeague(); }
    else if (b.action === 'nextLeague') { lastResultSettled = false; if (!playLeagueFixture()) screen = 'menu'; }
    else if (b.action === 'secondHalf') startSecondHalf(match, sound);
    else if (b.action === 'nextCup') { lastResultSettled = false; if (!nextCupTie()) screen = 'menu'; }
    else if (b.action === 'rematch') {
      lastResultSettled = false;
      startMatch(match.teams[0].club, match.teams[1].club, match.roundLabel);
    }
    else if (b.action === 'menu') { screen = 'menu'; sound.rainLoop(false); }
    return true;
  }
  return false;
}

canvas.addEventListener('mousedown', (e) => { if (e.button === 0) handleClick(); });
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') { ui.muted = !ui.muted; sound.setMuted(ui.muted); }
  if (screen === 'match' && (e.code === 'KeyP' || e.code === 'Escape')) ui.paused = !ui.paused;
  if (screen === 'match' && ui.paused && e.code === 'KeyQ') { screen = 'menu'; ui.paused = false; }
  if (screen === 'match' && match && match.phase === 'halftime' && e.code === 'Enter')
    startSecondHalf(match, sound);
  if (screen === 'match' && match && match.phase === 'shootout' && match.shootout &&
      match.shootout.turn === 1) {
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') match.keeperGuess = -1;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') match.keeperGuess = 1;
  }
  if (screen === 'menu' && e.code === 'Enter') {
    lastResultSettled = false;
    if (ui.mode === 2) newLeague();
    else if (ui.mode === 1) newCup();
    else startMatch(CLUBS[ui.club], opponentClub(CLUBS[ui.club].id, makeRng(Date.now() % 99991)), 'FRIENDLY');
  }
});

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  menuTime += dt;
  if (shotName) { render(); return; }
  if (screen === 'match' && match && !ui.paused) {
    const frame = input.frame();
    stepMatch(match, dt, frame, sound);
    if (match.phase === 'fulltime' && !lastResultSettled) {
      lastResultSettled = true;
      if (ui.mode === 1) settleCupTie();
      if (ui.mode === 2) settleLeague();
      if (ui.mode === 1 && ui.cup) { match.showBracket = true;
        match.statsPanelAt = { x: 24, y: 262, w: 330 }; }
      if (ui.mode === 2 && ui.league) { match.showLeague = true;
        match.statsPanelAt = { x: 24, y: 262, w: 330 };
        match.showAnalysis = true; }
      sound.rainLoop(false);
    }
  } else input.frame();
  render();
}

// ---- Boot: shot staging, headless test, or the live game. ----
if (shotName) {
  ui.mode = 1;
  const rng = makeRng(seed);
  match = createMatch({ rng, homeClub: CLUBS[0], awayClub: CLUBS[1],
    homeFormation: FORMATIONS[1], awayFormation: FORMATIONS[0],
    difficulty: DIFFICULTIES[1], weather: WEATHERS[0], matchSeconds: 240,
    mode: 'cup', roundLabel: 'ROOF CUP' });
  stageShot(match, shotName);
  match.time = 12.4;
  screen = 'match';
  render();
  document.title = `ROOFTOP DERBY shot ${shotName} ready`;
} else if (params.get('test') === '1') {
  runHeadlessTest();
} else {
  requestAnimationFrame(loop);
}

function runHeadlessTest() {
  const log = { errors: [] };
  window.addEventListener('error', (e) => log.errors.push(String(e.message)));
  ui.mode = 1; ui.length = 0;
  const rng = makeRng(seed);
  match = createMatch({ rng, homeClub: CLUBS[0], awayClub: CLUBS[1],
    homeFormation: FORMATIONS[1], awayFormation: FORMATIONS[0],
    difficulty: DIFFICULTIES[1], weather: WEATHERS[2], matchSeconds: 120,
    mode: 'cup', roundLabel: 'TEST CUP TIE' });
  screen = 'match';
  const idle = { mx: 0, my: 0, sprint: false, aim: { x: 90, y: 34 } };
  // 1) Keyboard movement moves the controlled player.
  const before = { x: match.controlled.x, y: match.controlled.y };
  match.phase = 'play';
  for (let i = 0; i < 40; i++) stepMatch(match, 1 / 30, { ...idle, mx: 1, sprint: true }, null);
  log.moved = Math.hypot(match.controlled.x - before.x, match.controlled.y - before.y);
  // 2) Pass and charged shot leave the boot.
  match.phase = 'play'; match.setPiece = null;
  match.ball.owner = match.controlled; match.ball.lastTouch = match.controlled;
  stepMatch(match, 1 / 30, { ...idle, pass: true }, null);
  log.passReleased = match.ball.owner === null;
  for (let i = 0; i < 90; i++) stepMatch(match, 1 / 30, idle, null);
  match.phase = 'play'; match.setPiece = null;
  match.ball.owner = match.controlled;
  match.charge = 0.9;
  stepMatch(match, 1 / 30, { ...idle, shootReleased: true, aim: { x: 105, y: 31 } }, null);
  log.shotReleased = match.ball.owner === null && Math.hypot(match.ball.vx, match.ball.vy) > 15;
  log.shotsCounted = match.teams[0].stats.shots;
  // 3) Substitution works.
  log.subMade = !!doSubstitution(match, 0, null);
  // 3b) v2 systems: skill move, mentality cycle, offside+VAR, ratings, shot map.
  match.phase='play'; match.setPiece=null;
  match.ball.owner=match.controlled; match.controlled.skillCd=0;
  log.skillMove = doSkillMove(match, match.controlled, null);
  log.skillsCounted = match.teams[0].stats.skills;
  const mentBefore = match.mentality[0];
  cycleMentality(match, 0, null);
  log.mentalityCycled = match.mentality[0] !== mentBefore;
  const recv = match.teams[0].players[9];
  recv.x = 92; recv.y = 34;
  match.teams[1].players.forEach((p,i)=>{ if(i>0){p.x=55;p.y=6+i*2;} });
  match.teams[1].players[0].x=104; match.teams[1].players[0].y=34;
  const passer = match.teams[0].players[7]; passer.x=78; passer.y=34;
  match.teams[0].players.forEach((p,i)=>{ if(p!==recv&&p!==passer){p.x=30;p.y=8+i*5;} });
  match.ball.owner=passer; match.ball.x=78; match.ball.y=34; match.controlled=passer; match.phase='play';
  stepMatch(match, 1/30, {...idle, pass:true, aim:{x:92,y:34}}, null);
  for(let i=0;i<240 && match.teams[0].stats.offsides===0;i++){
    recv.x=92; recv.y=34; recv.vx=recv.vy=0; recv.think=99; recv.intent=null; recv.kickCd=0; match.ball.kickCd=0;
    for (const tm of match.teams) for (const p of tm.players)
      if (p!==recv) { p.think=99; p.intent=null; p.vx=p.vy=0; }
    if (match.phase!=='play') match.phase='play';
    stepMatch(match,1/30,idle,null); }
  log.offsideCalled = match.teams[0].stats.offsides;
  log.varShown = !!match.varCheck || log.offsideCalled>0;
  log.topRating = topRated(match,1)[0]?.formRating;
  log.shotMapCount = match.shotMap.length;
  log.heatCells = match.touchHeat.filter(v=>v>0).length;
  // 4) Fast-forward the whole match (halves, golden goal, shootout if needed).
  let steps = 0;
  while (match.phase !== 'fulltime' && steps < 40000) {
    if (match.phase === 'halftime') startSecondHalf(match, null);
    const frame = { ...idle };
    if (match.phase === 'setpiece' && match.setPiece && match.setPiece.team === 0)
      frame.takeSetPiece = true;
    if (match.phase === 'shootout' && match.shootout && match.shootout.turn === 0)
      frame.shootReleased = true;
    stepMatch(match, 1 / 20, frame, null);
    steps++;
  }
  log.steps = steps;
  log.finalPhase = match.phase;
  log.score = [match.teams[0].score, match.teams[1].score];
  log.result = match.result;
  log.stats = match.teams.map(t => t.stats);
  log.commentaryLines = match.commentary.length;
  // 5) v4 league: a whole 7-matchday season settles, table + boot sane.
  const lg = createLeague('volt');
  const lgRng = makeRng(1234);
  let lgDays = 0;
  while (nextLeagueFixture(lg)) {
    const fx = nextLeagueFixture(lg).fixture;
    const ph = fx.home === 'volt';
    settleLeagueDay(lg, ph ? 3 : 1, ph ? 1 : 3,
      [{ club: 'volt', name: 'K.V VOLTA' }, { club: 'volt', name: 'K.V VOLTA' }], lgRng);
    lgDays++;
  }
  log.leagueDays = lgDays;
  log.leagueChampion = lg.champion;
  log.leagueDerby = derbyFor('volt', 'metro')?.name;
  log.demoChampion = demoLeague().champion;
  render();
  const el = document.getElementById('status');
  el.textContent = 'TEST ' + JSON.stringify(log);
  document.title = 'TEST DONE ' + log.finalPhase + ' ' + log.score.join('-');
  window.__RD_TEST = log;
}

window.__RD = { get match() { return match; }, ui, startMatch, stepMatch };
