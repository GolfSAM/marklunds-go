/* All räkning i Marklunds GO. Inget här rör skärmen eller sparar något.
   Testas i tester/rakna.test.js */
(function (rot) {
  'use strict';

  const MIN_SPELARE = 2;
  const MAX_SPELARE = 8;

  function summa(tal) {
    return tal.reduce((a, b) => a + b, 0);
  }

  /** Alla sparade poäng för en spelare i ett spel, i omgångsordning. */
  function poangFor(spel, spelarId) {
    return spel.omgangar.map((o) => o.poang[spelarId]);
  }

  /** Ställningen, bäst först. Lika poäng ger samma plats (1, 1, 3). */
  function stallning(spel) {
    const rader = spel.spelare.map((id) => ({ id, total: summa(poangFor(spel, id)) }));
    rader.sort((a, b) => b.total - a.total);
    rader.forEach((r) => {
      r.plats = 1 + rader.filter((x) => x.total > r.total).length;
    });
    return rader;
  }

  /** Id för den eller dem som vann. Flera vid lika. */
  function vinnare(spel) {
    if (!spel.omgangar.length) return [];
    return stallning(spel).filter((r) => r.plats === 1).map((r) => r.id);
  }

  /** Grupper från sista plats till vinnaren, för slutvisningen. */
  function franSistTillForst(spel) {
    const grupper = [];
    stallning(spel).forEach((r) => {
      const sista = grupper[grupper.length - 1];
      if (sista && sista.plats === r.plats) sista.rader.push(r);
      else grupper.push({ plats: r.plats, rader: [r] });
    });
    return grupper.reverse();
  }

  /** Hur många spelare som har fått poäng i omgången som pågår. */
  function antalKlara(spel) {
    return spel.spelare.filter((id) => Number.isInteger(spel.utkast[id])).length;
  }

  function allaKlara(spel) {
    return antalKlara(spel) === spel.spelare.length;
  }

  /** Nästa spelare som saknar poäng, räknat från den som nyss skrevs in. */
  function nastaUtanPoang(spel, efterId) {
    const start = spel.spelare.indexOf(efterId) + 1;
    const ordning = spel.spelare.slice(start).concat(spel.spelare.slice(0, start));
    return ordning.find((id) => !Number.isInteger(spel.utkast[id])) || null;
  }

  const api = {
    MIN_SPELARE, MAX_SPELARE, summa, poangFor, stallning, vinnare,
    franSistTillForst, antalKlara, allaKlara, nastaUtanPoang,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else rot.Rakna = api;
})(typeof self !== 'undefined' ? self : this);
