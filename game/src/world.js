// Match simulation: ball physics with spin and train-wind gusts, six set
// pieces, fouls and cards, stamina and substitutions, live stats with xG,
// commentary, golden-goal extra time and a penalty shootout.
import { PITCH, WEATHERS, MENTALITIES, SKILL_MOVES, clamp, dist, angleTo } from './config.js';
import { buildSquad } from './teams.js';
import { offBallIntent, carrierDecision, anchorPoint } from './ai.js';

const COMMENTARY = {
  kickoff: ['Under the floodlights, we are rolling on the roof!', 'The metro hums below as we kick off.'],
  pass: ['Crisp passing, stretching the press.', 'They are moving it like a train on rails.'],
  shot: ['He lets fly!', 'Struck with venom from the edge!'],
  save: ['What a stop! The keeper read it all the way!', 'Fingertips! The roof holds its breath!'],
  post: ['OFF THE POST! The frame is still ringing!', 'Woodwork! So close on the skyline!'],
  foul: ['A crunching challenge — the whistle goes.', 'Late and clumsy. Free kick.'],
  card: ['Yellow card shown. One more and he walks the plank.', 'Into the book he goes.'],
  corner: ['Corner kick — bodies pile into the box.', 'Whipped toward the near post zone.'],
  train: ['A train thunders past the roof — hold onto the ball!', 'Train-wind! The gust bends everything!'],
  goal: ['GOOOAL! The rooftop erupts!', 'It ripples the net above the city!'],
  sub: ['Fresh legs coming on.', 'A change from the bench.'],
  half: ['Half-time on the roof. Coaches earn their money now.'],
  full: ['Full-time! The skyline has its winner.'],
};
const pick = (rng, arr) => arr[(rng() * arr.length) | 0];

export function expectedGoals(x, y, dir) {
  const gx = dir > 0 ? PITCH.length : 0;
  const d = dist(x, y, gx, PITCH.width / 2);
  const a1 = Math.atan2(PITCH.width / 2 - PITCH.goalWidth / 2 - y, Math.abs(gx - x));
  const a2 = Math.atan2(PITCH.width / 2 + PITCH.goalWidth / 2 - y, Math.abs(gx - x));
  const angle = Math.abs(a2 - a1);
  return clamp(1 / (1 + Math.exp(-(angle * 3.4 - d * 0.11 - 1.3))), 0.01, 0.97);
}

function makePlayer(card, teamIdx, slot) {
  return { ...card, team: teamIdx, slot, x: 0, y: 0, vx: 0, vy: 0, face: 0,
    stamina: 1, yellow: 0, active: true, think: Math.random() * 0.3,
    intent: null, dive: 0, diveDir: 0, tackleCd: 0, kickCd: 0, runPhase: Math.random() * 6,
    goals: 0, assists: 0, formRating: 6.5, skillCd: 0, stumble: 0,
    isHumanControlled: false };
}

export function createMatch(opts) {
  const { rng, homeClub, awayClub, homeFormation, awayFormation, difficulty,
    weather, matchSeconds, mode, roundLabel } = opts;
  const mkTeam = (club, formation, dir) => {
    const squad = buildSquad(club, formation, rng);
    return { club, formation, dir, score: 0, subsUsed: 0,
      players: squad.starters.map((c, i) => makePlayer(c, dir > 0 ? 0 : 1, i)),
      bench: squad.bench,
      stats: { shots: 0, onTarget: 0, passes: 0, passesDone: 0, tackles: 0,
        fouls: 0, corners: 0, possession: 0, xg: 0, skills: 0, offsides: 0 } };
  };
  const match = {
    rng, difficulty, weather, matchSeconds, mode, roundLabel: roundLabel || 'FRIENDLY',
    teams: [mkTeam(homeClub, homeFormation, 1), mkTeam(awayClub, awayFormation, -1)],
    ball: { x: 52.5, y: 34, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, owner: null,
      lastTouch: null, intended: null, shotBy: null, trail: [] },
    phase: 'kickoff', phaseTimer: 1.6, half: 1, clock: 0, stoppage: 2 + ((rng() * 3) | 0),
    controlled: null, charge: 0, charging: false,
    commentary: [], momentum: 0, momentumHistory: [],
    train: { timer: 14 + rng() * 8, state: 'idle', dir: 1, speed: 6, x: -300, warnT: 0, gustT: 0 },
    confetti: [], banner: null, bannerT: 0, setPiece: null, lastScorer: null,
    shootout: null, goldenGoal: false, result: null, time: 0, crowdLevel: 0.25,
    events: [], paused: false, shake: 0,
    mentality: [2, 2], mentalityTimer: 4, shotMap: [], touchHeat: new Array(14*9).fill(0),
    varCheck: null, offsidePending: null, lastPasser: null, skillFlash: null,
    weatherTimer: 50 + rng() * 45, weatherShifts: 0,
  };
  match.teams[0].players.forEach(p => p.team = 0);
  match.teams[1].players.forEach(p => p.team = 1);
  resetKickoff(match, 0);
  say(match, pick(rng, COMMENTARY.kickoff));
  return match;
}

