// ROOFTOP DERBY: OUTRUN THE TRAIN-WIND — shared constants.
// Pitch is modelled in metres (105 x 68, regulation proportions) and mapped
// onto a fixed 1280x720 logical canvas that always shows the whole rooftop:
// both goals, both teams, the ball, the scoreboard and the clock.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const PITCH = { length: 105, width: 68, goalWidth: 7.32, goalDepth: 2.4,
  boxDepth: 16.5, boxWidth: 40.32, sixDepth: 5.5, sixWidth: 18.32,
  penaltySpot: 11, centreCircle: 9.15, cornerArc: 1 };
export const SCREEN_PITCH = { x: 86, y: 128, w: 1108, h: 512 };
export const sx = (mx) => SCREEN_PITCH.x + (mx / PITCH.length) * SCREEN_PITCH.w;
export const sy = (my) => SCREEN_PITCH.y + (my / PITCH.width) * SCREEN_PITCH.h;
export const mx = (px) => ((px - SCREEN_PITCH.x) / SCREEN_PITCH.w) * PITCH.length;
export const my = (py) => ((py - SCREEN_PITCH.y) / SCREEN_PITCH.h) * PITCH.width;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
export const angleTo = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);

// Deterministic RNG (mulberry32) so ?seed= replays and screenshots match.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Four sky weathers; each really changes ball friction, footing and sight.
export const WEATHERS = [
  { id: 'clear', name: 'CLEAR NEON', icon: '✦', friction: 0.62, grip: 1.0, sight: 1.0,
    note: 'True bounce, full floodlights' },
  { id: 'rain', name: 'ROOF RAIN', icon: '☂', friction: 0.34, grip: 0.82, sight: 0.92,
    note: 'Slick surface: ball skids, tackles slide' },
  { id: 'wind', name: 'SKY WIND', icon: '≋', friction: 0.58, grip: 0.96, sight: 1.0,
    note: 'Constant crosswind bends long balls' },
  { id: 'fog', name: 'LOW CLOUD', icon: '☁', friction: 0.66, grip: 0.94, sight: 0.72,
    note: 'Fog: keepers and markers react late' },
];

export const DIFFICULTIES = [
  { id: 'rookie', name: 'ROOKIE', aiSpeed: 0.86, aiThink: 0.55, aiShoot: 0.7, press: 1 },
  { id: 'pro', name: 'PRO', aiSpeed: 0.97, aiThink: 0.34, aiShoot: 0.9, press: 2 },
  { id: 'legend', name: 'LEGEND', aiSpeed: 1.06, aiThink: 0.2, aiShoot: 1.08, press: 3 },
];
export const MATCH_LENGTHS = [
  { id: '2', name: '2 MIN', seconds: 120 }, { id: '4', name: '4 MIN', seconds: 240 },
  { id: '6', name: '6 MIN', seconds: 360 },
];

// Six formations. Anchors are [x,y] in 0..1 of the half-pitch frame for a team
// attacking left-to-right; the away side is mirrored. Roles label the shape.
export const FORMATIONS = [
  { id: '442', name: '4-4-2 FLAT', roles: ['GK','LB','CB','CB','RB','LM','CM','CM','RM','ST','ST'],
    anchors: [[.03,.5],[.18,.14],[.14,.38],[.14,.62],[.18,.86],[.42,.12],[.38,.38],[.38,.62],[.42,.88],[.62,.38],[.62,.62]] },
  { id: '433', name: '4-3-3 PRESS', roles: ['GK','LB','CB','CB','RB','DM','CM','CM','LW','ST','RW'],
    anchors: [[.03,.5],[.18,.14],[.14,.38],[.14,.62],[.18,.86],[.34,.5],[.44,.3],[.44,.7],[.62,.14],[.66,.5],[.62,.86]] },
  { id: '352', name: '3-5-2 WINGS', roles: ['GK','CB','CB','CB','LWB','DM','CM','CM','RWB','ST','ST'],
    anchors: [[.03,.5],[.15,.26],[.12,.5],[.15,.74],[.4,.08],[.32,.5],[.44,.32],[.44,.68],[.4,.92],[.62,.4],[.62,.6]] },
  { id: '4231', name: '4-2-3-1 PIVOT', roles: ['GK','LB','CB','CB','RB','DM','DM','LM','AM','RM','ST'],
    anchors: [[.03,.5],[.18,.14],[.14,.38],[.14,.62],[.18,.86],[.32,.36],[.32,.64],[.52,.16],[.54,.5],[.52,.84],[.68,.5]] },
  { id: '532', name: '5-3-2 BUS', roles: ['GK','LWB','CB','CB','CB','RWB','CM','DM','CM','ST','ST'],
    anchors: [[.03,.5],[.22,.08],[.14,.28],[.12,.5],[.14,.72],[.22,.92],[.4,.3],[.34,.5],[.4,.7],[.6,.4],[.6,.6]] },
  { id: '343', name: '3-4-3 STORM', roles: ['GK','CB','CB','CB','LM','CM','CM','RM','LW','ST','RW'],
    anchors: [[.03,.5],[.15,.26],[.12,.5],[.15,.74],[.42,.1],[.4,.38],[.4,.62],[.42,.9],[.64,.14],[.68,.5],[.64,.86]] },
];

// Five team mentalities (T cycles yours; the AI chases/protects by score+clock).
// line = metres the whole block shifts up the pitch; press = extra pressers.
export const MENTALITIES = [
  { id:'bus', name:'PARK THE BUS', line:-9, press:-1, width:0.82, shoot:0.8 },
  { id:'cautious', name:'CAUTIOUS', line:-4.5, press:0, width:0.92, shoot:0.92 },
  { id:'balanced', name:'BALANCED', line:0, press:0, width:1, shoot:1 },
  { id:'attacking', name:'ATTACKING', line:5, press:1, width:1.08, shoot:1.12 },
  { id:'allout', name:'ALL-OUT ATTACK', line:10, press:2, width:1.16, shoot:1.28 },
];
// Four skill moves (R): picked by the nearest defender's distance/angle.
export const SKILL_MOVES = ['STEPOVER BURST','ROULETTE TURN','NUTMEG','RAINBOW FLICK'];
export const CONTROLS = [
  ['WASD / ARROWS', 'Move'], ['SHIFT', 'Sprint (stamina)'],
  ['J / Z / CLICK', 'Pass to aim'], ['K / X', 'Through ball'],
  ['SPACE / L hold', 'Charged shot'], ['F', 'Tackle / press'],
  ['E / Q', 'Switch player'], ['MOUSE', 'Aim reticle'],
  ['R', 'Skill move'], ['T', 'Mentality (5)'],
  ['B', 'Substitution'], ['P / ESC', 'Pause'], ['M', 'Mute'],
];
