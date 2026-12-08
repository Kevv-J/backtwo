// Default spread = most common SPREAD TYPE (heavily invested stats, ≥16 SP,
// Def+SpD pooled as "bulk", nature ignored), recency-weighted; within a type
// each common nature is a variant whose spread is the real one closest to that
// nature's average. Replaces exact-EV-string mode, which let a small tidy group
// (fast 2/32/32 Kingambit) beat the fragmented majority (bulky HP+Atk).
//
// These run on the live archive (the bot refreshes it 3×/week), so they pin
// properties + only the clear-majority types, not exact numbers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultSet, spreadTypes, setPickerEntries, idx } from './harness.js';

const KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const sum = ev => KEYS.reduce((a, k) => a + (ev[k] || 0), 0);
// Mirror of _spreadTypeKey.
const typeKey = ev => {
  const ks = ['hp', 'atk', 'spa', 'spe'].filter(k => (ev[k] || 0) >= 16);
  if ((ev.def || 0) + (ev.spd || 0) >= 16) ks.push('bulk');
  return ks.join('+') || 'spread';
};
const evOf = evs => Object.fromEntries(evs.split('/').map(p => p.trim().split(/\s+/)).map(([v, k]) => [k.toLowerCase(), +v]));

test('Kingambit defaults to the bulky HP+Atk type, not the fast 2/32/32 outlier', () => {
  const d = defaultSet('Kingambit');
  assert.equal(typeKey(d.ev), 'hp+atk');
  assert.equal(spreadTypes('Kingambit')[0].key, 'hp+atk');
});

test('Sneasler: Adamant + Jolly Atk+Spe count as one type, each nature its own variant', () => {
  const ts = spreadTypes('Sneasler');
  assert.equal(ts[0].key, 'atk+spe');
  assert.ok(ts[0].typeShare > 0.5, `Atk+Spe share ${ts[0].typeShare} should be a majority once natures are merged`);
  const natures = ts.filter(t => t.key === 'atk+spe').map(t => t.nature);
  assert.ok(natures.includes('Adamant') && natures.includes('Jolly'), natures.join(','));
});

test('Farigiraf: HP + Def/SpD spreads pool into one bulky type instead of splitting three ways', () => {
  const top = spreadTypes('Farigiraf')[0];
  assert.equal(top.key, 'hp+bulk');
  assert.ok(top.typeShare > 0.6, `bulky share ${top.typeShare}`);
});

test('bulk label follows the loaded spread\'s Def/SpD lean', () => {
  for (const t of spreadTypes('Incineroar').filter(t => t.key.includes('bulk'))) {
    const ev = evOf(t.set.evs), d = ev.def || 0, s = ev.spd || 0;
    const want = d >= 1.5 * s ? /Def$/ : s >= 1.5 * d ? /\bSpD$/ : /Def\+SpD$/;
    assert.match(t.label, want, `${t.label} for ${t.set.evs}`);
  }
});

test('the default is always a real archived spread with the chosen nature, ≤66 SP', () => {
  let checked = 0;
  for (const [forme, e] of idx()) {
    const withEv = e.sets.filter(s => s.evs);
    if (withEv.length < 10) continue;
    const top = spreadTypes(forme)[0];
    const d = defaultSet(forme);
    assert.ok(withEv.some(s => s.evs === top.set.evs && (s.nature || '') === top.nature), `${forme}: not a real spread`);
    assert.equal(typeKey(d.ev), top.key, `${forme}: default not in the top type`);
    assert.ok(sum(d.ev) <= 66, `${forme}: ${sum(d.ev)} SP`);
    checked++;
  }
  assert.ok(checked > 50, `only ${checked} formes checked`);
});

test('variants are ordered by type weight; type shares never exceed 1', () => {
  const ts = spreadTypes('Incineroar');
  for (let i = 1; i < ts.length; i++) assert.ok(ts[i - 1].typeShare >= ts[i].typeShare - 1e-12);
  const byType = new Map(ts.map(t => [t.key, t.typeShare]));
  const total = [...byType.values()].reduce((a, x) => a + x, 0);
  assert.ok(total <= 1 + 1e-9, `type shares sum to ${total}`);
  for (const t of ts) assert.ok(t.share <= t.typeShare + 1e-12);
});

test('set picker lists the spread types first, labelled with share', () => {
  const ents = setPickerEntries('Kingambit');
  assert.match(ents[0].label, /^Most common · HP\+Atk Adamant \(\d+%\)$/);
  assert.match(ents[0].sub, /\d+ HP/);
  assert.ok(ents.some(e => e.label.startsWith('Recent · ')));
});

test('no archive data → blank shell, no crash', () => {
  const d = defaultSet('Not-A-Real-Mon');
  assert.equal(sum(d.ev), 0);
  assert.equal(spreadTypes('Not-A-Real-Mon').length, 0);
});
