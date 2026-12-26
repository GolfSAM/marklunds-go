/* Skärmarna i Marklunds GO. Räkningen finns i rakna.js, uppgifternas form i lagring.js. */
(function () {
  'use strict';

  const NYCKEL = 'marklunds-go';
  const NYCKEL_FORE = 'marklunds-go-fore-inlasning';
  const NYCKEL_TRASIG = 'marklunds-go-trasig';
  const BOKSTAVSPOANG = {
    A: 1, R: 1, E: 1, S: 1, D: 1, L: 1, N: 1, T: 1, I: 1, O: 2, G: 2,
    H: 3, K: 3, M: 3, P: 3, U: 3, B: 4, F: 4, V: 4, Å: 4, Ä: 4, Ö: 4,
    C: 8, Y: 8, J: 8, Q: 10, X: 10, Z: 10,
  };

  let tangent = null; // tar emot tangenttryck när knappsatsen är framme
  let nyttSpel = null; // valen på sidan Nytt spel

  /* ---------- Spara och hämta ---------- */

  function hamta() {
    let text = null;
    try {
      text = localStorage.getItem(NYCKEL);
      return text ? Lagring.kontrollera(JSON.parse(text)) : Lagring.tomData();
    } catch (e) {
      // Skriv aldrig över något vi inte kunde läsa.
      try { if (text) localStorage.setItem(NYCKEL_TRASIG, text); } catch (e2) { /* fullt */ }
      setTimeout(() => besked('Det sparade gick inte att läsa. En kopia har lagts undan.'), 0);
      return Lagring.tomData();
    }
  }

  let data = hamta();

  function spara() {
    try {
      localStorage.setItem(NYCKEL, JSON.stringify(data));
      return true;
    } catch (e) {
      fraga({
        rubrik: 'Det gick inte att spara',
        text: 'Mobilen släpper inte igenom det. Stäng inte appen. Gör en säkerhetskopia nu.',
        ja: 'Jag förstår', nej: null,
      });
      return false;
    }
  }

  // Om appen är öppen på två ställen ska de inte skriva över varandra.
  window.addEventListener('storage', (e) => {
    if (e.key === NYCKEL) { data = hamta(); visa(); }
  });

  function nyttId() {
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  /* ---------- Hjälp för att rita ---------- */

  /** Skapar ett element. Text läggs alltid in som text, aldrig som kod. */
  function el(tagg, egenskaper, ...barn) {
    const e = document.createElement(tagg);
    Object.entries(egenskaper || {}).forEach(([k, v]) => {
      if (v === null || v === undefined || v === false) return;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    });
    e.append(...barn.flat(Infinity).filter((b) => b !== null && b !== undefined && b !== false));
    return e;
  }

  const knapp = (text, onclick, klass = '', extra = {}) =>
    el('button', { type: 'button', class: 'knapp ' + klass, onclick, ...extra }, text);
  const lank = (text, href, klass = '') => el('a', { class: 'knapp ' + klass, href }, text);

  function bricka(namn, vand) {
    if (vand) return el('span', { class: 'bricka vand', 'aria-hidden': 'true' }, '✓');
    const b = (Array.from(namn.trim())[0] || '?').toLocaleUpperCase('sv');
    return el('span', { class: 'bricka', 'aria-hidden': 'true' }, b,
      BOKSTAVSPOANG[b] ? el('small', {}, String(BOKSTAVSPOANG[b])) : null);
  }

  const talText = (n) => (n < 0 ? '−' + Math.abs(n) : String(n));
  const spelareMed = (id) => data.spelare.find((s) => s.id === id);
  const namn = (id) => spelareMed(id).namn;
  const spelMed = (id) => data.spel.find((g) => g.id === id);
  const aktiva = () => data.spelare.filter((s) => !s.borttagen);

  function lista(ord) {
    return ord.length < 2 ? ord.join('') : ord.slice(0, -1).join(', ') + ' och ' + ord[ord.length - 1];
  }

  function lokaltDatum(d) {
    const tva = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + tva(d.getMonth() + 1) + '-' + tva(d.getDate());
  }
  const datumText = (d) => d.toLocaleDateString('sv-SE', { day: 'numeric', month: 'long', year: 'numeric' });
  const spelDatum = (g) => datumText(new Date(g.datum + 'T12:00:00'));

  let beskedTid;
  function besked(text) {
    const ruta = document.getElementById('besked');
    ruta.textContent = text;
    ruta.classList.add('syns');
    clearTimeout(beskedTid);
    beskedTid = setTimeout(() => ruta.classList.remove('syns'), 2800);
  }

  /** Visar en fråga. Svarar true för ja och false för nej. */
  function fraga({ rubrik, text, ja, nej = 'Avbryt', fara = false }) {
    return new Promise((svar) => {
      const ruta = el('dialog', { 'aria-labelledby': 'fragerubrik' });
      const stang = (v) => { ruta.close(); ruta.remove(); svar(v); };
      ruta.append(
        el('h2', { id: 'fragerubrik' }, rubrik),
        text ? el('p', {}, text) : '',
        knapp(ja, () => stang(true), fara ? 'fara' : 'stor'),
        nej ? knapp(nej, () => stang(false)) : '',
      );
      ruta.addEventListener('cancel', (e) => { e.preventDefault(); stang(false); });
      document.body.append(ruta);
      ruta.showModal();
    });
  }

  function ga(hash, ersatt) {
    if (location.hash === hash) visa();
    else if (ersatt) location.replace(hash);
    else location.hash = hash;
  }

  function sida(rubrik, tillbaka, ...innehall) {
    return [
      tillbaka ? el('a', { class: 'tillbaka', href: tillbaka }, '‹ Tillbaka') : null,
      el('h1', { tabindex: '-1' }, rubrik),
      ...innehall,
    ];
  }

  /* ---------- Start ---------- */

  function startsida() {
    const pagar = data.spel.filter((g) => g.status === 'pagaende').reverse();
    const klara = data.spel.filter((g) => g.status === 'avslutat').length;
    const menyrad = (text, href, antal) =>
      el('a', { href }, text, el('span', { class: 'svag' }, antal === null ? '›' : antal + ' ›'));
    return [
      el('h1', { class: 'titel', tabindex: '-1', 'aria-label': 'Marklunds GO' },
        el('span', {}, 'Marklunds'), bricka('G'), bricka('O')),
      pagar.length ? el('h2', {}, pagar.length === 1 ? 'Pågående spel' : 'Pågående spel (' + pagar.length + ')') : null,
      el('ul', { class: 'lista' }, pagar.map((g) => el('li', {},
        el('a', { class: 'rad', href: '#/spel/' + g.id },
          el('span', { class: 'mitt' },
            el('strong', {}, lista(g.spelare.map(namn))),
            el('span', { class: 'svag liten' }, 'Startat ' + datumText(new Date(g.startat))),
            el('span', { class: 'svag liten' }, lagesText(g))),
          el('span', { class: 'hoger' }, 'Fortsätt ›'))))),
      lank('Nytt spel', '#/nytt', pagar.length ? '' : 'stor'),
      el('nav', { class: 'meny' },
        menyrad('Spelare', '#/spelare', aktiva().length),
        menyrad('Historik', '#/historik', klara),
        menyrad('Säkerhetskopia', '#/kopia', null)),
    ];
  }

  function lagesText(g) {
    const nr = g.omgangar.length + 1;
    if (g.lage === 'mellan') return 'Omgång ' + g.omgangar.length + ' är sparad';
    return 'Omgång ' + nr + ': ' + Rakna.antalKlara(g) + ' av ' + g.spelare.length + ' har räknat';
  }

  /* ---------- Spelare ---------- */

  /** Lägger till en spelare. Svarar med id, eller null om det inte gick. */
  async function laggTill(text) {
    const nytt = text.trim().replace(/\s+/g, ' ');
    if (!nytt) { besked('Skriv ett namn först.'); return null; }
    const lika = (s) => s.namn.toLocaleLowerCase('sv') === nytt.toLocaleLowerCase('sv');
    if (aktiva().some(lika)) { besked(nytt + ' finns redan.'); return null; }
    const gammal = data.spelare.find((s) => s.borttagen && lika(s));
    if (gammal && await fraga({
      rubrik: 'Är det samma ' + gammal.namn + '?',
      text: gammal.namn + ' har varit med förut och har kanske gamla resultat.',
      ja: 'Ja, samma person', nej: 'Nej, en ny person',
    })) {
      gammal.borttagen = false;
      spara();
      return gammal.id;
    }
    const s = { id: nyttId(), namn: nytt, borttagen: false };
    data.spelare.push(s);
    spara();
    return s.id;
  }

  function namnfalt(efter) {
    const falt = el('input', { id: 'nyttnamn', maxlength: '30', autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done' });
    return el('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        const id = await laggTill(falt.value);
        if (id) { efter(id); visa(); document.getElementById('nyttnamn')?.focus(); }
      },
    },
    el('label', { for: 'nyttnamn' }, 'Lägg till en spelare'),
    el('div', { class: 'bredvid' }, falt, el('button', { class: 'knapp', type: 'submit' }, 'Lägg till')));
  }

  function spelarsida() {
    return sida('Spelare', '#/',
      namnfalt(() => {}),
      aktiva().length ? null : el('p', { class: 'svag' }, 'Inga spelare än. Skriv det första namnet här ovanför.'),
      el('ul', { class: 'lista' }, aktiva().map((s) => el('li', {},
        el('a', { class: 'rad', href: '#/spelare/' + s.id },
          bricka(s.namn), el('strong', { class: 'mitt' }, s.namn), el('span', { class: 'hoger svag' }, 'Ändra ›'))))));
  }

  function spelarandring(id) {
    const s = spelareMed(id);
    if (!s || s.borttagen) return ga('#/spelare', true);
    const falt = el('input', { id: 'bytnamn', value: s.namn, maxlength: '30', autocomplete: 'off' });
    return sida('Ändra ' + s.namn, '#/spelare',
      el('form', {
        onsubmit: (e) => {
          e.preventDefault();
          const nytt = falt.value.trim().replace(/\s+/g, ' ');
          if (!nytt) return besked('Skriv ett namn först.');
          if (aktiva().some((x) => x.id !== id && x.namn.toLocaleLowerCase('sv') === nytt.toLocaleLowerCase('sv'))) {
            return besked(nytt + ' finns redan.');
          }
          s.namn = nytt;
          spara();
          ga('#/spelare', true);
        },
      },
      el('label', { for: 'bytnamn' }, 'Namn'),
      el('p', {}, falt),
      el('button', { class: 'knapp stor', type: 'submit' }, 'Spara namnet')),
      knapp('Ta bort ' + s.namn, async () => {
        if (!await fraga({
          rubrik: 'Ta bort ' + s.namn + '?',
          text: 'Gamla resultat finns kvar. Personen går inte att välja i nya spel.',
          ja: 'Ta bort', fara: true,
        })) return;
        s.borttagen = true;
        spara();
        ga('#/spelare', true);
      }, 'fara'));
  }

  /* ---------- Nytt spel ---------- */

  function nyttspelsida() {
    if (!nyttSpel) {
      const senaste = data.spel[data.spel.length - 1];
      nyttSpel = { valda: new Set(senaste ? senaste.spelare : []), planerat: null };
    }
    const finns = aktiva();
    const valda = finns.filter((s) => nyttSpel.valda.has(s.id)).map((s) => s.id);
    const ok = valda.length >= Rakna.MIN_SPELARE && valda.length <= Rakna.MAX_SPELARE;
    const valj = (n) => () => { nyttSpel.planerat = n; visa(true); };
    return sida('Nytt spel', '#/',
      el('h2', {}, 'Vilka är med?'),
      el('ul', { class: 'lista' }, finns.map((s) => {
        const med = nyttSpel.valda.has(s.id);
        return el('li', {}, el('button', {
          type: 'button', class: 'rad', 'aria-pressed': String(med),
          onclick: () => {
            if (med) nyttSpel.valda.delete(s.id);
            else if (valda.length >= Rakna.MAX_SPELARE) return besked('Högst 8 spelare kan vara med.');
            else nyttSpel.valda.add(s.id);
            visa(true);
          },
        }, bricka(s.namn), el('strong', { class: 'mitt' }, s.namn), el('span', { class: 'kryss', 'aria-hidden': 'true' }, med ? '✓' : '')));
      })),
      namnfalt((id) => { if (valda.length < Rakna.MAX_SPELARE) nyttSpel.valda.add(id); }),
      el('h2', {}, 'Hur många omgångar?'),
      el('p', { class: 'svag liten' }, 'Det är bara en plan. Ni kan sluta tidigare eller spela fler.'),
      el('div', { class: 'val' },
        [4, 5, 6, 7, 8].map((n) => el('button', {
          type: 'button', 'aria-pressed': String(nyttSpel.planerat === n), onclick: valj(n),
        }, String(n))),
        el('button', {
          type: 'button', class: 'bred', 'aria-pressed': String(nyttSpel.planerat === null), onclick: valj(null),
        }, 'Bestäm senare')),
      ok ? null : el('p', { class: 'svag' }, 'Välj minst 2 spelare för att starta.'),
      knapp('Starta spelet', () => {
        const g = {
          id: nyttId(), typ: 'fysiskt', status: 'pagaende',
          startat: new Date().toISOString(), avslutat: null, datum: null,
          planerat: nyttSpel.planerat, spelare: valda,
          omgangar: [], utkast: {}, lage: 'mata', visas: false,
        };
        data.spel.push(g);
        nyttSpel = null;
        spara();
        ga('#/spel/' + g.id, true);
      }, 'stor', { disabled: !ok }));
  }

  /* ---------- Pågående spel ---------- */

  function resultatrader(rader, nya) {
    return rader.map((r) => el('li', {},
      el('div', { class: 'rad' + (r.plats === 1 ? ' etta' : '') + (nya ? ' ny' : '') },
        el('span', { class: 'plats', 'aria-label': 'Plats ' + r.plats }, String(r.plats)),
        el('strong', { class: 'mitt' }, namn(r.id)),
        el('span', { class: 'total' }, talText(r.total)))));
  }

  function spelsida(id) {
    const g = spelMed(id);
    if (!g) return ga('#/', true);
    if (g.status === 'avslutat') return ga('#/historik/' + id, true);
    const nr = g.omgangar.length + (g.lage === 'mata' ? 1 : 0);
    const planKlar = g.lage === 'mellan' && g.planerat !== null && g.omgangar.length >= g.planerat;
    const delar = [];

    if (g.lage === 'mata') {
      const klar = Rakna.allaKlara(g);
      delar.push(
        el('p', { class: 'svag' }, lagesText(g)),
        el('ul', { class: 'lista' }, g.spelare.map((sid) => {
          const har = Number.isInteger(g.utkast[sid]);
          return el('li', {}, el('a', { class: 'rad', href: '#/skriv/' + id + '/' + sid },
            bricka(namn(sid), har), el('strong', { class: 'mitt' }, namn(sid)),
            el('span', { class: 'hoger' + (har ? ' svag' : '') }, har ? 'Klar' : 'Skriv poäng ›')));
        })),
        knapp('Spara omgången', () => {
          if (!Rakna.allaKlara(g)) return;
          g.omgangar.push({ id: nyttId(), poang: g.utkast });
          g.utkast = {};
          g.lage = 'mellan';
          g.visas = false;
          spara();
          visa();
        }, 'stor', { disabled: !klar }),
        klar ? null : el('p', { class: 'svag liten' }, 'Knappen går att trycka på när alla är klara.'));
    } else {
      const nasta = knapp(planKlar ? 'Spela en omgång till' : 'Starta omgång ' + (g.omgangar.length + 1), () => {
        g.lage = 'mata';
        g.visas = false;
        if (g.planerat !== null) g.planerat = Math.max(g.planerat, g.omgangar.length + 1);
        spara();
        visa();
      }, planKlar ? '' : 'stor');
      delar.push(
        el('p', {}, planKlar
          ? 'Ni har spelat alla ' + g.planerat + ' omgångar ni planerade.'
          : 'Alla poäng är sparade' + (g.visas ? '.' : ' och dolda.')),
        planKlar ? knapp('Avsluta spelet', () => avsluta(g), 'stor') : null,
        nasta);
    }

    if (g.omgangar.length) {
      delar.push(g.visas
        ? [
          el('h2', {}, 'Ställningen efter omgång ' + g.omgangar.length),
          el('ul', { class: 'lista resultat' }, resultatrader(Rakna.stallning(g))),
          knapp('Dölj ställningen', () => { g.visas = false; spara(); visa(true); }),
        ]
        : knapp('Visa ställningen', async () => {
          if (!await fraga({
            rubrik: 'Vill alla se ställningen nu?',
            text: 'Då syns allas sammanlagda poäng.',
            ja: 'Ja, visa', nej: 'Nej, vänta',
          })) return;
          g.visas = true;
          spara();
          visa(true);
        }));
      delar.push(lank('Rätta en sparad omgång', '#/ratta/' + id));
    }
    if (!planKlar) {
      delar.push(g.omgangar.length ? knapp('Avsluta spelet', () => avsluta(g)) : null);
    }
    delar.push(knapp('Ta bort spelet', () => taBort(g), 'fara tyst'));

    const av = g.planerat ? ' av ' + Math.max(g.planerat, nr) : '';
    return sida(g.lage === 'mata' ? 'Omgång ' + nr + av : 'Omgång ' + nr + av + ' är sparad', '#/', delar);
  }

  async function avsluta(g) {
    const paborjad = Rakna.antalKlara(g) > 0;
    if (paborjad && Rakna.allaKlara(g)) {
      return fraga({
        rubrik: 'Spara omgången först',
        text: 'Alla poäng är inskrivna men omgången är inte sparad. Tryck på Spara omgången och avsluta sedan.',
        ja: 'Okej', nej: null,
      });
    }
    if (!await fraga({
      rubrik: 'Avsluta spelet?',
      text: (paborjad ? 'Omgång ' + (g.omgangar.length + 1) + ' är inte färdig och räknas inte med. ' : '')
        + 'Sedan visas slutresultatet och spelet hamnar i historiken.',
      ja: 'Avsluta och visa resultatet', nej: 'Fortsätt spela',
    })) return;
    const nu = new Date();
    g.status = 'avslutat';
    g.avslutat = nu.toISOString();
    g.datum = lokaltDatum(nu);
    g.utkast = {};
    g.visas = false;
    g.lage = 'mellan';
    spara();
    ga('#/slut/' + g.id, true);
  }

  async function taBort(g) {
    if (!await fraga({
      rubrik: 'Ta bort spelet?',
      text: 'Alla poäng i spelet försvinner. Det går inte att ångra.',
      ja: 'Ta bort', fara: true,
    })) return;
    data.spel = data.spel.filter((x) => x.id !== g.id);
    spara();
    ga(g.status === 'avslutat' ? '#/historik' : '#/', true);
    besked('Spelet är borttaget.');
  }

  /* ---------- Skriva poäng ---------- */

  function knappsats({ sid, under, tillbaka, varde, knapptext, klar }) {
    let minus = varde < 0;
    let siffror = Number.isInteger(varde) ? String(Math.abs(varde)) : '';
    let orord = true; // första siffran ersätter en gammal poäng

    const ruta = el('div', { role: 'status' });
    const minusknapp = el('button', { type: 'button', class: 'minus', onclick: () => tryck('-') }, '± Minus');
    const klarknapp = knapp(knapptext, () => tryck('Enter'), 'stor');

    function rita() {
      const tom = !siffror && !minus;
      ruta.className = 'siffra' + (tom ? ' tom' : '');
      ruta.textContent = tom ? 'Skriv poängen för omgången' : (minus ? '−' : '') + siffror;
      minusknapp.setAttribute('aria-pressed', String(minus));
      klarknapp.disabled = !siffror;
    }
    function tryck(t) {
      if (/^[0-9]$/.test(t)) {
        if (orord || siffror === '0') siffror = '';
        if (siffror.length < 4) siffror += t;
      } else if (t === '-') minus = !minus;
      else if (t === 'Backspace') {
        if (siffror) siffror = siffror.slice(0, -1);
        else minus = false;
      } else if (t === 'Enter') {
        if (siffror) klar(minus && Number(siffror) ? -Number(siffror) : Number(siffror));
        return;
      } else return;
      orord = false;
      rita();
    }
    tangent = tryck;
    rita();

    const siffra = (n) => el('button', { type: 'button', onclick: () => tryck(String(n)) }, String(n));
    return [
      el('a', { class: 'tillbaka', href: tillbaka }, '‹ Tillbaka'),
      el('div', { class: 'skriv' },
        el('div', { class: 'skrivnamn' }, bricka(namn(sid)),
          el('div', {}, el('h1', { tabindex: '-1' }, namn(sid)), el('div', { class: 'svag liten' }, under))),
        ruta,
        el('div', { class: 'satsen' }, [1, 2, 3, 4, 5, 6, 7, 8, 9].map(siffra), minusknapp, siffra(0),
          el('button', { type: 'button', 'aria-label': 'Sudda', onclick: () => tryck('Backspace') }, '⌫')),
        klarknapp),
    ];
  }

  function skrivsida(id, sid) {
    const g = spelMed(id);
    if (!g || g.status !== 'pagaende' || g.lage !== 'mata' || !g.spelare.includes(sid)) return ga('#/spel/' + id, true);
    const efter = Rakna.nastaUtanPoang({ ...g, utkast: { ...g.utkast, [sid]: 0 } }, sid);
    return knappsats({
      sid,
      under: 'Omgång ' + (g.omgangar.length + 1),
      tillbaka: '#/spel/' + id,
      varde: g.utkast[sid],
      knapptext: efter ? 'Klar, vidare till ' + namn(efter) : 'Klar',
      klar: (p) => {
        g.utkast[sid] = p;
        g.visas = false;
        spara();
        ga(efter ? '#/skriv/' + id + '/' + efter : '#/spel/' + id, true);
      },
    });
  }

  /* ---------- Rätta ---------- */

  function rattasida(id, oid, sid) {
    const g = spelMed(id);
    if (!g) return ga('#/', true);
    const hem = (g.status === 'avslutat' ? '#/historik/' : '#/spel/') + id;
    const nr = g.omgangar.findIndex((o) => o.id === oid);

    if (nr < 0) {
      return sida('Vilken omgång ska rättas?', hem,
        el('ul', { class: 'lista' }, g.omgangar.map((o, i) => el('li', {},
          el('a', { class: 'rad', href: '#/ratta/' + id + '/' + o.id },
            el('strong', { class: 'mitt' }, 'Omgång ' + (i + 1)), el('span', { class: 'hoger' }, '›'))))));
    }
    if (!g.spelare.includes(sid)) {
      return sida('Vems poäng i omgång ' + (nr + 1) + '?', '#/ratta/' + id,
        g.status === 'avslutat' ? null
          : el('p', { class: 'svag' }, 'Bara den du väljer visas. Se till att ingen annan tittar.'),
        el('ul', { class: 'lista' }, g.spelare.map((s) => el('li', {},
          el('a', { class: 'rad', href: '#/ratta/' + id + '/' + oid + '/' + s },
            bricka(namn(s)), el('strong', { class: 'mitt' }, namn(s)), el('span', { class: 'hoger' }, '›'))))));
    }
    return knappsats({
      sid,
      under: 'Rätta omgång ' + (nr + 1),
      tillbaka: '#/ratta/' + id + '/' + oid,
      varde: g.omgangar[nr].poang[sid],
      knapptext: 'Spara ändringen',
      klar: (p) => {
        g.omgangar[nr].poang[sid] = p;
        spara();
        ga(hem, true);
        besked('Ändringen är sparad.');
      },
    });
  }

  /* ---------- Slutresultat och historik ---------- */

  function tabell(g) {
    const total = Object.fromEntries(Rakna.stallning(g).map((r) => [r.id, r.total]));
    return el('div', { class: 'tabellram', tabindex: '0', role: 'region', 'aria-label': 'Poäng per omgång' }, el('table', {},
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Omgång'), g.spelare.map((s) => el('th', { scope: 'col' }, namn(s))))),
      el('tbody', {}, g.omgangar.map((o, i) => el('tr', {},
        el('th', { scope: 'row' }, String(i + 1)), g.spelare.map((s) => el('td', {}, talText(o.poang[s])))))),
      el('tfoot', {}, el('tr', {}, el('th', { scope: 'row' }, 'Totalt'), g.spelare.map((s) => el('td', {}, talText(total[s])))))));
  }

  function vinnartext(g) {
    const v = Rakna.vinnare(g).map(namn);
    return lista(v) + (v.length > 1 ? ' delar på vinsten!' : ' vann!');
  }

  function slutsida(id) {
    const g = spelMed(id);
    if (!g || g.status !== 'avslutat') return ga('#/', true);
    const grupper = Rakna.franSistTillForst(g);
    const listan = el('ul', { class: 'lista resultat', 'aria-live': 'polite' });
    const under = el('div', {});
    const rubrik = el('h1', { tabindex: '-1' }, 'Slutresultatet');
    let visade = 0;

    function ritaKnapp() {
      if (visade === grupper.length) {
        rubrik.textContent = vinnartext(g);
        under.replaceChildren(el('h2', {}, 'Alla omgångar'), tabell(g), lank('Klar', '#/', 'stor'));
        return;
      }
      const nasta = grupper[visade];
      const k = knapp(nasta.plats === 1 ? 'Visa vinnaren' : 'Visa plats ' + nasta.plats, () => {
        listan.prepend(...resultatrader(nasta.rader, true));
        visade += 1;
        ritaKnapp();
      }, 'stor');
      under.replaceChildren(k);
      if (visade) k.focus();
    }
    ritaKnapp();
    return [rubrik, el('p', { class: 'svag' }, 'Från sista plats till vinnaren.'), listan, under];
  }

  function historiksida() {
    const klara = data.spel.filter((g) => g.status === 'avslutat')
      .sort((a, b) => b.datum.localeCompare(a.datum) || String(b.avslutat).localeCompare(String(a.avslutat)));
    return sida('Historik', '#/',
      klara.length ? null : el('p', { class: 'svag' }, 'Inga avslutade spel än. När ni avslutar ett spel hamnar det här.'),
      el('ul', { class: 'lista' }, klara.map((g) => el('li', {},
        el('a', { class: 'rad', href: '#/historik/' + g.id },
          el('span', { class: 'mitt' },
            el('strong', {}, vinnartext(g)),
            el('span', { class: 'svag liten' }, spelDatum(g)),
            el('span', { class: 'svag liten' }, lista(g.spelare.map(namn)))),
          el('span', { class: 'hoger' }, '›'))))));
  }

  function historikspel(id) {
    const g = spelMed(id);
    if (!g || g.status !== 'avslutat') return ga('#/historik', true);
    return sida(vinnartext(g), '#/historik',
      el('p', { class: 'svag' }, spelDatum(g)),
      el('ul', { class: 'lista resultat' }, resultatrader(Rakna.stallning(g))),
      el('h2', {}, 'Alla omgångar'),
      tabell(g),
      lank('Ändra poäng', '#/ratta/' + id),
      lank('Ändra datum', '#/datum/' + id),
      knapp('Ta bort spelet', () => taBort(g), 'fara'));
  }

  function datumsida(id) {
    const g = spelMed(id);
    if (!g || g.status !== 'avslutat') return ga('#/historik', true);
    const falt = el('input', { id: 'datum', type: 'date', value: g.datum, required: true });
    return sida('Ändra datum', '#/historik/' + id,
      el('form', {
        onsubmit: (e) => {
          e.preventDefault();
          if (!/^\d{4}-\d{2}-\d{2}$/.test(falt.value)) return besked('Välj ett datum först.');
          g.datum = falt.value;
          spara();
          ga('#/historik/' + id, true);
        },
      },
      el('label', { for: 'datum' }, 'När spelades spelet?'),
      el('p', {}, falt),
      el('button', { class: 'knapp stor', type: 'submit' }, 'Spara datumet')));
  }

  /* ---------- Säkerhetskopia ---------- */

  async function sparaKopia() {
    const nu = new Date();
    const fil = new File([Lagring.skapaKopia(data, nu)], 'marklunds-go-' + lokaltDatum(nu) + '.json', { type: 'application/json' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [fil] })) {
      try { await navigator.share({ files: [fil] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(fil);
    const a = el('a', { href: url, download: fil.name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    besked('Filen är skapad.');
  }

  const innehall = (d) => {
    const spel = d.spel.length;
    const folk = d.spelare.filter((s) => !s.borttagen).length;
    return folk + ' spelare och ' + spel + ' spel';
  };

  async function lasIn(fil) {
    let ny;
    try {
      ny = Lagring.lasKopia(await fil.text());
    } catch (e) {
      return fraga({ rubrik: 'Filen gick inte att läsa in', text: e.message + ' Inget har ändrats.', ja: 'Okej', nej: null });
    }
    if (!await fraga({
      rubrik: 'Läsa in säkerhetskopian?',
      text: 'Filen har ' + innehall(ny) + '. Den ersätter det som finns i appen nu: ' + innehall(data) + '.',
      ja: 'Ja, läs in',
    })) return;
    try { localStorage.setItem(NYCKEL_FORE, JSON.stringify(data)); } catch (e) {
      return fraga({ rubrik: 'Det gick inte att läsa in', text: 'Det är för fullt på mobilen. Inget har ändrats.', ja: 'Okej', nej: null });
    }
    data = ny;
    nyttSpel = null;
    if (spara()) besked('Säkerhetskopian är inläst.');
    visa();
  }

  function kopiasida() {
    let fore = null;
    try { fore = localStorage.getItem(NYCKEL_FORE); } catch (e) { /* går inte att läsa */ }
    const val = el('input', {
      type: 'file', accept: '.json,application/json', hidden: true,
      onchange: () => { const f = val.files[0]; val.value = ''; if (f) lasIn(f); },
    });
    return sida('Säkerhetskopia', '#/',
      el('p', {}, 'Allt sparas bara på den här mobilen. Spara en fil ibland, så finns resultaten kvar om mobilen går sönder.'),
      knapp('Spara till en fil', sparaKopia, 'stor'),
      el('p', { class: 'svag liten' }, 'Poängen i pågående spel är dolda i filen.'),
      el('h2', {}, 'Har du en fil sedan tidigare?'),
      val,
      knapp('Läs in från en fil', () => val.click()),
      fore ? knapp('Ångra senaste inläsningen', async () => {
        if (!await fraga({
          rubrik: 'Ångra inläsningen?',
          text: 'Appen går tillbaka till hur det var före inläsningen. Det som lagts till efteråt försvinner.',
          ja: 'Ja, ångra', fara: true,
        })) return;
        try { data = Lagring.kontrollera(JSON.parse(fore)); } catch (e) { return besked('Det gick inte att ångra.'); }
        if (spara()) localStorage.removeItem(NYCKEL_FORE);
        nyttSpel = null;
        visa();
        besked('Inläsningen är ångrad.');
      }) : null);
  }

  /* ---------- Välj skärm ---------- */

  const SIDOR = {
    '': startsida, spelare: (id) => (id ? spelarandring(id) : spelarsida()), nytt: nyttspelsida,
    spel: spelsida, skriv: skrivsida, ratta: rattasida, slut: slutsida,
    historik: (id) => (id ? historikspel(id) : historiksida()), datum: datumsida, kopia: kopiasida,
  };

  /** Ritar om skärmen. behall = stanna kvar på samma ställe på sidan. */
  function visa(behall) {
    tangent = null;
    const [namnet, ...delar] = location.hash.replace(/^#\/?/, '').split('/');
    if (namnet !== 'nytt') nyttSpel = null;
    const rita = Object.hasOwn(SIDOR, namnet) ? SIDOR[namnet] : startsida;
    const innehallet = rita(...delar);
    if (!innehallet) return; // sidan skickade vidare
    const app = document.getElementById('app');
    app.replaceChildren(...innehallet.flat(Infinity).filter(Boolean));
    if (behall !== true) {
      window.scrollTo(0, 0);
      app.querySelector('h1')?.focus({ preventScroll: true });
    }
  }

  window.addEventListener('hashchange', () => visa());
  document.addEventListener('keydown', (e) => {
    if (!tangent || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog')) return;
    if (e.key === 'Enter' && e.target.closest('button, a')) return; // knappen sköter sig själv
    if (/^([0-9]|-|Backspace|Enter)$/.test(e.key)) { e.preventDefault(); tangent(e.key); }
  });

  visa();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
