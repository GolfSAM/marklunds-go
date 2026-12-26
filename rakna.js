/* All räkning i Marklunds GO. Inget här rör skärmen eller sparar något.
   Testas i tester/rakna.test.js */
(function (rot) {
  'use strict';

  const MIN_SPELARE = 2;
  const MAX_SPELARE = 8;
  const ANTAL_BRICKOR = 112;
  const BRICKOR_VID_START = 7;

  function summa(tal) {
    return tal.reduce((a, b) => a + b, 0);
  }

  /** Alla sparade poäng för en spelare i ett spel, i omgångsordning. */
  function poangFor(spel, spelarId) {
    return spel.omgangar.map((o) => o.poang[spelarId]);
  }

  /** Spelarens sammanlagda poäng. Loggade spel kan ha bara en total. */
  function totalFor(spel, spelarId) {
    return spel.totaler ? spel.totaler[spelarId] : summa(poangFor(spel, spelarId));
  }

  /** Antal omgångar i spelet, eller null om ingen vet. */
  function antalOmgangar(spel) {
    return spel.totaler ? spel.antalOmgangar : spel.omgangar.length;
  }

  /** Ställningen, bäst först. Lika poäng ger samma plats (1, 1, 3). */
  function stallning(spel) {
    const rader = spel.spelare.map((id) => ({ id, total: totalFor(spel, id) }));
    rader.sort((a, b) => b.total - a.total);
    rader.forEach((r) => {
      r.plats = 1 + rader.filter((x) => x.total > r.total).length;
    });
    return rader;
  }

  /** Id för den eller dem som vann. Flera vid lika. */
  function vinnare(spel) {
    if (!spel.omgangar.length && !spel.totaler) return [];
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

  /* ---------- Maratontabell och rekord ---------- */

  const avslutade = (spel) => spel.filter((g) => g.status === 'avslutat');

  /** Åren som det finns avslutade spel från, senaste först. */
  function ar(spel) {
    return [...new Set(avslutade(spel).map((g) => g.datum.slice(0, 4)))].sort().reverse();
  }

  /** En rad per spelare. Pågående spel räknas aldrig. valtAr = '2026' eller null för alla.
      Snittet räknas bara på spel där antalet omgångar är känt. */
  function maraton(spel, valtAr) {
    const rader = new Map();
    avslutade(spel).filter((g) => !valtAr || g.datum.startsWith(valtAr + '-')).forEach((g) => {
      const vann = vinnare(g);
      const antal = antalOmgangar(g);
      g.spelare.forEach((id) => {
        if (!rader.has(id)) {
          rader.set(id, { id, total: 0, spel: 0, omgangar: 0, vinster: 0, snittpoang: 0, bastaOmgang: null, bastaSpel: null });
        }
        const r = rader.get(id);
        const total = totalFor(g, id);
        r.total += total;
        r.spel += 1;
        if (vann.includes(id)) r.vinster += 1;
        if (antal !== null) { r.omgangar += antal; r.snittpoang += total; }
        r.bastaSpel = r.bastaSpel === null ? total : Math.max(r.bastaSpel, total);
        if (!g.totaler) {
          const basta = Math.max(...poangFor(g, id));
          r.bastaOmgang = r.bastaOmgang === null ? basta : Math.max(r.bastaOmgang, basta);
        }
      });
    });
    return [...rader.values()].map(({ snittpoang, ...r }) => ({ ...r, snitt: r.omgangar ? snittpoang / r.omgangar : null }));
  }

  /** Sorterar på 'total', 'vinster' eller 'snitt'. Den som saknar snitt hamnar sist, utan plats. */
  function sorteraMaraton(rader, falt) {
    const v = (r) => (r[falt] === null ? -Infinity : r[falt]);
    return rader.map((r) => ({
      ...r, plats: r[falt] === null ? null : 1 + rader.filter((x) => v(x) > v(r)).length,
    })).sort((a, b) => (v(a) === v(b) ? b.total - a.total : v(b) - v(a)));
  }

  /* ---------- GO-räknare ---------- */

  /** Läget efter ett antal GO. När högen inte räcker till en bricka var är det sista rundan. */
  function goLage(antalSpelare, antalGo) {
    const start = ANTAL_BRICKOR - BRICKOR_VID_START * antalSpelare;
    const utdelningar = Math.floor(start / antalSpelare);
    const delade = Math.min(antalGo, utdelningar);
    return {
      hand: BRICKOR_VID_START + delade,
      hog: start - delade * antalSpelare,
      kvar: utdelningar - delade,
      sista: antalGo === utdelningar,
      slut: antalGo > utdelningar,
    };
  }

  const api = {
    MIN_SPELARE, MAX_SPELARE, summa, poangFor, stallning, vinnare,
    franSistTillForst, antalKlara, allaKlara, nastaUtanPoang,
    totalFor, antalOmgangar, ar, maraton, sorteraMaraton, goLage,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else rot.Rakna = api;
})(typeof self !== 'undefined' ? self : this);
