// Moves with their own conditional mechanics (terrain / weather / stages / screens /
// speed / fixed damage / manual conditions). Mechanics from Showdown's data/moves.ts
// plus the champions mod.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calcDmg, calcSummary, setState, statsOf, DEX } from './harness.js';
import { mkMon, mkSide, mkField, assertRatio } from './fixtures.js';

function run(move, { a = {}, d = {}, sA = {}, sB = {}, w = 'none', f = {} } = {}) {
  const atk = { ...mkMon({ forme: 'Garchomp', ...a }), ...(a.x || {}) };
  const def = { ...mkMon({ forme: 'Kingambit', ...d }), ...(d.x || {}) };
  const SA = mkSide(sA), SB = mkSide(sB);
  setState({ atk, def, sA: SA, sB: SB, w, f: mkField(f) });
  return calcDmg(atk, move, def, SA, SB);
}
const cond = (move) => ({ x: { moveCond: { [move]: true } } });
const same = (r, s, msg) => assert.deepEqual([r.lo, r.hi], [s.lo, s.hi], msg);

test('Rising Voltage: 140 BP only when the TARGET is grounded in Electric Terrain', () => {
  const f = { terrain: 'electric' };
  assert.equal(run('Rising Voltage').bp, 70);
  assert.equal(run('Rising Voltage', { f }).bp, 140);
  assert.equal(run('Rising Voltage', { f, d: { forme: 'Charizard' } }).bp, 70);
  assert.equal(run('Rising Voltage', { f, a: { forme: 'Charizard' } }).bp, 140, 'user need not be grounded');
});

test('Expanding Force: ×1.5 and spread in Psychic Terrain for a grounded user', () => {
  const f = { terrain: 'psychic' }, d = { forme: 'Garchomp' };
  assert.equal(run('Expanding Force', { d }).isSpread, false);
  const r = run('Expanding Force', { d, f });
  assert.equal(r.bp, 120); assert.equal(r.isSpread, true);
  assert.ok(r.hi < r.single.hi);
  const fly = run('Expanding Force', { d, f, a: { forme: 'Charizard' } });
  assert.equal(fly.bp, 80); assert.equal(fly.isSpread, false);
});

test('Misty Explosion / Grav Apple ×1.5 under their field', () => {
  assert.equal(run('Misty Explosion', { f: { terrain: 'misty' } }).bp, 150);
  assert.equal(run('Misty Explosion', { f: { terrain: 'misty' }, a: { forme: 'Charizard' } }).bp, 100);
  assert.equal(run('Grav Apple', { f: { gravity: 1 } }).bp, 135);
});

test('Solar Beam / Blade halve in rain, sand, snow — not in sun or for Mega Sol', () => {
  for (const w of ['rain', 'heavyrain', 'sand', 'snow']) assert.equal(run('Solar Beam', { w }).bp, 60, w);
  assert.equal(run('Solar Blade', { w: 'rain' }).bp, 62);
  for (const w of ['none', 'sun', 'harshsun']) assert.equal(run('Solar Beam', { w }).bp, 120, w);
  assert.equal(run('Solar Beam', { w: 'rain', a: { ability: 'Mega Sol' } }).bp, 120);
});

test('Matcha Gotcha is a spread move; Snap Trap is Steel (dex data)', () => {
  assert.equal(run('Matcha Gotcha', { d: { forme: 'Garchomp' } }).isSpread, true);
  assert.equal(DEX.moves['Snap Trap'].type, 'steel');
});

test('Knock Off: no boost against a Mega holding its own stone', () => {
  assert.equal(run('Knock Off', { d: { forme: 'Charizard-Mega-Y', item: 'Charizardite Y' } }).bp, 65);
  assert.equal(run('Knock Off', { d: { item: 'Leftovers' } }).bp, 97);
});

test('Darkest Lariat / Sacred Sword ignore Def stages both ways', () => {
  for (const m of ['Darkest Lariat', 'Sacred Sword'])
    for (const s of [2, -2]) same(run(m, { d: { boost: { def: s } } }), run(m), `${m} ${s}`);
});

test('screen breakers ignore Reflect and Aurora Veil', () => {
  for (const m of ['Psychic Fangs', 'Brick Break', 'Raging Bull']) {
    const d = { forme: 'Garchomp' };
    same(run(m, { d, sB: { reflect: 1 } }), run(m, { d }), m);
    same(run(m, { d, sB: { auroraVeil: 1 }, w: 'snow' }), run(m, { d, w: 'snow' }), m);
  }
});

test('Freeze-Dry is super effective on Water; Flying Press adds Flying', () => {
  assert.equal(run('Freeze-Dry', { d: { forme: 'Milotic' } }).eff, 2);
  assert.equal(run('Flying Press', { d: { forme: 'Venusaur' } }).eff, 1);   // ½ Fighting(poison) × 2 Flying(grass)
  assert.equal(run('Flying Press', { d: { forme: 'Sinistcha' } }).eff, 0);
});

