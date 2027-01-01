const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../delning.js');
const L = require('../lagring.js');

const kopia = (x) => JSON.parse(JSON.stringify(x));

/** Samma regler som databasfunktionen i supabase/marklunds-go.sql. */
function databas() {
  const docs = new Map();
  let rev = 0;
  return (sedan, in_) => {
    const sparade = [];
    in_.forEach((d) => {
      const nu = docs.get(d.id);
      if ((nu ? nu.rev : 0) === d.rev) { docs.set(d.id, { id: d.id, data: kopia(d.data), rev: ++rev }); sparade.push(d.id); }
    });
    const ids = in_.map((d) => d.id);
    return kopia({ dokument: [...docs.values()].filter((d) => d.rev > sedan || ids.includes(d.id)), sparade, rev });
  };
}
function mobil(db, data = L.tomData()) {
  const m = { data: kopia(data), bas: {}, rev: 0 };
  m.synk = () => {
    for (let i = 0; i < 5; i += 1) {
      const ut = D.andringar(m.data, m.bas);
      if (i && !ut.length) return m;
      const svar = db(m.rev, ut);
      const skickade = Object.fromEntries(ut.filter((d) => svar.sparade.includes(d.id)).map((d) => [d.id, d.data]));
      const ny = D.taEmot(m.data, m.bas, svar.dokument, skickade);
      L.kontrollera(ny.data);
      Object.assign(m, ny, { rev: svar.rev });
    }
    throw new Error('blir aldrig klar');
  };
  return m;
}
const spel = (mer = {}) => ({
  id: 'g1', typ: 'fysiskt', status: 'pagaende', startat: '2026-01-01T10:00:00.000Z', avslutat: null, datum: null,
  planerat: null, spelare: ['a', 'b'], omgangar: [], utkast: {}, lage: 'mata', visas: false,
  go: 0, anteckning: '', totaler: null, antalOmgangar: null, ...mer,
});
const start = () => ({ version: 2, spelare: [{ id: 'a', namn: 'Åsa', borttagen: false }, { id: 'b', namn: 'Bo', borttagen: false }], spel: [spel()] });
function tva() {
  const db = databas();
  const x = mobil(db, start()).synk();
  const y = mobil(db).synk();
  return [x, y];
}
const lika = (x, y) => assert.deepEqual(D.dokument(x.data), D.dokument(y.data));

test('en ny mobil får allt', () => {
  const [x, y] = tva();
  lika(x, y);
  assert.deepEqual(D.andringar(x.data, x.bas), []);
});

test('fältens ordning räknas inte som en ändring', () => {
  const [x] = tva();
  x.data.spelare[0] = { borttagen: false, namn: 'Åsa', id: 'a' };
  assert.deepEqual(D.andringar(x.data, x.bas), []);
});

test('två mobiler skriver varsin spelares poäng utan nät', () => {
  const [x, y] = tva();
  x.data.spel[0].utkast.a = 10;
  y.data.spel[0].utkast.b = -4;
  x.synk(); y.synk(); x.synk();
  assert.deepEqual(x.data.spel[0].utkast, { a: 10, b: -4 });
  lika(x, y);
});

test('samma omgång sparad på två mobiler blir en omgång', () => {
  const [x, y] = tva();
  [x, y].forEach((m) => Object.assign(m.data.spel[0], { omgangar: [{ id: 'omg-1', poang: { a: 5, b: 6 } }], lage: 'mellan' }));
  x.synk(); y.synk(); x.synk();
  assert.equal(x.data.spel[0].omgangar.length, 1);
  lika(x, y);
});

test('gammalt utkast hamnar inte i nästa omgång', () => {
  const [x, y] = tva();
  y.data.spel[0].utkast = { a: 99 };
  Object.assign(x.data.spel[0], { omgangar: [{ id: 'omg-1', poang: { a: 5, b: 6 } }], utkast: { b: 1 } });
  x.synk(); y.synk(); x.synk();
  assert.deepEqual(x.data.spel[0].utkast, { b: 1 });
  lika(x, y);
});

