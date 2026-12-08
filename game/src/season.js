// Rooftop League season: 8 clubs, a 7-matchday single round-robin (28
// fixtures), a live table with form, a golden-boot race fed by every goal,
// 4 named derbies, and a persistent trophy cabinet. You play your club's
// fixture each matchday; the other three ties are simulated from club
// strength the moment your match settles, so the table moves as one.
import { CLUBS } from './teams.js';
import { clamp } from './config.js';

// The four derbies: fixed rival pairs, each with its own name and stake.
export const DERBIES = [
  { a: 'volt', b: 'metro', name: 'SKYLINE DERBY', stake: 'Harbor Roof vs Central Spire' },
  { a: 'neon', b: 'violet', name: 'NEON DERBY', stake: 'Sign District vs Antenna Fields' },
  { a: 'tide', b: 'jade', name: 'GREENWATER DERBY', stake: 'Breakwater Roof vs Sky Gardens' },
  { a: 'ember', b: 'mono', name: 'FURNACE DERBY', stake: 'Furnace Quarter vs Archive Tower' },
];
export function derbyFor(homeId, awayId) {
  return DERBIES.find(d =>
    (d.a === homeId && d.b === awayId) || (d.a === awayId && d.b === homeId)) || null;
}
export const clubById = (id) => CLUBS.find(c => c.id === id);
const strength = (c) => c.att + c.mid + c.def;

// Circle-method round-robin: 7 matchdays, every club meets every other
// exactly once, home/away flipped on alternate rounds for balance.
export function createLeague(playerClubId) {
  const ids = CLUBS.map(c => c.id);
  const ring = ids.slice(1);
  const days = [];
  for (let day = 0; day < 7; day++) {
    const order = [ids[0], ...ring];
    const fixtures = [];
    for (let i = 0; i < 4; i++) {
      let home = order[i], away = order[7 - i];
      if ((day + i) % 2 === 1) [home, away] = [away, home];
      fixtures.push({ home, away, homeScore: null, awayScore: null, scorers: [] });
    }
    days.push(fixtures);
    ring.push(ring.shift());
  }
  return { playerClub: playerClubId, day: 0, days, champion: null,
    scorers: {}, derbyWins: 0 };
}

// One simulated tie: goals bend with the strength gap and home edge, and
// every goal is credited — mostly to the marquee star, else a squad name
// drawn from the club's own star line so the boot race stays readable.
function simFixture(fx, rng, league) {
  const home = clubById(fx.home), away = clubById(fx.away);
  const derby = derbyFor(fx.home, fx.away);
  const goals = (c, o, edge) => clamp(Math.round(
    rng() * 2.7 + (strength(c) - strength(o)) / 20 + edge +
    (derby ? 0.25 : 0) + (rng() < 0.16 ? 1 : 0) - 0.4), 0, 6);
  fx.homeScore = goals(home, away, 0.22);
  fx.awayScore = goals(away, home, 0);
  fx.scorers = [];
  const credit = (club, n) => {
    for (let i = 0; i < n; i++) {
      const name = rng() < 0.62 ? club.star
        : club.short + ' ' + ['LW','AM','RW','CM'][(rng() * 4) | 0];
      fx.scorers.push({ club: club.id, name });
      const key = club.id + '|' + name;
      league.scorers[key] = (league.scorers[key] || 0) + 1;
    }
  };
  credit(home, fx.homeScore); credit(away, fx.awayScore);
  return fx;
}

// The player's next unplayed fixture, or null when the season is done.
export function nextLeagueFixture(league) {
  if (!league || league.day >= 7) return null;
  const fx = league.days[league.day].find(f =>
    f.homeScore === null && (f.home === league.playerClub || f.away === league.playerClub));
  return fx ? { day: league.day, fixture: fx } : null;
}

// Settle the player's match (scores already oriented home/away), credit
// the player's own scorers, simulate the rest of the matchday, advance.
// Returns { derby, champion } so the caller can celebrate either.
export function settleLeagueDay(league, homeScore, awayScore, playerScorers, rng) {
  const cur = nextLeagueFixture(league);
  if (!cur) return { derby: null, champion: league.champion };
  const fx = cur.fixture;
  fx.homeScore = homeScore; fx.awayScore = awayScore;
  fx.scorers = (playerScorers || []).map(s => ({ club: s.club, name: s.name }));
  for (const s of fx.scorers) {
    const key = s.club + '|' + s.name;
    league.scorers[key] = (league.scorers[key] || 0) + 1;
  }
  const derby = derbyFor(fx.home, fx.away);
  const playerWon = (fx.home === league.playerClub && homeScore > awayScore) ||
    (fx.away === league.playerClub && awayScore > homeScore);
  if (derby && playerWon) league.derbyWins++;
  for (const other of league.days[league.day])
    if (other !== fx && other.homeScore === null) simFixture(other, rng, league);
  league.day++;
  if (league.day >= 7) league.champion = leagueTable(league)[0].club.id;
  return { derby: derby && playerWon ? derby : null, champion: league.champion };
}

