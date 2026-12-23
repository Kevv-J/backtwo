// Regulation M-D (2026-12-02): new megas, newly-legal items, and the mechanics
// that needed custom calc work — Toxic Boost ×2, Transistor ×1.3, Crush Grip,
// Commander (+2 all & spread→single-target), Unaware, Slow Start, Special Order,
// and the persistent Flash Fire boost. Values from Showdown's champions mod +
// the official M-D announcement, cross-checked against PokéAPI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calcDmg, setState, jsForme, normSpec, baseOf, DEX, effSpeed, byNewest, ALL_ITEMS } from './harness.js';
import { mkMon, mkSide, mkField, assertRatio } from './fixtures.js';

function run(atk, def, move, sA = mkSide(), sB = mkSide()) {
  setState({ atk, def, sA, sB, w: 'none', f: mkField() });
  const r = calcDmg(atk, move, def, sA, sB);
  if (!r) throw new Error(`calc returned null for ${move}`);
  return r;
}
const mon = (o, extra = {}) => ({ ...mkMon(o), ...extra });

test('Reg M-D megas carry their verified stats + abilities', () => {
  const want = {
    'Latias-Mega':           { stats: [80, 100, 120, 140, 150, 110], ability: 'Levitate' },
    'Latios-Mega':           { stats: [80, 130, 100, 160, 120, 110], ability: 'Levitate' },
    'Heatran-Mega':          { stats: [91, 120, 106, 175, 141, 67],  ability: 'Water Compaction' },
    'Tatsugiri-Mega':        { stats: [68, 65, 90, 135, 125, 92],    ability: 'Special Order' },
  };
  for (const [forme, exp] of Object.entries(want)) {
    const f = DEX.formes[forme];
    assert.ok(f, `${forme} missing from the dex`);
    const s = f.stats;
    assert.deepEqual([s.hp, s.atk, s.def, s.spa, s.spd, s.spe], exp.stats, forme);
    assert.equal(f.abilities[0].name, exp.ability, forme);
  }
});

test('M-D newcomers are in the dex + legal roster', () => {
  for (const f of ['Dondozo', 'Tatsugiri', 'Regieleki', 'Regidrago', 'Regigigas', 'Heatran',
                   'Latias', 'Latios', 'Greninja-Bond', 'Zangoose', 'Porygon-Z', 'Flamigo'])
    assert.ok(DEX.formes[f], `${f} missing from dex`);
  for (const id of ['dondozo', 'tatsugiri', 'heatranmega', 'latiasmega', 'regigigas'])
    assert.ok(DEX.legalSpecies.includes(id), `${id} not in legalSpecies`);
});

test('Tatsugirinite / Heatranite resolve to the mega forme', () => {
  assert.equal(jsForme('Tatsugiri', 'Tatsugirinite'), 'Tatsugiri-Mega');
  assert.equal(jsForme('Tatsugiri-Droopy', 'Tatsugirinite'), 'Tatsugiri-Mega');   // forms merged
  assert.equal(jsForme('Heatran', 'Heatranite'), 'Heatran-Mega');
});

test('M-D unlocked items are in the picker pool', () => {
  for (const it of ['Choice Band', 'Choice Specs', 'Assault Vest', 'Weakness Policy',
                    'Mirror Herb', 'Flame Orb', 'Toxic Orb', 'Adrenaline Orb',
                    'Heatranite', 'Latiasite', 'Latiosite', 'Tatsugirinite'])
    assert.ok(ALL_ITEMS.includes(it), `${it} not in ALL_ITEMS`);
});

test('Toxic Boost: physical ×2 while poisoned (Champions buff), special untouched', () => {
  const def = mkMon({ forme: 'Dondozo', ev: { hp: 32 } });
  const base = { forme: 'Zangoose', ability: 'Toxic Boost', ev: { atk: 32 } };
  const r0 = run(mon(base), def, 'Close Combat');
  const r1 = run(mon({ ...base, status: 'tox' }), def, 'Close Combat');
  assertRatio(r1.hi / r0.hi, 2.0, 'Toxic Boost');
});

