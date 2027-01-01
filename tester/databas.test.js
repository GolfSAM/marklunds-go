/* Provar supabase/marklunds-go.sql i en riktig Postgres på datorn. Rör aldrig Supabase.
   Kräver paketet @electric-sql/pglite. Saknas det hoppas testerna över. Så här kör man dem:
   installera paketet i en annan mapp och kör NODE_PATH=<mappen>/node_modules node --test */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let PGlite;
try { ({ PGlite } = require('@electric-sql/pglite')); } catch (e) { /* hoppas över */ }
const oppna = [];
const prova = (namn, kor) => test(namn, { skip: !PGlite && 'pglite saknas' }, kor);
test.after(() => Promise.all(oppna.map((db) => db.close())));
const SQL = fs.readFileSync(path.join(__dirname, '../supabase/marklunds-go.sql'), 'utf8');
const M1 = 'mobil-nummer-ett-1';
const M2 = 'mobil-nummer-tva-2';

async function databas() {
  const db = new PGlite();
  oppna.push(db);
  await db.exec('create role anon; create role authenticated;');
  await db.exec(SQL);
  const kod = (await db.query('select kod from marklunds_go.familj')).rows[0].kod;
  await db.exec('set role anon');
  const fraga = async (sql, v) => Object.values((await db.query(sql, v)).rows[0])[0];
  return {
    db, kod,
    bjudIn: (k = kod) => fraga('select public.marklunds_go_bjud_in($1)', [k]),
    lage: (lank) => fraga('select public.marklunds_go_inbjudan_lage($1, $2)', [kod, lank]),
    gaMed: (x, mobil = M1) => fraga('select public.marklunds_go_ga_med($1, $2)', [x, mobil]),
    somAgare: async (sql) => { await db.exec('reset role'); await db.exec(sql); await db.exec('set role anon'); },
  };
}
const fel = (...koder) => Array.from({ length: 1000 }, (_, i) => String(i).padStart(6, '0')).filter((x) => !koder.includes(x));

prova('siffrorna och länken ger familjekoden, men bara till en mobil', async () => {
  const d = await databas();
  const a = await d.bjudIn();
  assert.match(a.siffror, /^\d{6}$/);
  assert.match(a.lank, /^[a-f0-9]{32}$/);
  assert.ok(!JSON.stringify(a).includes(d.kod), 'inbjudan innehåller inte familjekoden');
  assert.equal(await d.lage(a.lank), 'VANTAR');
  assert.deepEqual(await d.gaMed(a.siffror), { kod: d.kod });
  assert.equal(await d.lage(a.lank), 'ANVAND');
  assert.deepEqual(await d.gaMed(a.siffror), { kod: d.kod }, 'samma mobil får försöka igen');
  assert.deepEqual(await d.gaMed(a.siffror, M2), { fel: 'ANVAND' });
  assert.deepEqual(await d.gaMed(a.lank, M2), { fel: 'ANVAND' }, 'länken hör till samma inbjudan');
  const b = await d.bjudIn();
  assert.deepEqual(await d.gaMed(b.lank, M2), { kod: d.kod });
});

prova('inbjudan går ut', async () => {
  const d = await databas();
  const a = await d.bjudIn();
  await d.somAgare("update marklunds_go.inbjudan set gar_ut = gar_ut - interval '9 minutes 50 seconds'");
  assert.equal(await d.lage(a.lank), 'VANTAR');
  await d.somAgare("update marklunds_go.inbjudan set gar_ut = gar_ut - interval '11 seconds'");
  assert.equal(await d.lage(a.lank), 'UTGANGEN');
  assert.deepEqual(await d.gaMed(a.siffror), { fel: 'UTGANGEN' });
  assert.deepEqual(await d.gaMed(a.lank), { fel: 'UTGANGEN' });
});

prova('fem fel spärrar siffrorna, och försöken räknas även fast svaret är ett fel', async () => {
  const d = await databas();
  const a = await d.bjudIn();
  const gissa = fel(a.siffror);
  for (let i = 0; i < 4; i += 1) assert.deepEqual(await d.gaMed(gissa[i]), { fel: 'FEL_INBJUDAN' });
  assert.deepEqual(await d.gaMed(gissa[4]), { fel: 'FOR_MANGA' });
  assert.equal(await d.lage(a.lank), 'SPARRAD');
  assert.deepEqual(await d.gaMed(a.siffror), { fel: 'FOR_MANGA' }, 'rätt siffror hjälper inte längre');
  assert.deepEqual(await d.gaMed(a.lank), { kod: d.kod }, 'länken går inte att gissa och gäller fortfarande');
  const b = await d.bjudIn();
  assert.deepEqual(await d.gaMed(b.siffror, M2), { kod: d.kod }, 'en ny kod fungerar');
});

prova('fyra fel och sedan rätt fungerar', async () => {
  const d = await databas();
  const a = await d.bjudIn();
  for (const x of fel(a.siffror).slice(0, 4)) await d.gaMed(x);
  assert.deepEqual(await d.gaMed(a.siffror), { kod: d.kod });
});

prova('appen kommer inte åt tabellerna eller det inre', async () => {
  const d = await databas();
  await d.bjudIn();
  for (const sql of ['select * from marklunds_go.inbjudan', 'select * from marklunds_go.familj', 'select marklunds_go.ny_inbjudan(1)']) {
    await assert.rejects(d.db.query(sql), /permission denied/);
  }
  await assert.rejects(d.bjudIn('fel'), /FEL_KOD/);
  for (const x of ['', null, 'hej', d.kod, "' or 1=1 --"]) assert.deepEqual(await d.gaMed(x), { fel: 'FEL_INBJUDAN' });
  assert.deepEqual(await d.gaMed((await d.bjudIn()).siffror, 'kort'), { fel: 'FEL_INBJUDAN' });
});

prova('filen går att köra igen utan att något ändras, och delningen fungerar som förut', async () => {
  const d = await databas();
  const synk = async (sedan, dok) => (await d.db.query('select public.marklunds_go_synk($1, $2, $3) as s', [d.kod, sedan, JSON.stringify(dok)])).rows[0].s;
  await synk(0, [{ id: 's:a', rev: 0, data: { id: 'a', namn: 'Test' } }]);
  const a = await d.bjudIn();
  await d.somAgare(SQL);
  const svar = await synk(0, []);
  assert.equal(svar.dokument[0].data.namn, 'Test');
  assert.deepEqual(await d.gaMed(a.siffror), { kod: d.kod });
});