export function say(match, text) {
  match.commentary.unshift({ minute: matchMinute(match), text });
  match.commentary = match.commentary.slice(0, 6);
}
export function bumpRating(player, delta) {
  if (player) player.formRating = clamp((player.formRating ?? 6.5) + delta, 4.5, 10);
}
export function topRated(match, n = 5) {
  return match.teams.flatMap(t => t.players.filter(p => p.active))
    .sort((a, b) => b.formRating - a.formRating).slice(0, n);
}
// Offside snapshot at the moment a pass is kicked: receiver vs 2nd-last defender.
function offsideSnapshot(match, passer, target) {
  const team = match.teams[passer.team];
  const defs = match.teams[1-passer.team].players.filter(p => p.active)
    .map(p => (p.x - 52.5) * team.dir).sort((a,b) => b - a);
  const line = defs[1] ?? 52.5;
  const recv = (target.x - 52.5) * team.dir;
  const ballPos = (passer.x - 52.5) * team.dir;
  return { receiver: target, margin: recv - Math.max(line, ballPos, 0),
    offside: recv > Math.max(line, ballPos, 0) + 0.15, lineX: 52.5 + line * team.dir };
}
export function cycleMentality(match, teamIdx, sound) {
  match.mentality[teamIdx] = (match.mentality[teamIdx] + 1) % MENTALITIES.length;
  const m = MENTALITIES[match.mentality[teamIdx]];
  say(match, `📋 ${match.teams[teamIdx].club.short} mentality: ${m.name} (line ${m.line>=0?'+':''}${m.line}m, press ${m.press>=0?'+':''}${m.press})`);
  if (sound) sound.uiPick();
  return m;
}
// R: one of 4 skill moves, chosen by the nearest defender; beats him, costs stamina.
export function doSkillMove(match, player, sound) {
  if (!player || match.ball.owner !== player || player.skillCd > 0) return null;
  const team = match.teams[player.team];
  const opp = match.teams[1-player.team].players.filter(p => p.active && p.role !== 'GK')
    .sort((a,b) => dist(a.x,a.y,player.x,player.y) - dist(b.x,b.y,player.x,player.y))[0];
  const d = opp ? dist(opp.x,opp.y,player.x,player.y) : 99;
  const idx = d > 5 ? 0 : d > 3.2 ? 1 : Math.abs(opp.y-player.y) < 1.1 ? 2 : 3;
  const move = SKILL_MOVES[idx];
  player.skillCd = 2.6; player.stamina = clamp(player.stamina - 0.05, 0, 1);
  const side = opp && opp.y > player.y ? -1 : 1;
  player.vx += team.dir * (idx === 0 ? 8.5 : 6.5);
  player.vy += side * (idx === 2 ? 1.5 : 5.5);
  player.face = Math.atan2(player.vy, player.vx);
  if (opp && d < 5.5) { opp.stumble = 1.15; opp.tackleCd = Math.max(opp.tackleCd, 1.2);
    bumpRating(opp, -0.18); }
  team.stats.skills++; bumpRating(player, 0.22);
  match.skillFlash = { player, move, t: 1.5 };
  match.momentum = clamp(match.momentum + (player.team===0?0.16:-0.16), -1, 1);
  say(match, `✨ ${player.short}: ${move}! ${opp && d<5.5 ? opp.short+' is left grasping at neon.' : 'The roof roars.'}`);
  if (sound) sound.kick(0.3);
  return move;
}
export function matchMinute(match) {
  const halfSec = match.matchSeconds / 2;
  const base = match.goldenGoal ? 90 : (match.half - 1) * 45;
  return Math.min(90 + match.stoppage + 15, Math.floor(base + (match.clock / halfSec) * 45));
}
export function clockLabel(match) {
  const halfSec = match.matchSeconds / 2;
  const mins = (match.goldenGoal ? 90 : (match.half - 1) * 45) + (match.clock / halfSec) * 45;
  const m = Math.floor(mins), s = Math.floor((mins - m) * 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function resetKickoff(match, kickTeam) {
  for (const team of match.teams) for (const p of team.players) {
    if (!p.active) continue;
    const a = anchorPoint({ ...match, ball: { x: 52.5, y: 34 } }, p);
    p.x = a.x; p.y = a.y; p.vx = p.vy = 0; p.dive = 0;
    p.face = team.dir > 0 ? 0 : Math.PI;
  }
  const taker = match.teams[kickTeam].players[9];
  taker.x = 52.5 - match.teams[kickTeam].dir * 0.8; taker.y = 34;
  const partner = match.teams[kickTeam].players[10];
  partner.x = 52.5 - match.teams[kickTeam].dir * 0.8; partner.y = 31.5;
  match.ball = { ...match.ball, x: 52.5, y: 34, vx: 0, vy: 0, z: 0, vz: 0, spin: 0,
    owner: taker, lastTouch: taker, intended: null, shotBy: null, trail: [] };
  match.phase = 'kickoff'; match.phaseTimer = 1.4;
  match.controlled = match.teams[0].players[7];
}

function giveBall(match, player) {
  const pend = match.offsidePending;
  if (pend && pend.receiver === player && pend.offside && match.phase === 'play') {
    match.offsidePending = null;
    match.teams[player.team].stats.offsides++;
    bumpRating(player, -0.25);
    match.varCheck = { t: 2.6, text: `VAR: OFFSIDE — ${player.short} ${pend.margin.toFixed(1)}m beyond the line`,
      lineX: pend.lineX };
    say(match, `🚩 Flag up! ${player.short} was offside — VAR confirms, free kick.`);
    startSetPiece(match, 'freekick', 1 - player.team, player.x, player.y, null);
    return;
  }
  if (pend && pend.receiver !== player) match.offsidePending = null;
  match.ball.owner = player; match.ball.lastTouch = player;
  match.ball.vx = match.ball.vy = match.ball.vz = 0; match.ball.z = 0; match.ball.spin = 0;
  match.ball.intended = null; match.ball.shotBy = null;
  if (player.team === 0 && player.role !== 'GK') match.controlled = player;
}

export function kickBall(match, player, angle, power, lift = 0, spin = 0) {
  const b = match.ball;
  b.owner = null; b.lastTouch = player; b.kickCd = 0.18;
  b.vx = Math.cos(angle) * power; b.vy = Math.sin(angle) * power;
  b.vz = lift; b.spin = spin; b.trail = [];
  player.kickCd = 0.25;
}

export function doPass(match, player, target, through = false, sound) {
  const team = match.teams[player.team];
  const lead = through ? 6.5 : 1.2;
  const tx = clamp(target.x + team.dir * lead, 1, PITCH.length - 1);
  const ty = target.y + (through ? (target.y < 34 ? 2 : -2) : 0);
  const d = dist(player.x, player.y, tx, ty);
  const power = clamp(d * 1.55, 9, 30);
  match.offsidePending = match.phase === 'play' ? offsideSnapshot(match, player, target) : null;
  match.lastPasser = player;
  kickBall(match, player, angleTo(player.x, player.y, tx, ty), power, through ? 1.6 : 0.4);
  match.ball.intended = target; match.ball.shotBy = null;
  team.stats.passes++;
  if (sound) sound.kick(0.35);
  if (match.rng() < 0.16) say(match, pick(match.rng, COMMENTARY.pass));
}

export function doShoot(match, player, aimY, power01, sound) {
  const team = match.teams[player.team];
  const gx = team.dir > 0 ? PITCH.length + 0.5 : -0.5;
  const gy = clamp(aimY, PITCH.width / 2 - 4.6, PITCH.width / 2 + 4.6);
  const d = dist(player.x, player.y, gx, gy);
  const power = 19 + power01 * 17;
  const lift = clamp(d * 0.16, 1.2, 5.2) * (0.5 + power01);
  const spin = (gy < PITCH.width / 2 ? 1 : -1) * power01 * 1.15 * team.dir;
  kickBall(match, player, angleTo(player.x, player.y, gx, gy), power, lift, spin);
  match.ball.shotBy = player; match.ball.intended = null;
  const xg = expectedGoals(player.x, player.y, team.dir);
  team.stats.shots++; team.stats.xg += xg;
  match.shotMap.push({ x: player.x, y: player.y, team: player.team, xg, goal: false, minute: matchMinute(match) });
  bumpRating(player, 0.08 + xg * 0.25);
  match.lastShotXg = xg;
  match.momentum = clamp(match.momentum + (player.team === 0 ? 0.35 : -0.35), -1, 1);
  say(match, `${player.short} — ${pick(match.rng, COMMENTARY.shot)} (xG ${xg.toFixed(2)})`);
  if (sound) sound.kick(0.5 + power01 * 0.5);
}

export function doTackle(match, player, sound) {
  if (player.tackleCd > 0) return;
  player.tackleCd = 0.9;
  const owner = match.ball.owner;
  const team = match.teams[player.team];
  if (!owner || owner.team === player.team) { // press: lunge toward ball
    player.vx += Math.cos(player.face) * 6; player.vy += Math.sin(player.face) * 6;
    return;
  }
  const d = dist(player.x, player.y, owner.x, owner.y);
  if (d > 2.6) { player.vx += Math.cos(angleTo(player.x, player.y, owner.x, owner.y)) * 7;
    player.vy += Math.sin(angleTo(player.x, player.y, owner.x, owner.y)) * 7; return; }
  team.stats.tackles++;
  if (sound) sound.tackle();
  const fromBehind = Math.cos(owner.face - angleTo(owner.x, owner.y, player.x, player.y)) < -0.25;
  const foulChance = (fromBehind ? 0.34 : 0.1) * (match.weather.id === 'rain' ? 1.5 : 1);
  if (match.rng() < foulChance) { bumpRating(player, -0.3); return commitFoul(match, player, owner, sound); }
  if (match.rng() < 0.63) {
    bumpRating(player, 0.28);
    giveBall(match, player);
    say(match, `${player.short} wins it cleanly for ${team.club.short}!`);
    match.momentum = clamp(match.momentum + (player.team === 0 ? 0.18 : -0.18), -1, 1);
  } else {
    kickBall(match, owner, angleTo(owner.x, owner.y, player.x, player.y) + 1.2, 7, 1);
    say(match, `Loose ball after the challenge!`);
  }
}

function commitFoul(match, offender, victim, sound) {
  const team = match.teams[offender.team];
  team.stats.fouls++;
  say(match, `${offender.short}: ${pick(match.rng, COMMENTARY.foul)}`);
  if (sound) sound.whistle(1);
  if (match.rng() < 0.42) {
    offender.yellow++;
    say(match, `🟨 ${offender.short} — ${pick(match.rng, COMMENTARY.card)}`);
    if (sound) sound.card();
    if (offender.yellow >= 2) {
      offender.active = false;
      say(match, `🟥 Second yellow! ${offender.short} is sent off — ${team.club.short} down to ten!`);
      if (match.controlled === offender) match.controlled = team.players.find(p => p.active && p.role !== 'GK');
    }
  }
  const defDir = team.dir;
  const inBox = defDir > 0 ? victim.x < PITCH.boxDepth && Math.abs(victim.y - 34) < PITCH.boxWidth / 2
    : victim.x > PITCH.length - PITCH.boxDepth && Math.abs(victim.y - 34) < PITCH.boxWidth / 2;
  if (inBox) startSetPiece(match, 'penalty', 1 - offender.team, victim.x, victim.y, sound);
  else startSetPiece(match, 'freekick', 1 - offender.team, victim.x, victim.y, sound);
}

export function startSetPiece(match, kind, teamIdx, x, y, sound) {
  const team = match.teams[teamIdx];
  const b = match.ball;
  b.owner = null; b.vx = b.vy = b.vz = 0; b.z = 0; b.shotBy = null;
  let bx = x, by = y;
  if (kind === 'corner') { bx = team.dir > 0 ? PITCH.length - 0.6 : 0.6; by = y < 34 ? 0.6 : PITCH.width - 0.6;
    team.stats.corners++; say(match, pick(match.rng, COMMENTARY.corner)); }
  if (kind === 'goalkick') { bx = team.dir > 0 ? 5.5 : PITCH.length - 5.5; by = 34; }
  if (kind === 'throwin') { by = y < 34 ? 0.4 : PITCH.width - 0.4; bx = clamp(x, 2, PITCH.length - 2); }
  if (kind === 'penalty') { bx = team.dir > 0 ? PITCH.length - PITCH.penaltySpot : PITCH.penaltySpot; by = 34;
    say(match, `PENALTY to ${team.club.name}! The roof is shaking!`); }
  b.x = bx; b.y = by;
  // Taker: best-rated outfielder nearby (or the striker for a penalty).
  const taker = kind === 'penalty' ? team.players[9]
    : kind === 'goalkick' ? team.players[0]
    : team.players.filter(p => p.active && p.role !== 'GK')
        .sort((a, c) => dist(a.x, a.y, bx, by) - dist(c.x, c.y, bx, by))[0];
  taker.x = bx - team.dir * 1.1; taker.y = by; taker.face = team.dir > 0 ? 0 : Math.PI;
  giveBall(match, taker); b.x = bx; b.y = by;
  // Attackers flood the box for corners / wide free kicks; wall for central FKs.
  if (kind === 'corner' || (kind === 'freekick' && Math.abs(bx - (team.dir > 0 ? PITCH.length : 0)) < 34)) {
    const gx = team.dir > 0 ? PITCH.length : 0;
    team.players.filter(p => p.active && p !== taker && ['ST','CB','AM','CM'].includes(p.role))
      .slice(0, 5).forEach((p, i) => { p.x = gx - team.dir * (6 + (i % 3) * 3.4);
        p.y = 34 + (i - 2) * 4.4; });
    match.teams[1 - teamIdx].players.filter(p => p.active && ['CB','LB','RB','DM'].includes(p.role))
      .slice(0, 5).forEach((p, i) => { p.x = gx - team.dir * (5 + (i % 2) * 3);
        p.y = 34 + (i - 2) * 4.8; });
  }
  if (kind === 'freekick') {
    const gx = team.dir > 0 ? PITCH.length : 0;
    const wallX = bx + Math.sign(gx - bx) * 9.15;
    match.teams[1 - teamIdx].players.filter(p => p.active && p.role !== 'GK')
      .slice(0, 4).forEach((p, i) => { p.x = clamp(wallX, 2, PITCH.length - 2);
        p.y = clamp(by + (i - 1.5) * 1.1, 3, PITCH.width - 3); p.face = team.dir > 0 ? Math.PI : 0; });
  }
  if (kind === 'penalty') {
    for (const t of match.teams) for (const p of t.players)
      if (p.active && p !== taker && p.role !== 'GK') { p.x = 52.5 + (p.slot - 5) * 2.2; p.y = 12 + (p.slot % 4) * 3; }
    const gk = match.teams[1 - teamIdx].players[0];
    gk.x = team.dir > 0 ? PITCH.length - 0.6 : 0.6; gk.y = 34;
  }
  match.setPiece = { kind, team: teamIdx, taker, timer: teamIdx === 0 ? 99 : 1.5 + match.rng() };
  match.phase = 'setpiece'; match.phaseTimer = 0;
  if (teamIdx === 0 && taker.role !== 'GK') match.controlled = taker;
  if (sound) sound.whistle(1);
}

function takeSetPiece(match, aim, sound) {
  const sp = match.setPiece; if (!sp) return;
  const { kind, taker } = sp; const team = match.teams[sp.team];
  match.setPiece = null; match.phase = 'play';
  if (kind === 'penalty') {
    const aimY = aim ? aim.y : 34 + (match.rng() < 0.5 ? -2.6 : 2.6);
    doShoot(match, taker, aimY, 0.75, sound);
    const gk = match.teams[1 - sp.team].players[0];
    gk.dive = 0.7; gk.diveDir = aimY < 34 ? -1 : 1;
    if (match.rng() < 0.3) gk.diveDir *= -1; // keeper guesses wrong sometimes
    return;
  }
  if (kind === 'corner' || (kind === 'freekick' && dist(taker.x, taker.y, team.dir > 0 ? 105 : 0, 34) < 36 && match.rng() < 0.6)) {
    const gx = team.dir > 0 ? PITCH.length : 0;
    const tx = gx - team.dir * (5 + match.rng() * 6), ty = 34 + (match.rng() - 0.5) * 12;
    const d = dist(taker.x, taker.y, tx, ty);
    kickBall(match, taker, angleTo(taker.x, taker.y, tx, ty), clamp(d * 1.35, 12, 27), 4.6,
      (ty < 34 ? 1 : -1) * 1.6);
    match.ball.intended = null;
    if (sound) sound.kick(0.6);
    return;
  }
  const mates = team.players.filter(p => p.active && p !== taker && p.role !== 'GK');
  const target = aim ? mates.sort((a, c) => dist(a.x, a.y, aim.x, aim.y) - dist(c.x, c.y, aim.x, aim.y))[0]
    : mates.sort((a, c) => (c.x - a.x) * team.dir)[0];
  doPass(match, taker, target, false, sound);
}

export function doSubstitution(match, teamIdx, sound) {
  const team = match.teams[teamIdx];
  if (team.subsUsed >= 5 || !team.bench.length) return null;
  const tired = team.players.filter(p => p.active && p.role !== 'GK')
    .sort((a, b) => a.stamina - b.stamina)[0];
  const benchIdx = team.bench.findIndex(c => c.role !== 'GK');
  if (!tired || benchIdx < 0) return null;
  const card = team.bench.splice(benchIdx, 1)[0];
  const fresh = makePlayer(card, teamIdx, tired.slot);
  fresh.x = tired.x; fresh.y = tired.y; fresh.face = tired.face;
  team.players[tired.slot] = fresh;
  if (match.ball.owner === tired) giveBall(match, fresh);
  if (match.controlled === tired) match.controlled = fresh;
  team.subsUsed++;
  say(match, `🔁 ${team.club.short}: ${fresh.short} on for ${tired.short}. ${pick(match.rng, COMMENTARY.sub)}`);
  if (sound) sound.uiPick();
  return fresh;
}

function scoreGoal(match, scoringTeam, sound) {
  const team = match.teams[scoringTeam];
  team.score++;
  const scorer = match.ball.shotBy && match.ball.shotBy.team === scoringTeam
    ? match.ball.shotBy : match.ball.lastTouch;
  if (scorer) { scorer.goals++; bumpRating(scorer, 1.15);
    if (match.lastPasser && match.lastPasser.team === scoringTeam && match.lastPasser !== scorer) {
      match.lastPasser.assists++; bumpRating(match.lastPasser, 0.7); } }
  const lastShot = [...match.shotMap].reverse().find(s => s.team === scoringTeam && !s.goal);
  if (lastShot) lastShot.goal = true;
  match.lastScorer = { player: scorer, team: scoringTeam, minute: matchMinute(match),
    xg: match.lastShotXg || 0.3 };
  team.stats.onTarget++;
  match.banner = `GOAL! ${match.teams[0].club.short} ${match.teams[0].score}–${match.teams[1].score} ${match.teams[1].club.short}`;
  match.bannerT = 2.8; match.phase = 'goal'; match.phaseTimer = 2.8; match.shake = 0.5;
  say(match, `⚽ ${scorer ? scorer.short : team.club.short} scores! ${pick(match.rng, COMMENTARY.goal)}`);
  for (let i = 0; i < 220; i++) match.confetti.push({
    x: match.ball.x, y: match.ball.y, vx: (match.rng() - 0.5) * 16, vy: (match.rng() - 0.5) * 16,
    z: 2 + match.rng() * 4, vz: 2 + match.rng() * 5, rot: match.rng() * 6,
    color: [team.club.primary, team.club.trim, '#ffffff', '#ffd60a'][(match.rng() * 4) | 0], life: 2.6 });
  if (sound) { sound.goal(); sound.whistle(1); }
  match.momentum = clamp(match.momentum + (scoringTeam === 0 ? 0.6 : -0.6), -1, 1);
}

function endHalfOrMatch(match, sound) {
  if (match.goldenGoal) return startShootout(match, sound);
  if (match.half === 1) {
    match.phase = 'halftime'; match.phaseTimer = 0;
    say(match, pick(match.rng, COMMENTARY.half));
    if (sound) sound.whistle(2);
    return;
  }
  if (match.mode === 'cup' && match.teams[0].score === match.teams[1].score) {
    match.goldenGoal = true; match.clock = 0; match.phase = 'kickoff'; match.phaseTimer = 1.6;
    match.banner = 'GOLDEN GOAL — NEXT GOAL WINS THE TIE'; match.bannerT = 2.6;
    say(match, 'Level at full-time! Golden goal extra time on the roof!');
    resetKickoff(match, match.rng() < 0.5 ? 0 : 1);
    match.phaseTimer = 1.6;
    if (sound) sound.whistle(2);
    return;
  }
  finishMatch(match, sound);
}

export function finishMatch(match, sound) {
  match.phase = 'fulltime'; match.phaseTimer = 0;
  match.motm = topRated(match, 1)[0] || null;
  match.showAnalysis = true;
  const [a, b] = match.teams;
  match.result = { home: a.score, away: b.score,
    winner: a.score > b.score ? 0 : b.score > a.score ? 1 : -1,
    shootout: match.shootout ? { home: match.shootout.score[0], away: match.shootout.score[1] } : null };
  say(match, pick(match.rng, COMMENTARY.full));
  if (sound) sound.whistle(3);
  for (let i = 0; i < 320; i++) match.confetti.push({
    x: 20 + match.rng() * 65, y: 8 + match.rng() * 52, vx: (match.rng() - 0.5) * 6,
    vy: (match.rng() - 0.5) * 6, z: 6 + match.rng() * 8, vz: 0, rot: match.rng() * 6,
    color: ['#ffd60a', '#ff7b00', '#00b4d8', '#9d4edd', '#ffffff'][(match.rng() * 5) | 0], life: 4 });
}

export function startSecondHalf(match, sound) {
  match.half = 2; match.clock = 0; match.stoppage = 2 + ((match.rng() * 3) | 0);
  for (const t of match.teams) { t.dir *= -1; for (const p of t.players) p.stamina = clamp(p.stamina + 0.25, 0, 1); }
  resetKickoff(match, 1);
  say(match, 'Second half — teams swap ends, the wind does not care.');
  if (sound) sound.whistle(1);
}

// ---- Penalty shootout: best of five, then sudden death. ----
export function startShootout(match, sound) {
  match.shootout = { round: 0, turn: 0, score: [0, 0], taken: [0, 0],
    history: [], state: 'aim', timer: 0, message: 'PENALTY SHOOTOUT — BEST OF FIVE' };
  match.phase = 'shootout';
  setupShootoutKick(match);
  say(match, 'Golden goal could not split them — penalties under the floodlights!');
  if (sound) sound.whistle(2);
}
function setupShootoutKick(match) {
  const so = match.shootout;
  const teamIdx = so.turn;
  const team = match.teams[teamIdx];
  const shooter = team.players.filter(p => p.active && p.role !== 'GK')[so.taken[teamIdx] % 10];
  const bx = team.dir > 0 ? PITCH.length - PITCH.penaltySpot : PITCH.penaltySpot;
  shooter.x = bx - team.dir * 1.2; shooter.y = 34; shooter.face = team.dir > 0 ? 0 : Math.PI;
  const gk = match.teams[1 - teamIdx].players[0];
  gk.x = team.dir > 0 ? PITCH.length - 0.6 : 0.6; gk.y = 34; gk.dive = 0;
  for (const t of match.teams) for (const p of t.players)
    if (p.active && p !== shooter && p.role !== 'GK') { p.x = 52.5 + (p.slot - 5) * 2.4; p.y = 10 + (p.slot % 5) * 3.4; }
  match.ball = { ...match.ball, x: bx, y: 34, vx: 0, vy: 0, z: 0, vz: 0, owner: shooter, shotBy: null, intended: null };
  so.shooter = shooter; so.state = 'aim'; so.timer = teamIdx === 0 ? 99 : 1.3;
}
export function shootoutKick(match, aimY, power01, sound) {
  const so = match.shootout; if (!so || so.state !== 'aim') return;
  so.state = 'flight';
  doShoot(match, so.shooter, aimY, power01, sound);
  const gk = match.teams[1 - so.turn].players[0];
  // Human keeper guesses with A/D (match.keeperGuess); AI keeper reads sometimes.
  const guess = so.turn === 1 && match.keeperGuess ? match.keeperGuess
    : (match.rng() < 0.42 ? Math.sign(aimY - 34) || 1 : (match.rng() < 0.5 ? -1 : 1));
  gk.dive = 0.8; gk.diveDir = guess;
  match.keeperGuess = 0;
  // Placement beats a correct guess only when it is truly in the corner.
  const placement = Math.abs(aimY - 34);
  so.pendingSave = placement <= PITCH.goalWidth / 2 &&
    Math.sign(aimY - 34) === guess && placement < 2.95 && match.rng() < 0.82;
}
function resolveShootoutKick(match, scored, sound) {
  const so = match.shootout;
  so.taken[so.turn]++; if (scored) so.score[so.turn]++;
  so.history.push({ team: so.turn, scored, shooter: so.shooter.short });
  so.message = scored ? `${so.shooter.short} SCORES! ${so.score[0]}–${so.score[1]}`
    : `${so.shooter.short} is DENIED! ${so.score[0]}–${so.score[1]}`;
  say(match, so.message);
  const [a, b] = so.score, [ta, tb] = so.taken;
  const decided = (ta >= 5 && tb >= 5 && a !== b) ||
    (a > b + (5 - tb) && ta <= 5 && tb <= 5) || (b > a + (5 - ta) && ta <= 5 && tb <= 5);
  if (decided) {
    match.teams[a > b ? 0 : 1].score += 0; // shootout shown separately
    finishMatch(match, sound);
    match.result.winner = a > b ? 0 : 1;
    match.result.shootout = { home: a, away: b };
    return;
  }
  so.turn = 1 - so.turn; so.state = 'pause'; so.timer = 1.5;
}

// ---- Per-frame step. input: {mx,my,sprint,aim:{x,y}, pass, through,
// shootHeld, shootReleased, tackle, switchPlayer, sub, takeSetPiece} ----
export function stepMatch(match, dt, input, sound) {
  match.time += dt;
  if (match.bannerT > 0) match.bannerT -= dt;
  if (match.varCheck) { match.varCheck.t -= dt; if (match.varCheck.t <= 0) match.varCheck = null; }
  if (match.skillFlash) { match.skillFlash.t -= dt; if (match.skillFlash.t <= 0) match.skillFlash = null; }
  if (match.phase === 'play') {
    const hx = clamp((match.ball.x/105*14)|0,0,13), hy = clamp((match.ball.y/68*9)|0,0,8);
    match.touchHeat[hy*14+hx] += dt;
    match.weatherTimer -= dt;
    if (match.weatherTimer <= 0) { match.weatherTimer = 55 + match.rng()*50;
      if (match.rng() < 0.55) { const pool = WEATHERS.filter(w => w.id !== match.weather.id);
        match.weather = pool[(match.rng()*pool.length)|0]; match.weatherShifts++;
        say(match, `🌦 Sky shift over the roof: ${match.weather.name} — ${match.weather.note}`); } }
    match.mentalityTimer -= dt;
    if (match.mentalityTimer <= 0) { match.mentalityTimer = 5;
      const diff = match.teams[1].score - match.teams[0].score, min = matchMinute(match);
      const want = diff < 0 ? (min > 70 ? 4 : 3) : diff > 0 ? (min > 70 ? 0 : 1) : 2;
      if (want !== match.mentality[1]) { match.mentality[1] = want;
        say(match, `📋 ${match.teams[1].club.short} switch to ${MENTALITIES[want].name}.`); } }
  }
  match.shake = Math.max(0, match.shake - dt);
  for (const c of match.confetti) { c.x += c.vx * dt; c.y += c.vy * dt;
    c.z += c.vz * dt; c.vz -= 7 * dt; if (c.z < 0) { c.z = 0; c.vz = 0; } c.rot += dt * 6; c.life -= dt; }
  match.confetti = match.confetti.filter(c => c.life > 0);
  updateTrain(match, dt, sound);

  if (match.phase === 'goal') {
    stepPlayers(match, dt, {}, sound, true); stepBall(match, dt, sound);
    match.phaseTimer -= dt;
    if (match.phaseTimer <= 0) {
      if (match.goldenGoal) return finishMatch(match, sound);
      resetKickoff(match, 1 - (match.lastScorer ? match.lastScorer.team : 0));
    }
    return;
  }
  if (match.phase === 'kickoff') {
    stepPlayers(match, dt, {}, sound, true);
    match.phaseTimer -= dt;
    if (match.phaseTimer <= 0) {
      match.phase = 'play';
      const owner = match.ball.owner;
      if (owner && owner.team === 1) {
        const mate = match.teams[1].players[6];
        doPass(match, owner, mate, false, sound);
      }
      if (sound) sound.whistle(1);
    }
    return;
  }
  if (['halftime', 'fulltime'].includes(match.phase)) { stepPlayers(match, dt, {}, sound, true); return; }

  if (match.phase === 'shootout') {
    const so = match.shootout;
    stepPlayers(match, dt, {}, sound, true); stepBall(match, dt, sound);
    if (so.state === 'aim') {
      so.timer -= dt;
      if (so.turn === 0 && input.shootReleased) shootoutKick(match, input.aim.y, 0.8, sound);
      else if (so.turn === 1 && so.timer <= 0)
        shootoutKick(match, 34 + (match.rng() < 0.5 ? -1 : 1) * (1.6 + match.rng() * 1.8), 0.8, sound);
    } else if (so.state === 'flight') {
      const b = match.ball;
      const gx = match.teams[so.turn].dir > 0 ? PITCH.length : 0;
      const crossed = match.teams[so.turn].dir > 0 ? b.x > gx + 0.4 : b.x < gx - 0.4;
      const gk = match.teams[1 - so.turn].players[0];
      if (so.pendingSave && Math.abs(b.x - gk.x) < 1.7 && Math.abs(b.y - (34 + gk.diveDir * 2.2)) < 2.6) {
        so.pendingSave = false;
        b.vx = -b.vx * 0.4; b.vy = gk.diveDir * 9; b.vz = 2.5;
        say(match, `${gk.short} SAVES IT!`);
        if (sound) sound.save();
        resolveShootoutKick(match, false, sound);
      } else if (crossed && Math.abs(b.y - 34) < PITCH.goalWidth / 2) { scoreShootoutGoal(match, sound); }
      else if (Math.hypot(b.vx, b.vy) < 2.5 || Math.abs(b.x - gx) > 14 || b.y < 24 || b.y > 44)
        resolveShootoutKick(match, false, sound);
    } else if (so.state === 'pause') {
      so.timer -= dt; if (so.timer <= 0) setupShootoutKick(match);
    }
    return;
  }

  // Clock runs in play and at set pieces.
  match.clock += dt;
  const halfLimit = match.goldenGoal ? match.matchSeconds / 6 : match.matchSeconds / 2;
  if (match.clock >= halfLimit && match.phase === 'play') return endHalfOrMatch(match, sound);

  if (match.phase === 'setpiece') {
    stepPlayers(match, dt, {}, sound, true);
    const sp = match.setPiece;
    if (sp) {
      sp.timer -= dt;
      if (sp.team === 0 && (input.takeSetPiece || input.pass || input.shootReleased))
        takeSetPiece(match, input.aim, sound);
      else if (sp.team === 1 && sp.timer <= 0) takeSetPiece(match, null, sound);
    }
    return;
  }

  // ---- Open play ----
  const owner = match.ball.owner;
  if (owner) match.teams[owner.team].stats.possession += dt;
  match.momentum *= Math.pow(0.5, dt / 14);
  if ((match.time * 2 | 0) !== ((match.time - dt) * 2 | 0))
    match.momentumHistory.push(match.momentum), match.momentumHistory = match.momentumHistory.slice(-90);

  handleHumanInput(match, dt, input, sound);
  stepPlayers(match, dt, input, sound, false);
  stepBall(match, dt, sound);
  checkBallEvents(match, sound);
  const threat = owner ? (owner.team === 0 ? owner.x / PITCH.length : 1 - owner.x / PITCH.length) : 0.4;
  match.crowdLevel = clamp(0.2 + threat * 0.55 + (match.bannerT > 0 ? 0.4 : 0), 0, 1);
  if (sound) sound.crowdExcitement(match.crowdLevel);
}

function scoreShootoutGoal(match, sound) {
  if (sound) sound.goal();
  for (let i = 0; i < 90; i++) match.confetti.push({ x: match.ball.x, y: match.ball.y,
    vx: (match.rng() - 0.5) * 12, vy: (match.rng() - 0.5) * 12, z: 2, vz: 3, rot: 0,
    color: ['#ffd60a', '#ffffff', '#00b4d8'][(match.rng() * 3) | 0], life: 2 });
  resolveShootoutKick(match, true, sound);
}

function updateTrain(match, dt, sound) {
  const tr = match.train;
  if (tr.state === 'idle') {
    tr.timer -= dt;
    if (tr.timer <= 0) {
      tr.state = 'warn'; tr.warnT = 3;
      tr.dir = match.rng() < 0.5 ? 1 : -1;
      tr.speed = 4 + match.rng() * 5;
      say(match, `🚇 Train approaching — gust ${tr.dir > 0 ? '→' : '←'} ${tr.speed.toFixed(1)} m/s in 3s!`);
      if (sound) sound.trainWarning();
    }
  } else if (tr.state === 'warn') {
    tr.warnT -= dt;
    if (tr.warnT <= 0) {
      tr.state = 'gust'; tr.gustT = 3.6; tr.x = tr.dir > 0 ? -260 : 1540;
      say(match, pick(match.rng, COMMENTARY.train));
      if (sound) sound.trainPass();
    }
  } else if (tr.state === 'gust') {
    tr.gustT -= dt; tr.x += tr.dir * dt * 430;
    const b = match.ball;
    if (!b.owner) { // the gust shoves a loose ball down the roof
      b.vx += tr.dir * tr.speed * dt * 1.9;
      b.vy += Math.sin(match.time * 3) * dt * 1.6;
    }
    if (tr.gustT <= 0) { tr.state = 'idle'; tr.timer = 15 + match.rng() * 9; }
  }
}

function handleHumanInput(match, dt, input, sound) {
  const me = match.controlled;
  if (!me || !me.active) return;
  if (input.switchPlayer) {
    const cands = match.teams[0].players.filter(p => p.active && p.role !== 'GK' && p !== me)
      .sort((a, b) => dist(a.x, a.y, match.ball.x, match.ball.y) - dist(b.x, b.y, match.ball.x, match.ball.y));
    if (cands.length) { match.controlled = cands[0]; if (sound) sound.uiMove(); }
  }
  if (input.sub) doSubstitution(match, 0, sound);
  if (input.mentality) cycleMentality(match, 0, sound);
  if (input.skill && match.ball.owner === me) doSkillMove(match, me, sound);
  const owner = match.ball.owner;
  if (owner === me) {
    if (input.pass || input.through) {
      const mates = match.teams[0].players.filter(p => p.active && p !== me && p.role !== 'GK');
      const target = mates.sort((a, b) =>
        dist(a.x, a.y, input.aim.x, input.aim.y) - dist(b.x, b.y, input.aim.x, input.aim.y))[0];
      if (target) doPass(match, me, target, !!input.through, sound);
    } else if (input.shootReleased) {
      doShoot(match, me, input.aim.y, clamp(match.charge, 0.15, 1), sound);
      match.charge = 0;
    }
  } else if (input.tackle) doTackle(match, me, sound);
  if (input.shootHeld && owner === me) match.charge = clamp(match.charge + dt * 1.5, 0, 1);
  else if (!input.shootHeld) match.charge = Math.max(0, match.charge - dt * 3);
}

function stepPlayers(match, dt, input, sound, frozen) {
  const weatherGrip = match.weather.grip;
  for (const team of match.teams) for (const p of team.players) {
    if (!p.active) continue;
    p.tackleCd = Math.max(0, p.tackleCd - dt);
    p.kickCd = Math.max(0, p.kickCd - dt);
    p.skillCd = Math.max(0, (p.skillCd||0) - dt);
    p.stumble = Math.max(0, (p.stumble||0) - dt);
    if (p.dive > 0) { p.dive -= dt; p.y += p.diveDir * dt * 7.5; }
    let tx = p.x, ty = p.y, sprint = false, human = false;
    if (!frozen && p === match.controlled && p.team === 0) {
      human = true;
      const mag = Math.hypot(input.mx || 0, input.my || 0);
      if (mag > 0.05) { tx = p.x + (input.mx / mag) * 12; ty = p.y + (input.my / mag) * 12;
        p.face = Math.atan2(input.my, input.mx); }
      else if (match.ball.owner === p) p.face = angleTo(p.x, p.y, input.aim.x, input.aim.y);
      sprint = !!input.sprint && p.stamina > 0.04;
    } else if (!frozen) {
      p.think -= dt;
      if (p.think <= 0) {
        p.think = match.difficulty.aiThink * (0.7 + match.rng() * 0.6) / match.weather.sight;
        if (match.ball.owner === p) {
          if (p.team === 1 && match.rng() < 0.1) doSkillMove(match, p, sound);
          const d = carrierDecision(match, p, match.rng);
          if (d.action === 'shoot') {
            const aimY = 34 + (match.rng() - 0.5) * 4.4;
            doShoot(match, p, aimY, 0.55 + match.rng() * 0.4, sound);
            p.intent = null;
          } else if (d.action) { doPass(match, p, d.target, d.action === 'through', sound); p.intent = null; }
          else p.intent = d;
        } else p.intent = offBallIntent(match, p);
      }
      if (p.intent) { tx = p.intent.tx; ty = p.intent.ty; sprint = !!p.intent.sprint;
        if (p.intent.tackleWhenClose && match.ball.owner &&
            dist(p.x, p.y, match.ball.owner.x, match.ball.owner.y) < 2.2 &&
            match.rng() < 0.5) doTackle(match, p, sound); }
    } else if (match.phase === 'goal' && match.lastScorer && p.team === match.lastScorer.team) {
      ty = p.y + Math.sin(match.time * 9 + p.slot) * 0.4; // celebration bounce
    }
    const d = dist(p.x, p.y, tx, ty);
    const carrying = match.ball.owner === p;
    let speed = (5.4 + p.rating * 0.022) * p.pace * weatherGrip;
    if (p.team === 1) speed *= match.difficulty.aiSpeed;
    if (sprint) speed *= 1.42;
    if (carrying) speed *= 0.92;
    speed *= 0.72 + p.stamina * 0.38;
    if (p.stumble > 0) speed *= 0.32;
    if (d > 0.35) {
      const vx = ((tx - p.x) / d) * Math.min(speed, d / Math.max(dt, 0.001));
      const vy = ((ty - p.y) / d) * Math.min(speed, d / Math.max(dt, 0.001));
      p.vx = p.vx * 0.55 + vx * 0.45; p.vy = p.vy * 0.55 + vy * 0.45;
      if (!human || Math.hypot(input.mx || 0, input.my || 0) > 0.05)
        p.face = Math.atan2(p.vy, p.vx);
    } else { p.vx *= 0.7; p.vy *= 0.7; }
    p.x = clamp(p.x + p.vx * dt, -1, PITCH.length + 1);
    p.y = clamp(p.y + p.vy * dt, -1, PITCH.width + 1);
    const moving = Math.hypot(p.vx, p.vy);
    p.runPhase += moving * dt * 1.9;
    if (sprint && moving > 4) p.stamina = clamp(p.stamina - dt * 0.045 / p.staminaMax, 0, 1);
    else p.stamina = clamp(p.stamina + dt * 0.012, 0, 1);
  }
  // Gentle separation so players never stack into one blob.
  const all = match.teams.flatMap(t => t.players.filter(p => p.active));
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d > 0.01 && d < 0.85) { const push = (0.85 - d) * 0.5;
      a.x -= (dx / d) * push; a.y -= (dy / d) * push;
      b.x += (dx / d) * push; b.y += (dy / d) * push; }
  }
}

