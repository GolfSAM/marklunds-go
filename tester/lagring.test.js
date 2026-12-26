const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../lagring.js');

function exempel() {
  const gemensamt = { typ: 'fysiskt', startat: '2026-01-02T18:00:00.000Z', spelare: ['a', 'b'] };
  return {
    version: 1,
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
