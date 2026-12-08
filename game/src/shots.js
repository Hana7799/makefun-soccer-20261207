// Deterministic screenshot staging (?shot=cover|buildup|setpiece|fulltime).
// Each scene is a real match state rendered by the game's own code, dressed
// with in-game annotation callouts: the action moment fills the frame, the
// score maths and the train-wind rule are legible in one glance.
import { PITCH, sx, sy } from './config.js';
import { say } from './world.js';

function spreadToAnchors(match, shiftX = 0) {
  for (const team of match.teams) for (const p of team.players) {
    const [ax, ay] = team.formation.anchors[p.slot];
    p.x = (team.dir > 0 ? ax : 1 - ax) * PITCH.length + shiftX * team.dir;
    p.y = ay * PITCH.width; p.vx = p.vy = 0;
    p.face = team.dir > 0 ? 0 : Math.PI;
    p.stamina = 0.55 + ((p.slot * 37) % 40) / 100;
  }
}
function setClock(match, half, minute) {
  match.half = half;
  match.clock = ((minute - (half - 1) * 45) / 45) * (match.matchSeconds / 2);
}
function confettiBurst(match, x, y, n, colors) {
  for (let i = 0; i < n; i++) match.confetti.push({
    x: x + (match.rng() - 0.5) * 22, y: y + (match.rng() - 0.5) * 26,
    vx: 0, vy: 0, z: 1 + match.rng() * 6, vz: 0, rot: match.rng() * 6,
    color: colors[(match.rng() * colors.length) | 0], life: 99 });
}
function fillStats(match, home, away) {
  Object.assign(match.teams[0].stats, home);
  Object.assign(match.teams[1].stats, away);
}