function stepBall(match, dt, sound) {
  const b = match.ball;
  if (b.owner) {
    const o = b.owner;
    b.x = o.x + Math.cos(o.face) * 0.75; b.y = o.y + Math.sin(o.face) * 0.75;
    b.z = 0; b.trail = [];
    return;
  }
  b.trail.push({ x: b.x, y: b.y, z: b.z });
  if (b.trail.length > 16) b.trail.shift();
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > 0.1 && b.spin) { // Magnus curve from a struck, spinning ball
    const px = -b.vy / speed, py = b.vx / speed;
    b.vx += px * b.spin * dt * 1.35; b.vy += py * b.spin * dt * 1.35;
    b.spin *= Math.pow(0.4, dt);
  }
  if (match.weather.id === 'wind') b.vy += Math.sin(match.time * 0.23) * dt * 2.1;
  const fric = b.z > 0.05 ? 0.12 : match.weather.friction;
  const damp = Math.pow(fric, dt);
  b.vx *= damp; b.vy *= damp;
  b.x += b.vx * dt; b.y += b.vy * dt;
  if (b.z > 0 || b.vz > 0) { b.z += b.vz * dt; b.vz -= 13.5 * dt;
    if (b.z <= 0) { b.z = 0; b.vz = Math.abs(b.vz) > 2.4 ? -b.vz * 0.42 : 0; } }
  b.kickCd = Math.max(0, (b.kickCd || 0) - dt);
  if (match.phase !== 'play') return;

  // Posts: bounce off the uprights with a clang.
  for (const gx of [0, PITCH.length]) for (const gy of [34 - PITCH.goalWidth / 2, 34 + PITCH.goalWidth / 2]) {
    if (dist(b.x, b.y, gx, gy) < 0.32 && b.z < 2.44) {
      b.vx = -b.vx * 0.62; b.vy = b.vy * 0.62 + (b.y - gy) * 6;
      b.x += b.vx * 0.03; say(match, pick(match.rng, COMMENTARY.post));
      if (sound) sound.post();
      match.shake = 0.25;
    }
  }
  // Interceptions, catches and saves.
  if (b.kickCd <= 0) for (const team of match.teams) for (const p of team.players) {
    if (!p.active || p.kickCd > 0) continue;
    const reach = p.role === 'GK' ? 1.55 : b.intended === p ? 1.7 : 1.05; // intended receiver stretches for first touch
    if (dist(p.x, p.y, b.x, b.y) < reach && b.z < (p.role === 'GK' ? 2.5 : 1.5)) {
      const ballSpeed = Math.hypot(b.vx, b.vy);
      const isShot = b.shotBy && b.shotBy.team !== p.team;
      if (p.role === 'GK' && isShot) {
        const saveChance = clamp(0.84 - ballSpeed * 0.019 - Math.abs(b.y - 34) * 0.055, 0.12, 0.82)
          * match.weather.sight;
        p.dive = 0.65; p.diveDir = b.y < p.y ? -1 : 1;
        if (match.rng() < saveChance) {
          match.teams[b.shotBy.team].stats.onTarget++; bumpRating(p, 0.42);
          say(match, `${p.short}: ${pick(match.rng, COMMENTARY.save)}`);
          if (sound) sound.save();
          if (ballSpeed < 17 && match.rng() < 0.55) { giveBall(match, p);
            p.think = 0.9;
          } else { // parried away for a possible corner / rebound
            kickBall(match, p, angleTo(p.x, p.y, p.x + team.dir * 18, b.y < 34 ? 6 : 62), 15, 2.4);
            b.shotBy = null;
          }
          return;
        }
        continue; // beaten — ball flies on
      }
      if (ballSpeed < 15 || b.intended === p || p.role === 'GK') {
        const wasPass = b.intended && b.lastTouch && b.lastTouch.team === p.team;
        giveBall(match, p);
        if (wasPass) { match.teams[p.team].stats.passesDone++;
          if (b.lastTouch) bumpRating(b.lastTouch, 0.03); }
        return;
      }
      // Blocked: deflect off a defender's shins.
      b.vx = -b.vx * 0.35 + (match.rng() - 0.5) * 6;
      b.vy = -b.vy * 0.35 + (match.rng() - 0.5) * 6;
      b.lastTouch = p; b.shotBy = null; b.intended = null;
      return;
    }
  }
}

