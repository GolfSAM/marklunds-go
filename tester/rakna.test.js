const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../rakna.js');

function spel(spelare, omgangar, utkast = {}) {
  return { spelare, omgangar: omgangar.map((poang, i) => ({ id: 'o' + i, poang })), utkast };
}

test('23, −4, 31 och 18 blir 68', () => {
  const g = spel(['a'], [{ a: 23 }, { a: -4 }, { a: 31 }, { a: 18 }]);
  assert.equal(R.stallning(g)[0].total, 68);
});

test('flest poäng vinner', () => {
  const g = spel(['a', 'b', 'c'], [{ a: 5, b: 20, c: -3 }, { a: 10, b: 1, c: 0 }]);
  assert.deepEqual(R.stallning(g).map((r) => [r.id, r.total, r.plats]), [['b', 21, 1], ['a', 15, 2], ['c', -3, 3]]);
  assert.deepEqual(R.vinnare(g), ['b']);
});

test('lika poäng delar på vinsten och nästa blir trea', () => {
  const g = spel(['a', 'b', 'c'], [{ a: 10, b: 4, c: 10 }]);
  assert.deepEqual(R.vinnare(g), ['a', 'c']);
  assert.deepEqual(R.stallning(g).map((r) => r.plats), [1, 1, 3]);
});

test('bara minuspoäng fungerar', () => {
  const g = spel(['a', 'b'], [{ a: -11, b: -2 }]);
  assert.deepEqual(R.vinnare(g), ['b']);
});

test('slutvisningen går från sista plats till vinnaren', () => {
  const g = spel(['a', 'b', 'c'], [{ a: 10, b: 4, c: 10 }]);
  const grupper = R.franSistTillForst(g);
  assert.deepEqual(grupper.map((x) => x.plats), [3, 1]);
  assert.equal(grupper[1].rader.length, 2);
});

test('omgången är klar först när alla har poäng, och 0 räknas som poäng', () => {
  const g = spel(['a', 'b', 'c'], [], { a: 0, c: -5 });
  assert.equal(R.antalKlara(g), 2);
  assert.equal(R.allaKlara(g), false);
  assert.equal(R.nastaUtanPoang(g, 'c'), 'b');
  g.utkast.b = 7;
  assert.equal(R.allaKlara(g), true);
  assert.equal(R.nastaUtanPoang(g, 'b'), null);
});
