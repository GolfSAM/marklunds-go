/* Hur uppgifterna ser ut, kontrolleras och görs om till en säkerhetskopia.
   Testas i tester/lagring.test.js

   data = {
     version: 2,
     spelare: [{ id, namn, borttagen }],
     spel: [{
       id, typ: 'fysiskt' | 'loggat', status: 'pagaende' | 'avslutat',
       startat, avslutat, datum,        // datum = 'ÅÅÅÅ-MM-DD', sätts när spelet avslutas
       planerat: tal eller null,
       spelare: [spelar-id],
       omgangar: [{ id, poang: { spelarId: heltal } }],
       utkast: { spelarId: heltal },    // omgången som matas in just nu
       lage: 'mata' | 'mellan',
       visas: true/false,               // om ställningen är framme
       go: 0,                           // används inte (rest från en borttagen GO-räknare)
       anteckning: text,
       totaler: { spelarId: heltal } eller null,  // loggat spel där bara totalen är känd
       antalOmgangar: tal eller null    // används bara ihop med totaler
     }]
   }
   Version 1 (etapp 1) saknade de fyra sista fälten. uppgradera() lägger till dem. */
(function (rot) {
  'use strict';

  const VERSION = 2;
  const MARKE = 'marklunds-go';

  function tomData() {
    return { version: VERSION, spelare: [], spel: [] };
  }

  const arObjekt = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  const arId = (x) => typeof x === 'string' && /^[a-z0-9-]{1,60}$/.test(x);
  const arPoang = (x) => Number.isInteger(x) && Math.abs(x) <= 9999;

  const arTotal = (x) => Number.isInteger(x) && Math.abs(x) <= 99999;

  function krav(villkor, text) {
    if (!villkor) throw new Error(text);
  }

  /** Gör om uppgifter från äldre versioner, utan att ändra några poäng. */
  function uppgradera(data) {
    if (!arObjekt(data) || data.version !== 1 || !Array.isArray(data.spel)) return data;
    return {
      ...data,
      version: 2,
      spel: data.spel.map((g) => (arObjekt(g)
        ? { ...g, go: 0, anteckning: '', totaler: null, antalOmgangar: null } : g)),
    };
  }

  /** Uppgraderar vid behov. Kastar ett fel om något är trasigt. Lämnar annars tillbaka data. */
  function kontrollera(inkommet) {
    const data = uppgradera(inkommet);
    krav(arObjekt(data), 'Filen har fel innehåll.');
    krav(data.version === VERSION, 'Filen kommer från en annan version av appen.');
    krav(Array.isArray(data.spelare) && Array.isArray(data.spel), 'Filen är inte hel.');

    const kanda = new Set();
    data.spelare.forEach((s) => {
      krav(arObjekt(s) && arId(s.id) && typeof s.namn === 'string' && s.namn.trim(), 'En spelare i filen är trasig.');
      krav(!kanda.has(s.id), 'Samma spelare finns två gånger i filen.');
      kanda.add(s.id);
    });

    const spelIds = new Set();
    data.spel.forEach((g) => {
      const fel = 'Ett spel i filen är trasigt.';
      krav(arObjekt(g) && arId(g.id) && !spelIds.has(g.id), fel);
      spelIds.add(g.id);
      krav(g.status === 'pagaende' || g.status === 'avslutat', fel);
      krav(Number.isFinite(Date.parse(g.startat)), fel);
      krav(g.planerat === null || (Number.isInteger(g.planerat) && g.planerat > 0), fel);
      krav(Array.isArray(g.spelare) && g.spelare.length > 0 && g.spelare.every((id) => kanda.has(id)), fel);
      krav(new Set(g.spelare).size === g.spelare.length, fel);
      krav(Array.isArray(g.omgangar) && arObjekt(g.utkast), fel);
      const omgIds = new Set();
      g.omgangar.forEach((o) => {
        krav(arObjekt(o) && arId(o.id) && !omgIds.has(o.id) && arObjekt(o.poang), fel);
        omgIds.add(o.id);
        krav(g.spelare.every((id) => arPoang(o.poang[id])), fel);
      });
      krav(Object.values(g.utkast).every(arPoang), fel);
      krav(Number.isInteger(g.go) && g.go >= 0, fel);
      krav(typeof g.anteckning === 'string', fel);
      krav(g.antalOmgangar === null || (Number.isInteger(g.antalOmgangar) && g.antalOmgangar > 0), fel);
      if (g.totaler !== null) {
        krav(arObjekt(g.totaler) && g.spelare.every((id) => arTotal(g.totaler[id])), fel);
        krav(g.status === 'avslutat' && g.omgangar.length === 0, fel);
      }
      if (g.status === 'avslutat') {
        krav(/^\d{4}-\d{2}-\d{2}$/.test(g.datum) && Number.isFinite(Date.parse(g.datum)), fel);
        krav(g.omgangar.length > 0 || g.totaler !== null, fel);
      } else {
        krav(g.lage === 'mata' || g.lage === 'mellan', fel);
      }
    });
    return data;
  }

  function koda(text) {
    let s = '';
    new TextEncoder().encode(text).forEach((b) => { s += String.fromCharCode(b); });
    return btoa(s);
  }

  function avkoda(kod) {
    return new TextDecoder().decode(Uint8Array.from(atob(kod), (c) => c.charCodeAt(0)));
  }

  /** Pågående spel kodas, så att ingen råkar se poängen om filen öppnas. */
  function skapaKopia(data, nu) {
    return JSON.stringify({
      app: MARKE,
      version: data.version,
      sparad: nu.toISOString(),
      spelare: data.spelare,
      avslutadeSpel: data.spel.filter((g) => g.status === 'avslutat'),
      pagaendeSpelDolda: koda(JSON.stringify(data.spel.filter((g) => g.status !== 'avslutat'))),
    }, null, 2);
  }

  function lasKopia(text) {
    let fil;
    try { fil = JSON.parse(text); } catch (e) { throw new Error('Det här är ingen säkerhetskopia.'); }
    krav(arObjekt(fil) && fil.app === MARKE, 'Det här är ingen säkerhetskopia från Marklunds GO.');
    let pagaende;
    try { pagaende = JSON.parse(avkoda(fil.pagaendeSpelDolda)); } catch (e) { throw new Error('Filen är inte hel.'); }
    krav(Array.isArray(fil.avslutadeSpel) && Array.isArray(pagaende), 'Filen är inte hel.');
    return kontrollera({
      version: fil.version,
      spelare: fil.spelare,
      spel: fil.avslutadeSpel.concat(pagaende),
    });
  }

  const api = { VERSION, tomData, kontrollera, skapaKopia, lasKopia };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else rot.Lagring = api;
})(typeof self !== 'undefined' ? self : this);