function checkBallEvents(match, sound) {
  const b = match.ball;
  if (b.owner) return;
  const inGoalMouth = Math.abs(b.y - 34) < PITCH.goalWidth / 2 && b.z < 2.44;
  if (b.x > PITCH.length + 0.4 && inGoalMouth) return scoreGoal(match, match.teams[0].dir > 0 ? 0 : 1, sound);
  if (b.x < -0.4 && inGoalMouth) return scoreGoal(match, match.teams[0].dir > 0 ? 1 : 0, sound);
  if (b.y < -0.3 || b.y > PITCH.width + 0.3) {
    const throwTeam = b.lastTouch ? 1 - b.lastTouch.team : 0;
    say(match, `Throw-in to ${match.teams[throwTeam].club.short}.`);
    return startSetPiece(match, 'throwin', throwTeam, b.x, b.y, sound);
  }
  if (b.x > PITCH.length + 0.6 || b.x < -0.6) {
    const rightEnd = b.x > PITCH.length;
    const attackingTeam = match.teams[0].dir > 0 ? (rightEnd ? 0 : 1) : (rightEnd ? 1 : 0);
    if (b.lastTouch && b.lastTouch.team !== attackingTeam)
      return startSetPiece(match, 'corner', attackingTeam, b.x, b.y, sound);
    return startSetPiece(match, 'goalkick', 1 - attackingTeam, b.x, b.y, sound);
  }
}