test('Crush Grip: BP = 120 × target HP%', () => {
  const atk = mkMon({ forme: 'Regigigas', ev: { atk: 32 } });
  const full = run(atk, mkMon({ forme: 'Dondozo' }), 'Crush Grip');
  const half = run(atk, mkMon({ forme: 'Dondozo', hpPct: 50 }), 'Crush Grip');
  assert.equal(full.bp, 120);
  assert.equal(half.bp, 59);   // 112/225 HP is just under half
});

test('Commander: +2 Atk on Dondozo, +2 Def when hit, Speed ×2', () => {
  const def = mkMon({ forme: 'Incineroar', ev: { hp: 32 } });
  const dz = { forme: 'Dondozo', ev: { atk: 32 } };
  const off = run(mon(dz), def, 'Wave Crash');
  const on = run(mon(dz, { commander: true }), def, 'Wave Crash');
  assertRatio(on.hi / off.hi, 2.0, 'Commander Atk +2');
  const hitter = mkMon({ forme: 'Garchomp', ev: { atk: 32 } });
  const h0 = run(hitter, mon({ forme: 'Dondozo' }), 'Dragon Claw');
  const h1 = run(hitter, mon({ forme: 'Dondozo' }, { commander: true }), 'Dragon Claw');
  assertRatio(h1.hi / h0.hi, 0.5, 'Commander Def +2');
  assert.equal(effSpeed(mon(dz, { commander: true })), 2 * effSpeed(mon(dz)));
});

test('Commander: spread moves hit a commanded Dondozo as single-target', () => {
  const atk = mkMon({ forme: 'Garchomp', ev: { atk: 32 } });
  const plain = run(atk, mon({ forme: 'Dondozo' }), 'Rock Slide');
  assert.equal(plain.isSpread, true);
  const cmd = run(atk, mon({ forme: 'Dondozo', boost: { def: -2 } }, { commander: true }), 'Rock Slide');
  assert.equal(cmd.isSpread, false);
  // −2 stored + 2 virtual = net 0 Def, so the only change is the lost ×0.75.
  assertRatio(cmd.hi / plain.hi, 1 / 0.75, 'no spread reduction');
});

test('Commander toggle is ignored on anything that is not Dondozo', () => {
  const def = mkMon({ forme: 'Incineroar', ev: { hp: 32 } });
  const a = run(mon({ forme: 'Garchomp', ev: { atk: 32 } }), def, 'Dragon Claw');
  const b = run(mon({ forme: 'Garchomp', ev: { atk: 32 } }, { commander: true }), def, 'Dragon Claw');
  assert.equal(a.hi, b.hi);
});

test('Unaware: defender ignores attacker boosts; attacker ignores defender boosts', () => {
  const def = mkMon({ forme: 'Dondozo', ability: 'Unaware' });
  const a0 = run(mkMon({ forme: 'Garchomp' }), def, 'Dragon Claw');
  const a2 = run(mkMon({ forme: 'Garchomp', boost: { atk: 2 } }), def, 'Dragon Claw');
  assert.equal(a2.hi, a0.hi);
  const atk = mkMon({ forme: 'Dondozo', ability: 'Unaware' });
  const d0 = run(atk, mkMon({ forme: 'Incineroar' }), 'Wave Crash');
  const d2 = run(atk, mkMon({ forme: 'Incineroar', boost: { def: 2 } }), 'Wave Crash');
  assert.equal(d2.hi, d0.hi);
});

test('Slow Start: Atk + Speed halved by default, restored when toggled off', () => {
  const def = mkMon({ forme: 'Incineroar', ev: { hp: 32 } });
  const gig = { forme: 'Regigigas', ability: 'Slow Start', ev: { atk: 32 } };
  const on = run(mon(gig), def, 'Body Slam');
  const off = run(mon(gig, { slowStartOff: true }), def, 'Body Slam');
  assertRatio(on.hi / off.hi, 0.5, 'Slow Start Atk');
  assert.equal(effSpeed(mon(gig)), Math.floor(effSpeed(mon(gig, { slowStartOff: true })) * 0.5));
});

