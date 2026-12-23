// Abilities that change typing, immunities, weather or items, plus charge-turn boosts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calc, calcSummary, setState, applyMoveEffects, typesOf, effSpeed, DEX } from './harness.js';
import { mkMon, mkSide, mkField, assertRatio } from './fixtures.js';

const run = (a, move, d, o = {}) => calc({ atk: mkMon(a), def: mkMon(d), sA: mkSide(o.sA), sB: mkSide(o.sB), w: o.w || 'none', f: mkField(o.f), move });
const line = (a, move, d, o = {}) => {
  const atk = mkMon(a), def = mkMon(d), sA = mkSide(o.sA), sB = mkSide(o.sB);
  const r = calc({ atk, def, sA, sB, w: o.w || 'none', f: mkField(o.f), move });
  return calcSummary(atk, def, move, DEX.moves[move], r, sA, sB);
};
// Put two mons in the slots and press "Use" on a move.
const use = (atk, move, def, o = {}) => { setState({ atk, def, sA: mkSide(), sB: mkSide(), w: o.w || 'none', f: mkField(o.f) }); return applyMoveEffects('a', 'b', move); };

const CHOMP = { forme: 'Garchomp' }, GRENINJA = { forme: 'Greninja', ability: 'Protean' };

test('Protean: every move gets STAB until it has triggered, then only the new type', () => {
  const hit = t => run({ ...GRENINJA, proteanType: t }, 'Ice Beam', CHOMP).hi;
  assertRatio(hit('') / hit('base'), 1.5, 'ready vs not changed');
  assert.equal(hit('ice'), hit(''));
  assert.equal(hit('dark'), hit('base'));
});

test('Protean: the new type is also what it defends with', () => {
  const eff = t => run(CHOMP, 'Close Combat', { ...GRENINJA, proteanType: t }).eff;
  assert.equal(eff(''), 2);        // Water/Dark
  assert.equal(eff('ghost'), 0);
  assert.equal(eff('ice'), 2);
  assert.equal(eff('water'), 1);
});

test('Protean: Use changes the type once, for damaging and status moves', () => {
  const g = mkMon(GRENINJA), d = mkMon(CHOMP);
  assert.match(use(g, 'Ice Beam', d), /Now Ice type/);
  assert.equal(typesOf(g).join(), 'ice');
  use(g, 'Dark Pulse', d);
  assert.equal(typesOf(g).join(), 'ice', 'only the first move changes it');
  const k = mkMon({ forme: 'Meowscarada', ability: 'Protean' });
  use(k, 'Taunt', d);
  assert.equal(typesOf(k).join(), 'dark');
});

test('Protean: Use follows the type the move really has', () => {
  const g = mkMon(GRENINJA);
  use(g, 'Weather Ball', mkMon(CHOMP), { w: 'sun' });
  assert.equal(typesOf(g).join(), 'fire');
});

test('Libero: a move of its own single type leaves the ability ready', () => {
  const c = mkMon({ forme: 'Cinderace', ability: 'Libero' });
  use(c, 'Pyro Ball', mkMon(CHOMP));
  assert.equal(c.proteanType || '', '');
  use(c, 'High Jump Kick', mkMon(CHOMP));
  assert.equal(typesOf(c).join(), 'fighting');
});

test('Use does not touch the type of anything without Protean/Libero', () => {
  const g = mkMon({ forme: 'Greninja', ability: 'Torrent' });
  assert.equal(use(g, 'Ice Beam', mkMon(CHOMP)), '');
  assert.equal(typesOf(g).join(), 'water,dark');
});

test('Scrappy: Normal and Fighting hit Ghosts, other immunities stay', () => {
  const k = { forme: 'Kangaskhan', ability: 'Scrappy' };
  assert.equal(run(k, 'Double-Edge', { forme: 'Gengar' }).eff, 1);
  assert.equal(run(k, 'Low Kick', { forme: 'Gholdengo' }).eff, 2);   // Ghost ignored, Steel weak
  assert.equal(run({ ...k, ability: 'Inner Focus' }, 'Double-Edge', { forme: 'Gengar' }).hi, 0);
  assert.equal(run(k, 'Earthquake', { forme: 'Talonflame' }).eff, 0);
  assert.match(line(k, 'Double-Edge', { forme: 'Gengar' }), /Scrappy Kangaskhan/);
});

for (const move of ['Meteor Beam', 'Electro Shot']) {
  test(`${move}: +1 SpA is included, and each Use adds one more stage`, () => {
    const atk = mkMon({ forme: 'Archaludon', ability: 'Sturdy' }), def = mkMon({ forme: 'Incineroar' });
    const summary = () => { const S = mkSide(); const r = calc({ atk, def, sA: S, sB: S, w: 'none', f: mkField(), move }); return [r, calcSummary(atk, def, move, DEX.moves[move], r, S, S)]; };
    const [r1, s1] = summary();
    assert.match(s1, / SpA \+1 /);
    use(atk, move, def);
    assert.equal(atk.boost.spa, 1);
    const [r2, s2] = summary();
    assert.match(s2, / SpA \+2 /);
    assertRatio(r2.hi / r1.hi, 2 / 1.5, '+2 over +1');
  });
}

