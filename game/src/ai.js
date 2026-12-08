// Team AI: formation anchors that breathe with the ball, support runs,
// pressing traps, man-marking, carrier decisions (dribble / pass / shoot)
// and goalkeeper positioning. Returns intents; world.js executes them.
import { PITCH, MENTALITIES, clamp, dist } from './config.js';

export function anchorPoint(match, player) {
  const team = match.teams[player.team];
  const [ax, ay] = team.formation.anchors[player.slot];
  const ballPull = clamp((match.ball.x / PITCH.length - 0.5) * team.dir, -0.5, 0.5);
  let x = team.dir > 0 ? ax * PITCH.length : (1 - ax) * PITCH.length;
  let y = ay * PITCH.width;
  // The whole block slides toward the ball; forwards stay higher.
  const slide = player.role === 'GK' ? 0.04 : 0.16 + ax * 0.1;
  x += ballPull * PITCH.length * slide * team.dir;
  y += (match.ball.y - PITCH.width / 2) * (player.role === 'GK' ? 0.05 : 0.18);
  const ment = MENTALITIES[(match.mentality || [2,2])[player.team]] || MENTALITIES[2];
  if (player.role !== 'GK') { x += ment.line * team.dir * (0.45 + ax * 0.75);
    y = PITCH.width/2 + (y - PITCH.width/2) * ment.width; }
  return { x: clamp(x, 1.5, PITCH.length - 1.5), y: clamp(y, 2, PITCH.width - 2) };
}

export function goalkeeperIntent(match, gk) {
  const team = match.teams[gk.team];
  const goalX = team.dir > 0 ? 1.2 : PITCH.length - 1.2;
  const ball = match.ball;
  const threat = team.dir > 0 ? ball.x < 34 : ball.x > PITCH.length - 34;
  const comeOut = threat ? clamp(10 - Math.abs(ball.x - goalX) * 0.22, 0, 6.5) : 0;
  const x = goalX + team.dir * comeOut;
  const y = clamp(PITCH.width / 2 + (ball.y - PITCH.width / 2) * 0.55,
    PITCH.width / 2 - 5.5, PITCH.width / 2 + 5.5);
  return { tx: x, ty: y, sprint: dist(gk.x, gk.y, x, y) > 4 };
}

function nearestOpponents(match, teamIdx, x, y, n) {
  return match.teams[1 - teamIdx].players.filter(p => p.active && p.role !== 'GK')
    .sort((a, b) => dist(a.x, a.y, x, y) - dist(b.x, b.y, x, y)).slice(0, n);
}

// Off-ball intent for one AI player.
export function offBallIntent(match, player) {
  const team = match.teams[player.team];
  const ball = match.ball;
  const weHaveIt = ball.owner && ball.owner.team === player.team;
  const theyHaveIt = ball.owner && ball.owner.team !== player.team;
  if (player.role === 'GK') return goalkeeperIntent(match, player);

  if (!ball.owner) { // loose ball: nearest two from each side chase
    const mates = team.players.filter(p => p.active && p.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    if (mates.indexOf(player) < 2) return { tx: ball.x + ball.vx * 0.25, ty: ball.y + ball.vy * 0.25, sprint: true };
  }
  if (theyHaveIt) { // pressing trap: closest presses, next cuts the lane, rest mark
    const ment = MENTALITIES[(match.mentality || [2,2])[player.team]] || MENTALITIES[2];
    const pressers = nearestOpponents(match, ball.owner.team, ball.owner.x, ball.owner.y,
      Math.max(1, match.difficulty.press + 1 + ment.press));
    const rank = pressers.indexOf(player);
    if (rank === 0) return { tx: ball.owner.x, ty: ball.owner.y, sprint: true, tackleWhenClose: true };
    if (rank > 0) {
      const gx = team.dir > 0 ? 0 : PITCH.length;
      return { tx: (ball.owner.x + gx) / 2 + (rank - 1) * 3 * team.dir,
        ty: ball.owner.y + (rank % 2 ? 5 : -5), sprint: true };
    }
    const mark = match.teams[1 - player.team].players
      .filter(p => p.active && p !== ball.owner && p.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, player.x, player.y) - dist(b.x, b.y, player.x, player.y))[0];
    const a = anchorPoint(match, player);
    if (mark && dist(mark.x, mark.y, a.x, a.y) < 18)
      return { tx: (a.x + mark.x) / 2, ty: (a.y + mark.y) / 2, sprint: false };
    return { tx: a.x, ty: a.y, sprint: false };
  }
  if (weHaveIt) { // support: stretch wide, strikers run in behind
    const a = anchorPoint(match, player);
    const ment2 = MENTALITIES[(match.mentality || [2,2])[player.team]] || MENTALITIES[2];
    const ahead = (['ST', 'LW', 'RW', 'AM'].includes(player.role) ? 7 : 2.5) + ment2.line * 0.55;
    return { tx: clamp(a.x + team.dir * ahead, 2, PITCH.length - 2),
      ty: clamp(a.y + (a.y < PITCH.width / 2 ? -3 : 3), 2, PITCH.width - 2),
      sprint: dist(player.x, player.y, a.x, a.y) > 9 };
  }
  const a = anchorPoint(match, player);
  return { tx: a.x, ty: a.y, sprint: dist(player.x, player.y, a.x, a.y) > 10 };
}

// On-ball decision for an AI carrier. Returns an action or a dribble target.
export function carrierDecision(match, carrier, rng) {
  const team = match.teams[carrier.team];
  const goalX = team.dir > 0 ? PITCH.length : 0;
  const dGoal = dist(carrier.x, carrier.y, goalX, PITCH.width / 2);
  const pressure = nearestOpponents(match, carrier.team, carrier.x, carrier.y, 1)[0];
  const dPress = pressure ? dist(pressure.x, pressure.y, carrier.x, carrier.y) : 99;
  const ment = MENTALITIES[(match.mentality || [2,2])[carrier.team]] || MENTALITIES[2];
  const shootRange = 27 * match.difficulty.aiShoot * ment.shoot;
  const shootProb = dGoal < 15 ? 0.92 : dGoal < 21 ? 0.62 : 0.3;
  if (dGoal < shootRange && rng() < shootProb) return { action: 'shoot' };
  if (dPress < 4.5 || rng() < 0.3) {
    const mates = team.players.filter(p => p.active && p !== carrier && p.role !== 'GK')
      .map(p => ({ p, score: (p.x - carrier.x) * team.dir * 1.4
        - dist(p.x, p.y, carrier.x, carrier.y) * 0.55 + rng() * 9 }))
      .sort((a, b) => b.score - a.score);
    if (mates.length && mates[0].score > -14)
      return { action: rng() < 0.22 ? 'through' : 'pass', target: mates[0].p };
  }
  // Dribble: toward goal, veering away from the nearest presser.
  let ty = PITCH.width / 2 + (carrier.y - PITCH.width / 2) * 0.55;
  if (pressure && dPress < 7) ty += carrier.y < pressure.y ? -6 : 6;
  return { tx: carrier.x + team.dir * 14, ty: clamp(ty, 3, PITCH.width - 3), sprint: dPress > 6 };
}