export function stageShot(match, name) {
  match.shotLabels = true;
  match.annotations = [];
  match.arrows = [];
  match.roleLabels = false;
  match.crowdLevel = 0.92;
  const home = match.teams[0], away = match.teams[1];
  if (name === 'cover') {
    // 78': the marquee striker bends one inside the far post as a train gust
    // shoves the ball — keeper full stretch, confetti, both goals in frame.
    spreadToAnchors(match, 9);
    home.score = 2; away.score = 1; setClock(match, 2, 78);
    match.roundLabel = 'LEAGUE · SKYLINE DERBY';
    match.momentum = 0.62;
    const scorer = home.players[9];
    scorer.x = 95.5; scorer.y = 43.5; scorer.face = 0.5; scorer.goals = 2;
    const winger = home.players[8]; winger.x = 88; winger.y = 55; winger.face = 0.2;
    const am = home.players[7]; am.x = 82; am.y = 30;
    const gk = away.players[0]; gk.x = 102.8; gk.y = 33.8; gk.dive = 0.6; gk.diveDir = -1;
    away.players[3].x = 99; away.players[3].y = 27; away.players[3].face = 2.6;
    away.players[2].x = 94; away.players[2].y = 44;
    match.ball.x = 102.7; match.ball.y = 30.7; match.ball.z = 1.3;
    match.ball.owner = null; match.ball.shotBy = scorer; match.ball.lastTouch = scorer;
    match.ball.trail = Array.from({ length: 14 }, (_, i) => ({
      x: 96.2 + i * 0.48, y: 42.8 - i * 0.92 + Math.sin(i * 0.5) * 0.5, z: 0.25 + i * 0.08 }));
    match.controlled = scorer;
    match.train = { timer: 18, state: 'gust', dir: 1, speed: 6.2, x: 180, warnT: 0, gustT: 2.4 };
    match.banner = 'GOAL! VOLT 2–1 METRO'; match.bannerT = 2.6;
    match.lastScorer = { player: scorer, team: 0, minute: 78, xg: 0.41 };
    match.phase = 'goal'; match.phaseTimer = 99;
    confettiBurst(match, 96, 34, 170, [home.club.primary, '#ffffff', '#00e5ff', '#ffd60a']);
    fillStats(match,
      { shots: 13, onTarget: 6, xg: 2.14, passes: 341, passesDone: 292, tackles: 17, fouls: 8, corners: 6, possession: 118 },
      { shots: 9, onTarget: 4, xg: 1.32, passes: 298, passesDone: 244, tackles: 21, fouls: 11, corners: 3, possession: 96 });
    match.mentality = [3, 4];
    scorer.formRating = 9.1; scorer.assists = 1;
    home.players[8].formRating = 8.3; away.players[0].formRating = 7.9;
    match.varCheck = { t: 99, text: 'VAR CHECK: GOAL STANDS — ONSIDE BY 0.4m', lineX: 95.9 };
    say(match, '⚽ VOLTA bends it inside the post — the train-wind helped it home!');
    match.annotations.push({ x: 24, y: 166, w: 402, accent: '#ffd60a',
      anchor: { x: sx(102.7), y: sy(30.7) },
      title: "78' — K. VOLTA BURIES IT (xG 0.41) ⭐9.1",
      lines: ['Train-wind gust → 6.2 m/s bent it inside the post',
        'VAR: onside by 0.4m · VOLT 2–1 · top of the League',
        '8 clubs · 144 players · 7-day League · 4 derbies'] });
  } else if (name === 'buildup') {
    // 56': midfield triangles, three pass lanes priced, roles labelled.
    spreadToAnchors(match, 4);
    home.score = 1; away.score = 1; setClock(match, 2, 56);
    match.roundLabel = 'ROOF CUP · QUARTER-FINAL';
    match.momentum = 0.34; match.roleLabels = true; match.shotLabels = false;
    const carrier = home.players[7];
    carrier.x = 49; carrier.y = 31; carrier.face = 0.15;
    home.players[8].x = 63; home.players[8].y = 13;
    home.players[9].x = 66; home.players[9].y = 36;
    home.players[10].x = 62; home.players[10].y = 56;
    home.players[5].x = 38; home.players[5].y = 40;
    away.players[6].x = 55; away.players[6].y = 27; away.players[6].face = 3.0;
    away.players[7].x = 57; away.players[7].y = 40;
    match.ball.x = 49.8; match.ball.y = 31.1; match.ball.owner = carrier;
    match.ball.lastTouch = carrier; match.controlled = carrier;
    match.train = { timer: 9, state: 'idle', dir: 1, speed: 5, x: -300, warnT: 0, gustT: 0 };
    match.phase = 'play';
    fillStats(match,
      { shots: 8, onTarget: 3, xg: 1.08, passes: 264, passesDone: 231, tackles: 12, fouls: 6, corners: 4, possession: 84 },
      { shots: 6, onTarget: 2, xg: 0.74, passes: 219, passesDone: 176, tackles: 15, fouls: 9, corners: 2, possession: 66 });
    match.mentality = [4, 3];
    carrier.formRating = 8.0;
    match.skillFlash = { player: carrier, move: 'ROULETTE TURN', t: 99 };
    say(match, 'VOLT triangles through the press — three lanes open.');
    match.arrows = [
      { from: carrier, to: home.players[8], label: 'LW 87%', color: '#06d6a0', labelDy: -34 },
      { from: carrier, to: home.players[9], label: 'ST THROUGH 64%', color: '#ffd60a', labelDy: 30 },
      { from: carrier, to: home.players[10], label: 'RW 81%', color: '#00e5ff', labelDy: 30 },
    ];
    match.annotations.push({ x: 24, y: 166, w: 402, accent: '#00e5ff',
      anchor: { x: sx(49), y: sy(31) },
      title: 'ROULETTE TURN — ALL-OUT vs ATTACKING',
      lines: ['✨ R = 4 skill moves · T = 5 mentalities (line+press)',
        'J pass · K through · priced lanes · ⭐ live ratings',
        '6 set pieces · 4 weathers · VAR on every through ball'] });
    match.statsStrip = true;
  } else if (name === 'setpiece') {
    // 67': rain-slick free kick, four-man wall, aim arc, gust warning live.
    match.weather = { id: 'rain', name: 'ROOF RAIN', icon: '☂', friction: 0.34, grip: 0.82,
      sight: 0.92, note: 'Slick surface: ball skids, tackles slide' };
    spreadToAnchors(match, 7);
    home.score = 1; away.score = 1; setClock(match, 2, 67);
    match.roundLabel = 'ROOF CUP · SEMI-FINAL';
    match.momentum = -0.12;
    const taker = home.players[7];
    taker.x = 82.6; taker.y = 39.5; taker.face = -0.12;
    match.ball.x = 83.8; match.ball.y = 39.2; match.ball.owner = taker;
    match.ball.lastTouch = taker; match.controlled = taker;
    [30.5, 32.6, 34.7, 36.8].forEach((wy, i) => {
      const w = away.players[5 + i]; w.x = 92.9; w.y = wy; w.face = Math.PI; });
    const gk = away.players[0]; gk.x = 104.2; gk.y = 36.5;
    home.players[9].x = 97; home.players[9].y = 29;
    home.players[3].x = 95; home.players[3].y = 44;
    away.players[2].x = 98; away.players[2].y = 41;
    away.players[3].x = 100; away.players[3].y = 30;
    match.setPiece = { kind: 'freekick', team: 0, taker, timer: 99 };
    match.phase = 'setpiece';
    match.train = { timer: 0, state: 'warn', dir: 1, speed: 5.4, x: -300, warnT: 2, gustT: 0 };
    match.aimArc = { from: { x: 83.8, y: 39.2 }, to: { x: 105, y: 30.6 }, bend: -7 };
    fillStats(match,
      { shots: 10, onTarget: 4, xg: 1.46, passes: 302, passesDone: 255, tackles: 14, fouls: 7, corners: 5, possession: 102 },
      { shots: 11, onTarget: 5, xg: 1.58, passes: 281, passesDone: 233, tackles: 18, fouls: 13, corners: 6, possession: 94 });
    say(match, 'Free kick, 21 metres. Rain on the roof, train coming…');
    match.mentality = [3, 1];
    taker.formRating = 7.8;
    match.annotations.push({ x: 24, y: 166, w: 402, accent: '#9be7ff',
      anchor: { x: sx(83.8), y: sy(39.2) },
      title: 'FREE KICK 21m · xG 0.18 · 4-MAN WALL',
      lines: ['☂ Rain-slick + sky shifts mid-match · fouls up',
        '» Gust → 5.4 m/s in 2s — bend it far post, or wait?',
        '1 of 6 set pieces · offside + VAR · ⭐7.8 taker'] });
  } else if (name === 'fulltime') {
    spreadToAnchors(match, 2);
    home.score = 3; away.score = 2; setClock(match, 2, 90);
    match.roundLabel = 'LEAGUE · DAY 7/7 · DERBY';
    match.momentum = 0.8;
    match.phase = 'fulltime';
    match.result = { home: 3, away: 2, winner: 0, shootout: null };
    const scorer = home.players[9]; scorer.goals = 2;
    match.lastScorer = { player: scorer, team: 0, minute: 89, xg: 0.52 };
    match.ball.x = 52.5; match.ball.y = 34; match.ball.owner = null;
    match.train = { timer: 12, state: 'idle', dir: -1, speed: 5, x: -300, warnT: 0, gustT: 0 };
    confettiBurst(match, 52, 34, 340, ['#ffd60a', '#ff7b00', '#00b4d8', '#9d4edd', '#ffffff']);
    fillStats(match,
      { shots: 16, onTarget: 8, xg: 2.71, passes: 402, passesDone: 348, tackles: 19, fouls: 9, corners: 7, possession: 132, subsUsed: 4, skills: 9, offsides: 2 },
      { shots: 12, onTarget: 5, xg: 1.94, passes: 356, passesDone: 294, tackles: 23, fouls: 14, corners: 4, possession: 108, subsUsed: 3, skills: 7, offsides: 3 });
    match.mentality = [3, 4];
    scorer.formRating = 9.4; scorer.assists = 1;
    home.players[8].formRating = 8.6; home.players[7].formRating = 8.1;
    away.players[9].formRating = 8.4; away.players[0].formRating = 7.7;
    home.players[8].assists = 2;
    match.motm = scorer; match.showAnalysis = true; home.subsUsed = 4; away.subsUsed = 3;
    match.shotMap = [
      {x:96,y:43,team:0,xg:.41,goal:true},{x:88,y:30,team:0,xg:.18,goal:false},
      {x:99,y:36,team:0,xg:.52,goal:true},{x:80,y:50,team:0,xg:.09,goal:false},
      {x:92,y:24,team:0,xg:.27,goal:true},{x:74,y:34,team:0,xg:.06,goal:false},
      {x:12,y:30,team:1,xg:.38,goal:true},{x:20,y:44,team:1,xg:.15,goal:false},
      {x:8,y:38,team:1,xg:.61,goal:true},{x:26,y:28,team:1,xg:.08,goal:false},
      {x:16,y:52,team:1,xg:.21,goal:false},{x:84,y:40,team:0,xg:.14,goal:false}];
    match.touchHeat = Array.from({length:126},(_,i)=>{
      const gx=i%14, gy=(i/14)|0;
      return Math.max(0, 9-Math.abs(gx-8)*1.3-Math.abs(gy-4)*1.7) + ((i*37)%5)*0.35; });
    say(match, "🏆 VOLTA's 89' winner settles the League — VOLT champions!");
    match.showLeague = true;
    match.statsPanelAt = { x: 24, y: 262, w: 330 };
  }
  return match;
}

export function demoCup() {
  return { playerClub: 'volt', alive: true, roundLabel: 'FINAL',
    qf: [
      { home: 'volt', away: 'jade', homeScore: 2, awayScore: 0, winner: 'volt' },
      { home: 'metro', away: 'ember', homeScore: 3, awayScore: 1, winner: 'metro' },
      { home: 'neon', away: 'tide', homeScore: 1, awayScore: 2, winner: 'tide' },
      { home: 'violet', away: 'mono', homeScore: 0, awayScore: 1, winner: 'mono' },
    ],
    sf: [
      { home: 'volt', away: 'tide', homeScore: 2, awayScore: 1, winner: 'volt' },
      { home: 'metro', away: 'mono', homeScore: 1, awayScore: 0, winner: 'metro' },
    ],
    f: [{ home: 'volt', away: 'metro', homeScore: 3, awayScore: 2, winner: 'volt' }],
  };
}