test('the charge boost belongs to the move, not to other moves', () => {
  assert.doesNotMatch(line({ forme: 'Archaludon' }, 'Flash Cannon', { forme: 'Incineroar' }), /\+1/);
});

test('Mold Breaker ignores Levitate and Multiscale but is a no-op otherwise', () => {
  const x = { forme: 'Excadrill', ability: 'Mold Breaker' };
  assert.ok(run(x, 'Earthquake', { forme: 'Rotom-Wash', ability: 'Levitate' }).hi > 0);
  const d = ab => run(x, 'Iron Head', { forme: 'Dragonite', ability: ab }).hi;
  assert.equal(d('Multiscale'), d('Inner Focus'));
});

test('Cloud Nine on either side turns weather off for damage and Speed', () => {
  const t = { forme: 'Torkoal', ability: 'Drought' };
  const alt = ab => run(t, 'Heat Wave', { forme: 'Altaria', ability: ab }, { w: 'sun' }).hi;
  assertRatio(alt('Natural Cure') / alt('Cloud Nine'), 1.5, 'sun');
  const v = mkMon({ forme: 'Venusaur', ability: 'Chlorophyll' });
  const spe = ab => { setState({ atk: v, def: mkMon({ forme: 'Altaria', ability: ab }), sA: mkSide(), sB: mkSide(), w: 'sun', f: mkField() }); return effSpeed(v, mkSide()); };
  assert.equal(spe('Natural Cure'), spe('Cloud Nine') * 2);
});

test('Infiltrator ignores screens; Reckless, Rivalry and Stakeout boost', () => {
  const scr = { sB: { reflect: true, lightScreen: true } };
  const inf = ab => run({ forme: 'Dragapult', ability: ab }, 'Shadow Ball', { forme: 'Gholdengo' }, scr).hi;
  assert.ok(inf('Infiltrator') > inf('Clear Body') * 1.4);
  const b = (f, ab, mv, x = {}) => run({ forme: f, ability: ab, ev: { atk: 32 }, ...x }, mv, CHOMP).hi;
  assertRatio(b('Staraptor', 'Reckless', 'Brave Bird') / b('Staraptor', 'Intimidate', 'Brave Bird'), 1.2, 'Reckless');
  assertRatio(b('Luxray', 'Rivalry', 'Crunch', { rivalry: 'same' }) / b('Luxray', 'Rivalry', 'Crunch'), 1.25, 'same gender');
  assertRatio(b('Luxray', 'Rivalry', 'Crunch', { rivalry: 'opp' }) / b('Luxray', 'Rivalry', 'Crunch'), 0.75, 'opposite gender');
  assertRatio(b('Mabosstiff', 'Stakeout', 'Crunch', { moveCond: { Stakeout: true } }) / b('Mabosstiff', 'Stakeout', 'Crunch'), 2, 'Stakeout');
});

test('Liquid Voice: Hyper Voice becomes Water with STAB', () => {
  const r = run({ forme: 'Primarina', ability: 'Liquid Voice' }, 'Hyper Voice', { forme: 'Incineroar' });
  assert.equal(r.moveType, 'water'); assert.equal(r.eff, 2);
});

test('priority is blocked by Armor Tail, Queenly Majesty and Psychic Terrain', () => {
  const s = { forme: 'Kingambit' };
  assert.equal(run(s, 'Sucker Punch', { forme: 'Farigiraf', ability: 'Armor Tail' }).hi, 0);
  assert.equal(run(s, 'Sucker Punch', { forme: 'Tsareena', ability: 'Queenly Majesty' }).hi, 0);
  assert.equal(run(s, 'Sucker Punch', CHOMP, { f: { terrain: 'psychic' } }).hi, 0);
  assert.ok(run(s, 'Sucker Punch', { forme: 'Talonflame' }, { f: { terrain: 'psychic' } }).hi > 0, 'airborne target');
  assert.ok(run({ forme: 'Excadrill', ability: 'Mold Breaker' }, 'Quick Attack', { forme: 'Farigiraf', ability: 'Armor Tail' }).hi > 0);
});

test('Klutz switches the held item off', () => {
  const l = (ab, item) => run({ forme: 'Lopunny', ability: ab, item }, 'Return', CHOMP)?.hi ?? run({ forme: 'Lopunny', ability: ab, item }, 'Double-Edge', CHOMP).hi;
  assert.equal(l('Klutz', 'Life Orb'), l('Klutz', ''));
});

test('Forecast: Castform takes the weather\'s type', () => {
  const eff = w => run({ forme: 'Garchomp' }, 'Earthquake', { forme: 'Castform', ability: 'Forecast' }, { w }).eff;
  assert.equal(eff('none'), 1); assert.equal(eff('sun'), 2);
});

test('Iron Ball: Ground hits a Flying-type for neutral damage', () => {
  assert.equal(run(CHOMP, 'Earthquake', { forme: 'Emolga', item: 'Iron Ball' }).eff, 1);
});

test('Protean is named in the copy line only when it gives the STAB', () => {
  assert.match(line(GRENINJA, 'Ice Beam', CHOMP), /Protean Greninja/);
  assert.doesNotMatch(line(GRENINJA, 'Dark Pulse', CHOMP), /Protean/);
});
