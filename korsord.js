/* Regler och räkning för spel i mobilen: brickor, hög, korsord och GO.
   Inget här rör skärmen eller sparar något. Testas i tester/korsord.test.js

   En bricka är { id, b: bokstav, p: poäng }.
   lagda = { brick-id: [rad, kolumn] }. Rader och kolumner får vara negativa.
   omgang = {
     version: 1,
     antal: hur många som spelar (alla tar en bricka vid varje GO),
     hog: [bricka],            // ligger kvar i högen, första dras först
     brickor: { id: bricka },  // spelarens egna, både på handen och på bordet
     hand: [id],
     lagda, slut: true/false
   }
   Varje omgång bär med sig brickornas poäng, så att ett sparat spel behåller sina värden. */
(function (rot) {
  'use strict';

  const START = 7;
  const STANDARD = [
    [1, 'A9 R9 E8 S8 D7 L7 N7 T7 I6'], [2, 'O5 G4'], [3, 'H3 K3 M3 P3 U3'],
    [4, 'B2 F2 V2 Å2 Ä2 Ö2'], [8, 'C2 Y2 J1'], [10, 'Q1 X1 Z1'],
  ].flatMap(([poang, rad]) => rad.split(' ').map((x) => ({ bokstav: x[0], antal: Number(x.slice(1)), poang })));

  function nyHog(tabell = STANDARD, slump = Math.random) {
    const hog = tabell.flatMap((t) => Array.from({ length: t.antal }, () => ({ b: t.bokstav, p: t.poang })))
      .map((t, i) => ({ id: 'b' + i, ...t }));
    for (let i = hog.length - 1; i > 0; i--) {
      const j = Math.floor(slump() * (i + 1));
      [hog[i], hog[j]] = [hog[j], hog[i]];
    }
    return hog;
  }

  /** Omgången för en spelare. De andras brickor tas också ur högen. */
  function nyOmgang(antal, hog = nyHog()) {
    const mina = hog.slice(0, START);
    return {
      version: 1, antal, hog: hog.slice(START * antal),
      brickor: Object.fromEntries(mina.map((x) => [x.id, x])),
      hand: mina.map((x) => x.id), lagda: {}, slut: false,
    };
  }

  const nyckel = (r, k) => r + ',' + k;
  const rutor = (lagda) => new Map(Object.entries(lagda).map(([id, [r, k]]) => [nyckel(r, k), id]));

  /** Alla ord: minst två brickor i följd, vågrätt eller lodrätt. */
  function hittaOrd(lagda) {
    const pa = rutor(lagda);
    const ord = [];
    [['vagratt', 0, 1], ['lodratt', 1, 0]].forEach(([riktning, dr, dk]) => {
      Object.values(lagda).forEach(([r, k]) => {
        if (pa.has(nyckel(r - dr, k - dk))) return; // börjar inte här
        const ids = [];
        for (let i = 0; pa.has(nyckel(r + i * dr, k + i * dk)); i++) ids.push(pa.get(nyckel(r + i * dr, k + i * dk)));
        if (ids.length > 1) ord.push({ riktning, ids, start: [r, k] });
      });
    });
    return ord.sort((a, b) => a.start[0] - b.start[0] || a.start[1] - b.start[1]);
  }

  /** Orden som en bricka ingår i, längst först. */
  const ordMed = (lagda, id) => hittaOrd(lagda).filter((o) => o.ids.includes(id)).sort((a, b) => b.ids.length - a.ids.length);

  /** Vågrätt + lodrätt − brickor som inte ingår i något ord. */
  function rakna(omgang) {
    const summa = (ids) => ids.reduce((s, id) => s + omgang.brickor[id].p, 0);
    const ord = hittaOrd(omgang.lagda).map((o) => ({
      ...o, text: o.ids.map((id) => omgang.brickor[id].b).join(''), poang: summa(o.ids),
    }));
    const del = (riktning) => ord.filter((o) => o.riktning === riktning).reduce((s, o) => s + o.poang, 0);
    const iOrd = new Set(ord.flatMap((o) => o.ids));
    const over = Object.keys(omgang.brickor).filter((id) => !iOrd.has(id));
    const vagratt = del('vagratt');
    const lodratt = del('lodratt');
    const minus = summa(over);
    return { vagratt, lodratt, minus, total: vagratt + lodratt - minus, ord, over };
  }

  /** Får man säga GO? hinder = 'hand' | 'isar' | null */
  function kanGo(omgang) {
    if (omgang.slut) return { ok: false, hinder: 'slut' };
    if (omgang.hand.length) return { ok: false, hinder: 'hand' };
    const pa = rutor(omgang.lagda);
    const ko = [Object.values(omgang.lagda)[0]];
    const sedda = new Set(ko.map(([r, k]) => nyckel(r, k)));
    while (ko.length) {
      const [r, k] = ko.pop();
      [[r + 1, k], [r - 1, k], [r, k + 1], [r, k - 1]].forEach(([r2, k2]) => {
        const n = nyckel(r2, k2);
        if (pa.has(n) && !sedda.has(n)) { sedda.add(n); ko.push([r2, k2]); }
      });
    }
    return sedda.size === pa.size ? { ok: true, hinder: null } : { ok: false, hinder: 'isar' };
  }

  /** Sista rundan: högen räcker inte till en bricka var. */
  const sistaRundan = (omgang) => omgang.hog.length < omgang.antal;

  /** Alla tar en ny bricka. Den nya hamnar sist på handen. */
  function dela(omgang) {
    const ny = omgang.hog[0];
    return {
      ...omgang, hog: omgang.hog.slice(omgang.antal),
      brickor: { ...omgang.brickor, [ny.id]: ny }, hand: [...omgang.hand, ny.id],
    };
  }

  /** GO: alla tar en ny bricka, eller så är omgången slut. */
  function go(omgang) {
    if (!kanGo(omgang).ok) return omgang;
    return sistaRundan(omgang) ? { ...omgang, slut: true } : dela(omgang);
  }

  /** Kan inte, när man är ensam: en ny bricka direkt. Oförändrat om man kan säga GO eller om högen är slut. */
  const kanInte = (omgang) => (omgang.slut || kanGo(omgang).ok || sistaRundan(omgang) ? omgang : dela(omgang));

  /** Lägger eller flyttar brickor så att ankaret hamnar på rutan. null om det är upptaget. */
  function lagg(omgang, ids, ankare, [r, k]) {
    const fran = omgang.lagda[ankare] || [0, 0];
    const kvar = Object.fromEntries(Object.entries(omgang.lagda).filter(([id]) => !ids.includes(id)));
    const pa = rutor(kvar);
    const nya = ids.map((id) => {
      const [r0, k0] = omgang.lagda[id] || fran;
      return [id, [r + r0 - fran[0], k + k0 - fran[1]]];
    });
    if (nya.some(([, [r2, k2]]) => pa.has(nyckel(r2, k2)))) return null;
    return { ...omgang, lagda: { ...kvar, ...Object.fromEntries(nya) }, hand: omgang.hand.filter((id) => !ids.includes(id)) };
  }

  function taTillbaka(omgang, ids) {
    const bort = ids.filter((id) => omgang.lagda[id]);
    return {
      ...omgang, hand: [...omgang.hand, ...bort],
      lagda: Object.fromEntries(Object.entries(omgang.lagda).filter(([id]) => !bort.includes(id))),
    };
  }

  /** Är det sparade helt? Annars ska det inte öppnas. */
  function hel(o) {
    try {
      const mina = Object.keys(o.brickor);
      const pa = Object.keys(o.lagda);
      const alla = [...o.hand, ...pa];
      const ok = (x) => typeof x.id === 'string' && typeof x.b === 'string' && Number.isInteger(x.p);
      return o.version === 1 && Number.isInteger(o.antal) && o.antal > 0 && typeof o.slut === 'boolean'
        && o.hog.every(ok) && mina.length > 0 && mina.every((id) => ok(o.brickor[id]) && o.brickor[id].id === id)
        && alla.length === mina.length && new Set(alla).size === mina.length && alla.every((id) => o.brickor[id])
        && Object.values(o.lagda).every((x) => x.length === 2 && x.every(Number.isInteger)) && rutor(o.lagda).size === pa.length;
    } catch (e) { return false; }
  }

  const api = { STANDARD, START, nyHog, nyOmgang, hittaOrd, ordMed, rakna, kanGo, sistaRundan, go, kanInte, lagg, taTillbaka, hel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else rot.Korsord = api;
})(typeof self !== 'undefined' ? self : this);
