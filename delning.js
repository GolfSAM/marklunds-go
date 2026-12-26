/* Delning mellan mobiler: vad som ska skickas och hur ändringar slås ihop.
   Inget här rör skärmen eller nätet. Testas i tester/delning.test.js

   Varje spelare och varje spel är ett eget dokument, 's:<id>' eller 'g:<id>'.
   bas = så som dokumenten såg ut senast mobilen hade kontakt:
         { dokumentId: { rev, data } }. Skillnaden mot bas är det som ska skickas.
   Ett borttaget dokument ligger kvar som { borta: true }, så att alla mobiler får veta det. */
(function (rot) {
  'use strict';

  // Adressen och den öppna nyckeln får synas. Familjekoden får ALDRIG stå i koden.
  const ADRESS = 'https://yafkxfuveudkccjkkcto.supabase.co';
  const NYCKEL = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlhZmt4ZnV2ZXVka2NjamtrY3RvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYxMjgxNzMsImV4cCI6MjA5MTcwNDE3M30.yR26rgUwAouA9LV6MuXncOTsIiQvrhhe06o4vqK3pA0';

  const VERSION = 2; // höjs när formen i lagring.js ändras
  const arObjekt = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

  /** Text som blir likadan oavsett i vilken ordning fälten ligger. */
  function text(x) {
    if (Array.isArray(x)) return '[' + x.map(text).join(',') + ']';
    if (arObjekt(x)) {
      return '{' + Object.keys(x).filter((k) => x[k] !== undefined).sort()
        .map((k) => JSON.stringify(k) + ':' + text(x[k])).join(',') + '}';
    }
    return x === undefined ? 'undefined' : JSON.stringify(x);
  }
  const lika = (a, b) => text(a) === text(b);
  const kopia = (x) => JSON.parse(JSON.stringify(x));

  /** Alla dokument på mobilen. Om ställningen är framme delas inte, det gäller bara den egna skärmen. */
  function dokument(data) {
    const ut = {};
    data.spelare.forEach((s) => { ut['s:' + s.id] = kopia({ ...s, v: VERSION }); });
    data.spel.forEach(({ visas, ...g }) => { ut['g:' + g.id] = kopia({ ...g, v: VERSION }); });
    return ut;
  }

  /** Det som har ändrats på mobilen sedan senaste kontakten. Spelare skickas först. */
  function andringar(data, bas) {
    const har = dokument(data);
    const ut = [];
    Object.entries(har).forEach(([id, d]) => {
      if (!bas[id] || !lika(bas[id].data, d)) ut.push({ id, rev: bas[id] ? bas[id].rev : 0, data: d });
    });
    Object.entries(bas).forEach(([id, b]) => {
      if (!har[id] && !b.data.borta) ut.push({ id, rev: b.rev, data: { borta: true, v: VERSION } });
    });
    return ut.sort((a, b) => (a.id[0] === b.id[0] ? 0 : a.id[0] === 's' ? -1 : 1));
  }

  /** Slår ihop två ändringar av samma sak. Har båda ändrat samma värde gäller den egna mobilens. */
  function slaIhop(bas, min, deras) {
    if (lika(min, deras) || lika(deras, bas)) return min;
    if (lika(min, bas)) return deras;
    if (!arObjekt(min) || !arObjekt(deras)) return min;
    const ut = {};
    new Set([...Object.keys(deras), ...Object.keys(min)]).forEach((k) => {
      const v = slaIhop(arObjekt(bas) ? bas[k] : undefined, min[k], deras[k]);
      if (v !== undefined) ut[k] = v;
    });
    return ut;
  }

  /** Som slaIhop, men förstår omgångar och avslutade spel. */
  function slaIhopSpel(bas, min, deras) {
    const perId = (g) => Object.fromEntries(((g && g.omgangar) || []).map((o) => [o.id, o]));
    const ut = slaIhop({ ...bas, omgangar: null }, { ...min, omgangar: null }, { ...deras, omgangar: null });
    const omg = slaIhop(perId(bas), perId(min), perId(deras));
    const ordning = [...new Set([...deras.omgangar, ...min.omgangar].map((o) => o.id))];
    ut.omgangar = ordning.map((id) => omg[id]).filter(Boolean);

    // Det halvfärdiga hör till en viss omgång. Den som har kommit längst bestämmer.
    if (min.omgangar.length !== deras.omgangar.length) {
      const langst = min.omgangar.length > deras.omgangar.length ? min : deras;
      ut.utkast = langst.utkast;
      ut.lage = langst.lage;
    }
    if (min.status === 'avslutat' || deras.status === 'avslutat') {
      const klart = deras.status === 'avslutat' ? deras : min;
      ut.status = 'avslutat';
      if (min.status !== deras.status) { ut.avslutat = klart.avslutat; ut.datum = klart.datum; }
      ut.utkast = {};
      ut.lage = 'mellan';
    }
    return ut;
  }

  /** Lägger in svaret från databasen. Svarar med nya data och ny bas, och ändrar inget själv.
      skickade = { dokumentId: data } för det som databasen sparade nu. */
  function taEmot(data, bas, inkommet, skickade) {
    const har = dokument(data);
    const nyBas = { ...bas };
    const visas = Object.fromEntries(data.spel.map((g) => [g.id, g.visas]));

    inkommet.forEach(({ id, rev, data: deras }) => {
      if (deras.v > VERSION) throw new Error('NY_VERSION');
      const b = Object.hasOwn(skickade, id) ? skickade[id] : bas[id] && bas[id].data;
      nyBas[id] = { rev, data: deras };
      if (deras.borta) {
        // Nyss borttaget av någon annan. Det gäller även om vi har ändrat i det.
        if (!Object.hasOwn(skickade, id) || !har[id] || lika(har[id], b)) delete har[id];
      } else if (!har[id]) {
        const jagTogBort = b && !b.borta;
        if (!jagTogBort) har[id] = deras;
      } else {
        har[id] = id[0] === 'g' ? slaIhopSpel(b && !b.borta ? b : null, har[id], deras) : slaIhop(b, har[id], deras);
      }
    });

    // Behåll ordningen på mobilen och lägg nya sist.
    const lista = (typ, gamla) => {
      const ids = new Set([...gamla.map((x) => typ + x.id), ...Object.keys(har).filter((id) => id.startsWith(typ))]);
      return [...ids].filter((id) => har[id]).map((id) => { const { v, ...d } = kopia(har[id]); return d; });
    };
    const spel = lista('g:', data.spel).map((g) => {
      const forut = data.spel.find((x) => x.id === g.id);
      const samma = forut && forut.omgangar.length === g.omgangar.length && forut.lage === g.lage && g.status === 'pagaende';
      return { ...g, visas: Boolean(samma && visas[g.id]) };
    });
    return { data: { version: data.version, spelare: lista('s:', data.spelare), spel }, bas: nyBas };
  }

  /** Lägger mobilens egna spel till familjens när man går med.
      Spelare med samma namn blir samma person. Finns ett spel redan gäller familjens. */
  function laggTillEgna(egna, familj) {
    const namn = (s) => s.namn.trim().toLocaleLowerCase('sv');
    const karta = {};
    const tagna = new Set();
    const spelare = familj.spelare.slice();
    const para = (s, f) => { karta[s.id] = f.id; tagna.add(f.id); };
    egna.spelare.forEach((s) => { const f = familj.spelare.find((x) => x.id === s.id); if (f) para(s, f); });
    egna.spelare.filter((s) => !karta[s.id]).forEach((s) => {
      const lediga = familj.spelare.filter((x) => namn(x) === namn(s) && !tagna.has(x.id));
      const f = lediga.find((x) => !x.borttagen) || lediga[0];
      if (f) para(s, f);
      else { karta[s.id] = s.id; spelare.push(s); }
    });
    const byt = (o) => o && Object.fromEntries(Object.entries(o).map(([id, p]) => [karta[id] || id, p]));
    const spel = familj.spel.concat(egna.spel.filter((g) => !familj.spel.some((x) => x.id === g.id)).map((g) => ({
      ...g,
      spelare: g.spelare.map((id) => karta[id]),
      utkast: byt(g.utkast),
      totaler: byt(g.totaler),
      omgangar: g.omgangar.map((o) => ({ ...o, poang: byt(o.poang) })),
    })));
    return { ...familj, spelare, spel };
  }

  /** Plockar ut koden ur en inbjudningslänk eller en inklistrad kod. */
  function tolkaKod(inmatat) {
    const m = String(inmatat).trim().match(/(?:^|\/)([a-f0-9]{32})\/?$/i);
    return m ? m[1].toLowerCase() : null;
  }

  const api = { ADRESS, NYCKEL, VERSION, dokument, andringar, taEmot, laggTillEgna, tolkaKod };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else rot.Delning = api;
})(typeof self !== 'undefined' ? self : this);