// Live table: P W D L GF GA GD Pts plus last-five form, sorted the proper
// way — points, goal difference, goals for, then club name.
export function leagueTable(league) {
  const rows = new Map(CLUBS.map(c => [c.id,
    { club: c, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] }]));
  for (const day of league.days) for (const fx of day) {
    if (fx.homeScore === null) continue;
    const h = rows.get(fx.home), a = rows.get(fx.away);
    h.p++; a.p++; h.gf += fx.homeScore; h.ga += fx.awayScore;
    a.gf += fx.awayScore; a.ga += fx.homeScore;
    if (fx.homeScore > fx.awayScore) { h.w++; a.l++; h.pts += 3; h.form.push('W'); a.form.push('L'); }
    else if (fx.homeScore < fx.awayScore) { a.w++; h.l++; a.pts += 3; a.form.push('W'); h.form.push('L'); }
    else { h.d++; a.d++; h.pts++; a.pts++; h.form.push('D'); a.form.push('D'); }
  }
  return [...rows.values()]
    .map(r => ({ ...r, gd: r.gf - r.ga, form: r.form.slice(-5) }))
    .sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf ||
      x.club.name.localeCompare(y.club.name));
}

// Golden-boot race: top scorers across the whole season so far.
export function goldenBoot(league, n = 4) {
  return Object.entries(league.scorers || {})
    .map(([key, goals]) => {
      const [clubId, name] = key.split('|');
      return { club: clubById(clubId), name, goals };
    })
    .sort((x, y) => y.goals - x.goals || x.name.localeCompare(y.name))
    .slice(0, n);
}

// Deterministic staged season for the full-time screenshot: six matchdays
// played, VOLT top by two points going into a final-day Skyline Derby,
// boot race tight — the table tells the story before a ball is kicked.
export function demoLeague() {
  const league = createLeague('volt');
  const script = [
    // [home, away, hs, as] per matchday, hand-set so the table is legible.
    [['volt','neon',3,1],['metro','ember',2,0],['tide','violet',1,1],['jade','mono',2,2]],
    [['jade','volt',1,2],['violet','metro',2,2],['ember','tide',0,1],['mono','neon',1,0]],
    [['volt','tide',2,0],['metro','jade',3,1],['neon','ember',2,1],['violet','mono',1,1]],
    [['mono','volt',1,1],['ember','violet',2,3],['tide','metro',0,0],['jade','neon',2,1]],
    [['volt','ember',4,1],['metro','neon',2,1],['violet','jade',1,2],['tide','mono',1,0]],
    [['violet','volt',2,2],['mono','metro',0,2],['neon','tide',1,1],['ember','jade',1,1]],
    [['volt','metro',3,2],['neon','violet',2,2],['tide','jade',1,1],['ember','mono',1,2]],
  ];
  const starGoals = { volt: [2,1,1,0,2,1,2], metro: [1,1,2,0,1,1,1],
    neon: [0,0,1,1,0,1,0], tide: [0,1,0,0,1,0,0], violet: [1,1,0,2,0,1,0],
    ember: [0,0,0,1,0,0,0], jade: [1,0,0,1,1,0,0], mono: [1,1,0,0,0,0,0] };
  script.forEach((day, d) => {
    league.days[d] = day.map(([home, away, hs, as]) => {
      const fx = { home, away, homeScore: hs, awayScore: as, scorers: [] };
      if (hs !== null) {
        const credit = (clubId, total, starN) => {
          const club = clubById(clubId);
          for (let i = 0; i < total; i++) {
            const name = i < starN ? club.star
              : club.short + ' ' + ['LW','AM','RW','CM'][(i + d) % 4];
            fx.scorers.push({ club: clubId, name });
            const key = clubId + '|' + name;
            league.scorers[key] = (league.scorers[key] || 0) + 1;
          }
        };
        credit(home, hs, Math.min(hs, starGoals[home][d]));
        credit(away, as, Math.min(as, starGoals[away][d]));
      }
      return fx;
    });
  });
  league.day = 7;
  league.derbyWins = 1;
  league.champion = leagueTable(league)[0].club.id;
  return league;
}