test('avslutat spel vinner över pågående, och den andras omgång finns kvar', () => {
  const [x, y] = tva();
  const o1 = { id: 'omg-1', poang: { a: 5, b: 6 } };
  x.data.spel[0].omgangar.push(o1); x.data.spel[0].lage = 'mellan'; x.synk(); y.synk();
  Object.assign(x.data.spel[0], { status: 'avslutat', datum: '2026-01-01', avslutat: '2026-01-01T12:00:00.000Z' });
  y.data.spel[0].omgangar.push({ id: 'omg-2', poang: { a: 1, b: 1 } });
  x.synk(); y.synk(); x.synk();
  assert.equal(y.data.spel[0].status, 'avslutat');
  assert.equal(y.data.spel[0].omgangar.length, 2);
  lika(x, y);
});

test('borttaget spel försvinner överallt, även om någon har ändrat i det', () => {
  const [x, y] = tva();
  x.data.spel = [];
  y.data.spel[0].utkast.a = 3;
  x.synk(); y.synk(); x.synk();
  assert.equal(y.data.spel.length, 0);
  lika(x, y);

  const [p, q] = tva();
  p.data.spel[0].utkast.a = 3;
  q.data.spel = [];
  p.synk(); q.synk(); p.synk();
  assert.equal(p.data.spel.length, 0);
  lika(p, q);
});

test('att visa ställningen gäller bara den egna mobilen', () => {
  const [x, y] = tva();
  Object.assign(x.data.spel[0], { omgangar: [{ id: 'omg-1', poang: { a: 5, b: 6 } }], lage: 'mellan', visas: true });
  x.synk(); y.synk();
  assert.equal(x.data.spel[0].visas, true);
  assert.equal(y.data.spel[0].visas, false);
  y.data.spel[0].lage = 'mata'; y.synk(); x.synk();
  assert.equal(x.data.spel[0].visas, false);
});

test('ändringar som görs medan svaret är på väg försvinner inte', () => {
  const db = databas();
  const m = mobil(db, start());
  const ut = D.andringar(m.data, m.bas);
  const svar = db(0, ut);
  m.data.spel[0].utkast.a = 12;
  const ny = D.taEmot(m.data, m.bas, svar.dokument, Object.fromEntries(ut.map((d) => [d.id, d.data])));
  assert.equal(ny.data.spel[0].utkast.a, 12);
  assert.equal(D.andringar(ny.data, ny.bas).length, 1);
});

test('nyare version av appen stoppar i stället för att förstöra', () => {
  assert.throws(() => D.taEmot(L.tomData(), {}, [{ id: 's:a', rev: 1, data: { v: 99 } }], {}), /NY_VERSION/);
});

test('egna spel läggs till, och samma namn blir samma person', () => {
  const egna = {
    version: 2,
    spelare: [{ id: 'x1', namn: 'åsa ', borttagen: false }, { id: 'x2', namn: 'Cia', borttagen: false }],
    spel: [spel({ id: 'g9', spelare: ['x1', 'x2'], omgangar: [{ id: 'o1', poang: { x1: 7, x2: 8 } }] })],
  };
  const ut = L.kontrollera(D.laggTillEgna(egna, start()));
  assert.deepEqual(ut.spelare.map((s) => s.namn), ['Åsa', 'Bo', 'Cia']);
  assert.deepEqual(ut.spel[1].omgangar[0].poang, { a: 7, x2: 8 });
  assert.deepEqual(ut.spel[1].spelare, ['a', 'x2']);
});

test('det långa i länken känns igen, men inte siffror eller annat', () => {
  assert.equal(D.arLank('0123456789abcdef0123456789abcdef'), true);
  ['123456', '', undefined, 'hej', '0123456789abcdef0123456789abcdef0'].forEach((x) => assert.equal(D.arLank(x), false));
});