test('Flower Trick / Storm Throw / Frost Breath always crit, except into Shell Armor', () => {
  for (const m of ['Flower Trick', 'Storm Throw', 'Frost Breath']) {
    assert.equal(run(m).isCrit, true, m);
    same(run(m), run(m, { sA: { crit: 1 } }), m);
    assert.equal(run(m, { d: { ability: 'Shell Armor' } }).isCrit, false, m);
  }
});

test('Stored Power / Power Trip: +20 BP per positive stage, drops ignored', () => {
  const a = { boost: { spa: 2, spe: 1, def: -2 } };
  for (const m of ['Stored Power', 'Power Trip']) {
    assert.equal(run(m).bp, 20); assert.equal(run(m, { a }).bp, 80);
  }
  assert.equal(run('Stored Power', { a: { forme: 'Dondozo', x: { commander: true } } }).bp, 220);
});

test('Barb Barrage / Infernal Parade double on status', () => {
  assert.equal(run('Barb Barrage', { d: { status: 'tox' } }).bp, 120);
  assert.equal(run('Barb Barrage', { d: { status: 'brn' } }).bp, 60);
  assert.equal(run('Infernal Parade', { d: { status: 'brn' } }).bp, 130);
});

test('Raging Bull and Aura Wheel change type by form', () => {
  for (const [forme, t] of [['Tauros', 'normal'], ['Tauros-Paldea-Combat', 'fighting'], ['Tauros-Paldea-Blaze', 'fire'], ['Tauros-Paldea-Aqua', 'water']])
    assert.equal(run('Raging Bull', { a: { forme } }).moveType, t, forme);
  assert.equal(run('Aura Wheel', { a: { forme: 'Morpeko' } }).moveType, 'electric');
  assert.equal(run('Aura Wheel', { a: { forme: 'Morpeko', ...cond('Aura Wheel') } }).moveType, 'dark');
});

test('Shell Side Arm picks the stronger side and becomes contact when physical', () => {
  const a = { forme: 'Slowbro-Galar' }, d = { forme: 'Garchomp' };
  assert.equal(run('Shell Side Arm', { a, d: { ...d, boost: { spd: 6 } } }).cat, 'physical');
  assert.equal(run('Shell Side Arm', { a, d: { ...d, boost: { def: 6 } } }).cat, 'special');
  const phys = { ...d, boost: { spd: 6 } };
  assertRatio(run('Shell Side Arm', { a, d: { ...phys, ability: 'Fluffy' } }).hi / run('Shell Side Arm', { a, d: phys }).hi, 0.5, 'contact');
});

test('fixed damage: Night Shade, Seismic Toss, Super Fang, Final Gambit, Endeavor', () => {
  const d = { forme: 'Garchomp' };
  for (const m of ['Night Shade', 'Seismic Toss']) { const r = run(m, { d }); assert.deepEqual([r.lo, r.hi], [50, 50], m); }
  assert.equal(run('Night Shade', { d: { forme: 'Snorlax' } }).eff, 0);
  same(run('Night Shade', { d, sB: { lightScreen: 1, friendGuard: 1 } }), run('Night Shade', { d }));
  assert.equal(run('Seismic Toss', { d, a: { forme: 'Kangaskhan-Mega', ability: 'Parental Bond' } }).hi, 100);
  const full = run('Super Fang', { d }); assert.equal(full.hi, Math.floor(full.hp / 2));
  const half = run('Super Fang', { d: { ...d, hpPct: 50 } }); assert.equal(half.hi, Math.floor(half.curHP / 2));
  assert.equal(run('Final Gambit', { d }).hi, statsOf(mkMon({ forme: 'Garchomp' })).hp);
  assert.ok(run('Endeavor', { d }).fail);
  const e = run('Endeavor', { d, a: { hpPct: 1 } }); assert.equal(e.hi, e.hp - 1);
});

test('Electro Ball / Gyro Ball read real in-battle Speed', () => {
  assert.equal(run('Electro Ball', { a: { forme: 'Regieleki' }, d: { forme: 'Torkoal' } }).bp, 150);
  assert.equal(run('Electro Ball', { a: { forme: 'Torkoal' }, d: { forme: 'Garchomp' } }).bp, 40);
  const g = run('Gyro Ball', { a: { forme: 'Torkoal' }, d: { forme: 'Garchomp' } });
  assert.equal(g.bp, Math.min(150, Math.floor(25 * 122 / 40) + 1));
  assert.equal(run('Gyro Ball', { a: { forme: 'Torkoal' }, d: { forme: 'Garchomp' }, sB: { tailwind: 1 } }).bp, 150);
});

