// Parity with Showdown's own Champions damage engine (@smogon/calc 0.12.0, generation 0).
// showdown-parity.json holds matchups with that engine's output frozen in, so this runs
// offline. Every case must match EXACTLY — a 1-HP drift means a modifier is applied at
// the wrong stage or rounded separately (see the "Stage" comments in calcDmg).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calcDmg, setState } from './harness.js';
import { mkMon, mkSide, mkField } from './fixtures.js';

const cases = JSON.parse(readFileSync(new URL('./showdown-parity.json', import.meta.url)));

test(`damage matches Showdown exactly across ${cases.length} matchups`, () => {
  const bad = [];
  for (const c of cases) {
    const atk = mkMon(c.atk), def = mkMon(c.def), sA = mkSide(c.sA), sB = mkSide(c.sB);
    if (def.ability === 'Marvel Scale') def.marvelScale = def.status !== 'ok';
    setState({ atk, def, sA, sB, w: c.w, f: mkField(c.f) });
    const r = calcDmg(atk, c.move, def, sA, sB);
    if (!r || r.lo !== c.lo || r.hi !== c.hi || (c.rolls && r.rolls.join() !== c.rolls))
      bad.push(`${c.atk.forme} ${c.move} vs ${c.def.forme}: ours ${r?.lo}-${r?.hi}, Showdown ${c.lo}-${c.hi}`);
  }
  assert.deepEqual(bad, []);
});

test('Reversal/Flail and Low Kick use Showdown\'s tier boundaries', () => {
  const run = (atk, move, def) => { const S = mkSide(); setState({ atk, def, sA: S, sB: S, w: 'none', f: mkField() }); return calcDmg(atk, move, def, S, S).bp; };
  const g = mkMon({ forme: 'Garchomp' });
  for (const [hpPct, bp] of [[100, 20], [50, 40], [30, 80], [20, 100], [8, 150], [1, 200]])
    assert.equal(run(mkMon({ forme: 'Garchomp', hpPct }), 'Reversal', g), bp, `${hpPct}%`);
  assert.equal(run(g, 'Low Kick', mkMon({ forme: 'Dragapult' })), 80, 'exactly 50 kg is the 80 BP tier');
});
