// Eight fictional neon clubs of the Rooftop League. Every club ships a full
// 18-man squad (11 starters + 7 bench) with names, shirt numbers, ratings,
// pace, stamina and a kit drawn from its two colours.
export const CLUBS = [
  { id: 'volt', name: 'VOLT HARBOR', short: 'VOLT', city: 'Harbor Roof', primary: '#ffd60a',
    secondary: '#14213d', trim: '#ffffff', pattern: 'sash', att: 86, mid: 82, def: 80,
    motto: 'CHARGE THE SKYLINE', star: 'K. VOLTA' },
  { id: 'metro', name: 'METRO KINGS', short: 'METRO', city: 'Central Spire', primary: '#e63946',
    secondary: '#ffffff', trim: '#1d3557', pattern: 'stripes', att: 88, mid: 85, def: 83,
    motto: 'THE TRAIN WAITS FOR NO ONE', star: 'R. REGIO' },
  { id: 'neon', name: 'NEON FOXES', short: 'FOXES', city: 'Sign District', primary: '#ff7b00',
    secondary: '#2b2d42', trim: '#ffd60a', pattern: 'halves', att: 84, mid: 88, def: 78,
    motto: 'GLOW, THEN GO', star: 'S. LUMEN' },
  { id: 'tide', name: 'TIDEWALL UTD', short: 'TIDE', city: 'Breakwater Roof', primary: '#00b4d8',
    secondary: '#03045e', trim: '#caf0f8', pattern: 'hoops', att: 79, mid: 83, def: 89,
    motto: 'NO WAVE GETS THROUGH', star: 'M. BREAKWATER' },
  { id: 'violet', name: 'VIOLET STATIC', short: 'STATIC', city: 'Antenna Fields', primary: '#9d4edd',
    secondary: '#10002b', trim: '#e0aaff', pattern: 'sash', att: 87, mid: 84, def: 79,
    motto: 'TUNE IN. STRIKE.', star: 'A. FREQUENCY' },
  { id: 'ember', name: 'EMBER ATHLETIC', short: 'EMBER', city: 'Furnace Quarter', primary: '#ef476f',
    secondary: '#370617', trim: '#ffd166', pattern: 'stripes', att: 85, mid: 80, def: 82,
    motto: 'BURN BRIGHT, RUN HOT', star: 'D. CINDER' },
  { id: 'jade', name: 'JADE GARDENS', short: 'JADE', city: 'Sky Gardens', primary: '#06d6a0',
    secondary: '#073b2d', trim: '#ffffff', pattern: 'halves', att: 82, mid: 87, def: 84,
    motto: 'GROW THROUGH THE PRESS', star: 'L. CANOPY' },
  { id: 'mono', name: 'MONOCHROME', short: 'MONO', city: 'Archive Tower', primary: '#f1faee',
    secondary: '#111111', trim: '#e63946', pattern: 'hoops', att: 83, mid: 81, def: 88,
    motto: 'BLACK. WHITE. WON.', star: 'N. ARCHIVE' },
];

const FIRST = ['KAI','REN','SOL','MILO','IVAN','THEO','JUNO','OMAR','FELIX','HUGO','LEON','MARCO',
  'NICO','PABLO','RAFA','SANTI','TOMAS','URI','VICTOR','WES','YURI','ZANE','AMOS','BORIS','CIRO',
  'DANTE','ELIAS','FARO','GIDEON','HARU','IGNACIO','JASPER','KOFI','LUCA','MATEO','NILS','OSKAR'];
const LAST = ['VOLTA','REGIO','LUMEN','MARIS','STATIC','CINDER','CANOPY','ARCHIVE','PIER','SIGNAL',
  'ROOF','GUST','SPARK','TUNNEL','BEACON','CABLE','DRIFT','EMBER','FLOOD','GIRDER','HARBOR','ION',
  'JETTY','KESTREL','LANTERN','METRO','NIMBUS','ORBIT','PILLAR','QUAY','RIDGE','SIREN','TRESTLE',
  'UPDRAFT','VAPOR','WIRE','YARD','ZENITH','ANCHOR','BALLAST'];
const SKIN = ['#f2c79b', '#d99e6a', '#a96b3f', '#7c4a2d', '#5b3620', '#e8b088'];
const HAIR = ['#191410', '#3a2415', '#6b4423', '#b0894f', '#d9d9d9', '#274156', '#7a1f2b'];

// Build one squad: ratings bend around the club's att/mid/def lines.
export function buildSquad(club, formation, rng) {
  const used = new Set();
  const pickName = () => {
    let n; do { n = FIRST[(rng() * FIRST.length) | 0] + ' ' + LAST[(rng() * LAST.length) | 0]; }
    while (used.has(n)); used.add(n); return n;
  };
  const lineRating = (role) => role === 'GK' ? club.def + 2
    : ['LB','CB','RB','LWB','RWB'].includes(role) ? club.def
    : ['ST','LW','RW'].includes(role) ? club.att : club.mid;
  const make = (role, number, starter) => {
    const base = lineRating(role) + (starter ? 0 : -4);
    return { name: pickName(), short: '', role, number, starter,
      rating: Math.round(base + rng() * 6 - 3),
      pace: 0.86 + rng() * 0.3, staminaMax: 0.8 + rng() * 0.35,
      skin: SKIN[(rng() * SKIN.length) | 0], hair: HAIR[(rng() * HAIR.length) | 0] };
  };
  const starters = formation.roles.map((role, i) =>
    make(role, [1,2,4,5,3,6,8,10,7,9,11][i], true));
  starters[9].name = club.star; // the marquee striker wears the 9
  const benchRoles = ['GK','CB','LB','CM','AM','LW','ST'];
  const bench = benchRoles.map((role, i) => make(role, 12 + i, false));
  for (const p of [...starters, ...bench]) p.short = p.name.split(' ').map(w => w[0]).join('.') + ' ' + p.name.split(' ')[1];
  return { starters, bench };
}
