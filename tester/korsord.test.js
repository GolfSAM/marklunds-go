const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../korsord.js');

const POANG = Object.fromEntries(K.STANDARD.map((t) => [t.bokstav, t.poang]));

/** Bygger en omgång av en ritning. Punkt = tom ruta. */
function rita(rader, hand = '') {
  const o = { version: 1, antal: 2, hog: [], brickor: {}, hand: [], lagda: {}, slut: false };
  let n = 0;
  const ny = (b) => { const id = 'b' + n++; o.brickor[id] = { id, b, p: POANG[b] }; return id; };
  rader.forEach((rad, r) => [...rad].forEach((b, k) => { if (b !== '.') o.lagda[ny(b)] = [r, k]; }));
  [...hand].forEach((b) => o.hand.push(ny(b)));
  return o;
}
const delar = (o) => { const x = K.rakna(o); return [x.vagratt, x.lodratt, x.minus, x.total]; };

test('exemplen i reglerna', () => {
  assert.deepEqual(delar(rita(['KO', '.S'])), [5, 3, 0, 8]);
  assert.deepEqual(delar(rita(['KO', '.S'], 'C')), [5, 3, 8, 0]);
  assert.deepEqual(delar(rita(['SOL', '.S.'])), [4, 3, 0, 7]);
  assert.deepEqual(delar(rita([], 'QA')), [0, 0, 11, -11]);
});

test('en ensam bricka på bordet ger minus', () => {
  assert.deepEqual(delar(rita(['KO..', '....', '...Z'])), [5, 0, 10, -5]);
});

test('112 brickor med rätt antal och poäng', () => {
  const hog = K.nyHog();
  assert.equal(hog.length, 112);
  assert.equal(new Set(hog.map((x) => x.id)).size, 112);
  assert.equal(hog.filter((x) => x.b === 'A' && x.p === 1).length, 9);
  assert.equal(hog.filter((x) => x.b === 'Ö' && x.p === 4).length, 2);
  assert.equal(hog.filter((x) => x.p === 10).length, 3);
});

test('GO kräver att allt är lagt och sitter ihop', () => {
  assert.equal(K.kanGo(rita(['KO', '.S'])).ok, true);
  assert.equal(K.kanGo(rita(['KO', '.S'], 'A')).hinder, 'hand');
  assert.equal(K.kanGo(rita(['KO.', '...', 'SOL'])).hinder, 'isar');
  assert.equal(K.kanGo(rita(['KO.', '..S'])).hinder, 'isar', 'hörn mot hörn räknas inte');
});

test('en hel omgång tar slut när högen inte räcker till alla', () => {
  for (let antal = 2; antal <= 8; antal++) {
    let o = K.nyOmgang(antal);
    assert.equal(o.hog.length, 112 - 7 * antal);
    let varv = 0;
    while (!o.slut) {
      o.hand.slice().forEach((id) => { o = K.lagg(o, [id], id, [0, Object.keys(o.lagda).length]); });
      o = K.go(o);
      varv += 1;
    }
    assert.equal(varv, Math.floor((112 - 7 * antal) / antal) + 1);
    assert.equal(Object.keys(o.brickor).length, 7 + varv - 1);
    assert.ok(o.hog.length < antal);
    assert.equal(K.go(o), o);
  }
});

test('flytta ett helt ord, men inte ovanpå andra brickor', () => {
  const o = rita(['SOL', '...', 'KO.']);
  const sol = K.ordMed(o.lagda, 'b0')[0].ids;
  assert.equal(K.lagg(o, sol, 'b1', [2, 1]), null);
  const ny = K.lagg(o, sol, 'b1', [0, 2]); // ett steg åt höger, över sina egna rutor
  assert.deepEqual(sol.map((id) => ny.lagda[id]), [[0, 1], [0, 2], [0, 3]]);
  assert.deepEqual(o.lagda.b0, [0, 0], 'originalet är orört');
});

test('ta tillbaka brickor till handen', () => {
  const o = K.taTillbaka(rita(['KO'], 'A'), ['b0']);
  assert.deepEqual(o.hand, ['b2', 'b0']);
  assert.deepEqual(Object.keys(o.lagda), ['b1']);
});

test('trasigt sparat spel upptäcks', () => {
  const o = JSON.parse(JSON.stringify(K.nyOmgang(4)));
  assert.equal(K.hel(o), true);
  assert.equal(K.hel(null), false);
  assert.equal(K.hel({ ...o, hand: o.hand.slice(1) }), false);
  assert.equal(K.hel({ ...rita(['KO']), lagda: { b0: [0, 0], b1: [0, 0] } }), false);
});
