const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../lagring.js');

function exempel() {
  const gemensamt = { typ: 'fysiskt', startat: '2026-01-02T18:00:00.000Z', spelare: ['a', 'b'],
    go: 0, anteckning: '', totaler: null, antalOmgangar: null };
  return {
    version: 2,
    spelare: [{ id: 'a', namn: 'Åsa', borttagen: false }, { id: 'b', namn: 'Örjan', borttagen: true }],
    spel: [
      { ...gemensamt, id: 'g1', status: 'avslutat', avslutat: '2026-01-02T20:00:00.000Z', datum: '2026-01-02',
        planerat: 4, omgangar: [{ id: 'o1', poang: { a: 12, b: -4 } }], utkast: {}, lage: 'mellan', visas: false },
      { ...gemensamt, id: 'g2', status: 'pagaende', avslutat: null, datum: null,
        planerat: null, omgangar: [{ id: 'o1', poang: { a: 777, b: 3 } }], utkast: { a: 888 }, lage: 'mata', visas: false },
    ],
  };
}

test('en säkerhetskopia går att läsa in igen utan att något ändras', () => {
  const data = exempel();
  assert.deepEqual(L.lasKopia(L.skapaKopia(data, new Date())), data);
});

test('kopian visar inte poängen i ett pågående spel', () => {
  // Fast tid, annars kan klockslaget råka innehålla siffrorna vi letar efter.
  const text = L.skapaKopia(exempel(), new Date('2026-01-02T20:00:00.000Z'));
  assert.ok(!text.includes('777') && !text.includes('888'));
});

test('fel filer stoppas', () => {
  assert.throws(() => L.lasKopia('hej'));
  assert.throws(() => L.lasKopia('{"app":"annan"}'));
  assert.throws(() => L.lasKopia('null'));
});

test('trasiga uppgifter stoppas', () => {
  const utanPoang = exempel();
  delete utanPoang.spel[0].omgangar[0].poang.b;
  assert.throws(() => L.kontrollera(utanPoang));

  const okandSpelare = exempel();
  okandSpelare.spelare.pop();
  assert.throws(() => L.kontrollera(okandSpelare));

  assert.doesNotThrow(() => L.kontrollera(L.tomData()));
});

test('uppgifter från etapp 1 följer med och får de nya fälten', () => {
  const gammal = exempel();
  gammal.version = 1;
  gammal.spel.forEach((g) => { delete g.go; delete g.anteckning; delete g.totaler; delete g.antalOmgangar; });
  assert.deepEqual(L.kontrollera(gammal), exempel());
  assert.deepEqual(L.lasKopia(L.skapaKopia(gammal, new Date())), exempel());
});

test('ett loggat spel med bara totalen godkänns', () => {
  const data = exempel();
  Object.assign(data.spel[0], { typ: 'loggat', omgangar: [], totaler: { a: 120, b: -3 }, antalOmgangar: null });
  assert.doesNotThrow(() => L.kontrollera(data));
  delete data.spel[0].totaler.b;
  assert.throws(() => L.kontrollera(data));
});