test('Special Order: Mega Tatsugiri gets +1 SpA by default', () => {
  const def = mkMon({ forme: 'Incineroar', ev: { hp: 32 } });
  const t = { forme: 'Tatsugiri-Mega', ability: 'Special Order', ev: { spa: 32 } };
  const on = run(mon(t), def, 'Draco Meteor');
  const off = run(mon(t, { specialOrderOff: true }), def, 'Draco Meteor');
  assertRatio(on.hi / off.hi, 1.5, 'Special Order +1 SpA');
});

test('Flash Fire boost: ×1.5 Fire, also on Mega Heatran (persists through mega)', () => {
  const def = mkMon({ forme: 'Garchomp', ev: { hp: 32 } });
  const h = { forme: 'Heatran-Mega', ability: 'Water Compaction', ev: { spa: 32 } };
  const off = run(mon(h), def, 'Heat Wave');
  const on = run(mon(h, { flashFire: true }), def, 'Heat Wave');
  assertRatio(on.hi / off.hi, 1.5, 'Flash Fire boost');
  const nonFire = run(mon(h, { flashFire: true }), def, 'Flash Cannon');
  assert.equal(nonFire.hi, run(mon(h), def, 'Flash Cannon').hi);
});

test('Teams sort newest first (date, then reg, then team number)', () => {
  const ts = [
    { team_id: 'PC5', reg: 'M-A', date: '1 May 2026' },
    { team_id: 'MC3', reg: 'M-C', date: '2 Nov 2026' },
    { team_id: 'MC4', reg: 'M-C', date: '2 Nov 2026' },
    { team_id: 'MB9', reg: 'M-B', date: '11 Sep 2026' },
  ].sort(byNewest);
  assert.deepEqual(ts.map(t => t.team_id), ['MC4', 'MC3', 'MB9', 'PC5']);
});

test('Calc-identical forms merge into one dex entry', () => {
  for (const gone of ['Tatsugiri-Droopy', 'Tatsugiri-Stretchy', 'Tatsugiri-Droopy-Mega', 'Squawkabilly-Blue',
                      'Squawkabilly-White', 'Squawkabilly-Yellow', 'Sinistcha-Masterpiece', 'Maushold-Four',
                      'Vivillon-Fancy', 'Meowstic-F-Mega'])
    assert.ok(!DEX.formes[gone], `${gone} should be merged away`);
  assert.equal(jsForme('Squawkabilly-Yellow', ''), 'Squawkabilly');
  assert.equal(jsForme('Meowstic-F', 'Meowsticite'), 'Meowstic-Mega-F');
  const ab = DEX.formes['Squawkabilly'].abilities.map(a => a.name);
  for (const a of ['Intimidate', 'Hustle', 'Guts', 'Sheer Force']) assert.ok(ab.includes(a), `Squawkabilly lacks ${a}`);
  // still kept apart: different abilities + movesets
  for (const keep of ['Meowstic-F', 'Toxtricity-Low-Key', 'Greninja-Bond']) assert.ok(DEX.formes[keep], keep);
});

test('Meowstic Megas stay gendered: female Mega reverts to Meowstic-F, not the male', () => {
  assert.equal(baseOf('Meowstic-Mega-F'), 'Meowstic-F');
  assert.equal(baseOf('Meowstic-Mega'), 'Meowstic');
  assert.equal(baseOf('Charizard-Mega-X'), 'Charizard');          // X/Y/Z variants unaffected
  assert.equal(normSpec('Meowstic-Mega-F'), 'Meowstic-F');
  assert.equal(jsForme('Meowstic-Mega-F', 'Meowsticite'), 'Meowstic-Mega-F');
  assert.equal(jsForme('Meowstic', 'Meowsticite'), 'Meowstic-Mega');
  assert.ok(DEX.formes[baseOf('Meowstic-Mega-F')].abilities.some(a => a.name === 'Competitive'));
});