test('Fling uses the item; Spit Up uses the Stockpile count', () => {
  assert.equal(run('Fling', { a: { item: 'Iron Ball' } }).bp, 130);
  assert.equal(run('Fling', { a: { item: 'Sitrus Berry' } }).bp, 10);
  assert.ok(run('Fling').fail);
  assert.ok(run('Fling', { a: { item: 'Iron Ball' }, f: { magicRoom: 1 } }).fail);
  assert.equal(run('Spit Up', { a: { x: { stockpile: 3 } } }).bp, 300);
});

test('manual conditions double BP only when toggled on', () => {
  for (const m of ['Stomping Tantrum', 'Temper Flare', 'Round', 'Lash Out', 'Avalanche', 'Payback', 'Fickle Beam', 'Assurance']) {
    const p = DEX.moves[m].power;
    assert.equal(run(m).bp, p, m);
    assert.equal(run(m, { a: cond(m) }).bp, p * 2, m);
  }
  assert.equal(run('Assurance', { d: { hpPct: 50 } }).bp, 60, 'missing HP is not "hit this turn"');
});

test('Dragon Darts: one dart per foe in doubles unless both are aimed at one target', () => {
  const d = { forme: 'Garchomp' };
  assert.equal(run('Dragon Darts', { d }).hits, 1);
  assert.equal(run('Dragon Darts', { d, a: cond('Dragon Darts') }).hits, 2);
});

test('Poltergeist and Steel Roller fail without an item / terrain', () => {
  const d = { forme: 'Garchomp' };
  const p = run('Poltergeist', { d }); assert.ok(p.fail); assert.equal(p.hi, 0);
  assert.ok(run('Poltergeist', { d: { ...d, item: 'Leftovers' } }).hi > 0);
  assert.ok(run('Steel Roller', { d }).fail);
  assert.ok(run('Steel Roller', { d, f: { terrain: 'grassy' } }).hi > 0);
});

test('damage-returning moves show no bogus number', () => {
  for (const m of ['Counter', 'Mirror Coat', 'Metal Burst', 'Comeuppance']) assert.equal(run(m), null, m);
});

test('Sheer Force only boosts moves with a real secondary', () => {
  const d = { forme: 'Garchomp' };
  const k = (m) => run(m, { d, a: { ability: 'Sheer Force' } }).hi / run(m, { d }).hi;
  for (const m of ['Hydro Pump', 'Close Combat', 'Draco Meteor', 'Overheat', 'Facade', 'Freeze-Dry', 'Dazzling Gleam']) assert.equal(k(m), 1, m);
  for (const m of ['Earth Power', 'Rock Slide', 'Throat Chop', 'Lava Plume', 'Flare Blitz', 'Electro Shot'])
    if (run(m, { d }).hi) assert.ok(k(m) > 1.2, `${m} ${k(m)}`);   // ×1.3 on BP; low rolls floor a little under
});

test('copy summary mirrors the resolved move', () => {
  const atk = mkMon({ forme: 'Garchomp' }), def = mkMon({ forme: 'Incineroar', boost: { def: 2 } });
  const sA = mkSide(), sB = mkSide({ reflect: 1 });
  setState({ atk, def, sA, sB, w: 'none', f: mkField() });
  const sum = (m) => calcSummary(atk, def, m, DEX.moves[m], calcDmg(atk, m, def, sA, sB), sA, sB);
  assert.doesNotMatch(sum('Brick Break'), /Reflect/);
  assert.doesNotMatch(sum('Sacred Sword'), /\+2/);
  assert.match(sum('Super Fang'), /^Garchomp Super Fang vs\./);
  assert.match(sum('Poltergeist'), /fails/);
});

test('copy summary lists the BP (and type) in play only when it differs from the base', () => {
  const sum = (m, { a = {}, d = {}, w = 'none', f = {} } = {}) => {
    const atk = mkMon({ forme: 'Indeedee', ev: { spa: 32 }, ...a }), def = mkMon({ forme: 'Sneasler', ...d }), S = mkSide();
    setState({ atk, def, sA: S, sB: S, w, f: mkField(f) });
    return calcSummary(atk, def, m, DEX.moves[m], calcDmg(atk, m, def, S, S), S, S);
  };
  assert.match(sum('Expanding Force', { f: { terrain: 'psychic' } }), /Expanding Force \(120 BP\) \(spread\) vs\./);
  assert.match(sum('Weather Ball', { w: 'rain' }), /Weather Ball \(100 BP Water\) vs\./);
  assert.match(sum('Low Kick'), /Low Kick \(60 BP\) vs\./);
  for (const m of ['Psychic', 'Triple Axel', 'Night Shade']) assert.doesNotMatch(sum(m), / BP/, m);
});

// Pinned to a Showdown calc line supplied by the user (single-target figure).
test('Expanding Force matches Showdown: 32 SpA Indeedee vs 0/0 Sneasler in Psychic Terrain', () => {
  const r = run('Expanding Force', { a: { forme: 'Indeedee', ev: { spa: 32 } }, d: { forme: 'Sneasler' }, f: { terrain: 'psychic' } });
  assert.deepEqual([r.single.lo, r.single.hi], [552, 652]);
});
