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

function klart(datum, spelare, omgangar, mer = {}) {
  return { ...spel(spelare, omgangar), status: 'avslutat', datum, totaler: null, antalOmgangar: null, ...mer };
}

const historik = [
  klart('2025-12-31', ['a', 'b'], [{ a: 10, b: 4 }, { a: -2, b: 12 }]), // a 8, b 16
  klart('2026-01-01', ['a', 'b', 'c'], [{ a: 30, b: 5, c: 30 }]), // a och c delar
  klart('2026-02-01', ['a', 'c'], [], { totaler: { a: 100, c: 50 } }), // okänt antal omgångar
  klart('2026-03-01', ['b', 'c'], [], { totaler: { b: 40, c: 60 }, antalOmgangar: 4 }),
  { ...klart('2026-04-01', ['a'], [{ a: 999 }]), status: 'pagaende', datum: null },
];
const rad = (rader, id) => rader.find((r) => r.id === id);

test('maratontabellen räknar ihop avslutade spel men aldrig pågående', () => {
  const m = R.maraton(historik, null);
  assert.deepEqual(rad(m, 'a'), { id: 'a', total: 138, spel: 3, omgangar: 3, vinster: 2, bastaOmgang: 30, bastaSpel: 100, snitt: 38 / 3 });
  assert.deepEqual(rad(m, 'b'), { id: 'b', total: 61, spel: 3, omgangar: 7, vinster: 1, bastaOmgang: 12, bastaSpel: 40, snitt: 61 / 7 });
  assert.deepEqual(rad(m, 'c'), { id: 'c', total: 140, spel: 3, omgangar: 5, vinster: 2, bastaOmgang: 30, bastaSpel: 60, snitt: 18 });
});

test('maratontabellen går att visa per år', () => {
  assert.deepEqual(R.ar(historik), ['2026', '2025']);
  const m = R.maraton(historik, '2025');
  assert.equal(m.length, 2);
  assert.equal(rad(m, 'a').total, 8);
});

test('sortering ger delade platser och lägger saknat snitt sist', () => {
  const rader = [{ id: 'a', total: 5, vinster: 1, snitt: null }, { id: 'b', total: 9, vinster: 1, snitt: -2 }, { id: 'c', total: 1, vinster: 3, snitt: 4 }];
  assert.deepEqual(R.sorteraMaraton(rader, 'vinster').map((r) => [r.id, r.plats]), [['c', 1], ['b', 2], ['a', 2]]);
  assert.deepEqual(R.sorteraMaraton(rader, 'snitt').map((r) => [r.id, r.plats]), [['c', 1], ['b', 2], ['a', null]]);
});

test('GO-räknaren med 4 spelare: 21 utdelningar och sedan sista rundan', () => {
  assert.deepEqual(R.goLage(4, 0), { hand: 7, hog: 84, kvar: 21, sista: false, slut: false });
  assert.deepEqual(R.goLage(4, 20), { hand: 27, hog: 4, kvar: 1, sista: false, slut: false });
  assert.deepEqual(R.goLage(4, 21), { hand: 28, hog: 0, kvar: 0, sista: true, slut: false });
  assert.deepEqual(R.goLage(4, 22), { hand: 28, hog: 0, kvar: 0, sista: false, slut: true });
});

test('GO-räknaren lämnar kvar brickor som inte räcker till alla', () => {
  assert.deepEqual(R.goLage(3, 30), { hand: 37, hog: 1, kvar: 0, sista: true, slut: false });
  for (let n = 2; n <= 8; n += 1) {
    for (let go = 0; go < 60; go += 1) {
      const l = R.goLage(n, go);
      assert.equal(l.hand * n + l.hog, 112);
    }
  }
});
