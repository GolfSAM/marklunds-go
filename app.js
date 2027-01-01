/* Skärmarna i Marklunds GO. Räkningen finns i rakna.js, uppgifternas form i lagring.js. */
(function () {
  'use strict';

  const NYCKEL = 'marklunds-go';
  const NYCKEL_FORE = 'marklunds-go-fore-inlasning';
  const NYCKEL_TRASIG = 'marklunds-go-trasig';
  const BOKSTAVSPOANG = Object.fromEntries(Korsord.STANDARD.map((t) => [t.bokstav, t.poang]));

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

  const NYCKEL_DELNING = 'marklunds-go-delning';
  const NYCKEL_SYNKAD = 'marklunds-go-synkad'; // när delningen senast uppdaterades
  const NYCKEL_MOBIL = 'marklunds-go-mobil';
  let data = hamta();
  let delning = hamtaDelning(); // { kod, rev, bas } eller null när inget delas

  function spara() {
    try {
      localStorage.setItem(NYCKEL, JSON.stringify(data));
      synkaSnart();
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
    if (e.key === NYCKEL_DELNING) delning = hamtaDelning();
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
        menyrad('Öva på spelbordet', '#/ova', null),
        menyrad('Maratontabell', '#/maraton', null),
        menyrad('Historik', '#/historik', klara),
        menyrad('Dela med familjen', '#/dela', delning ? 'På' : 'Av'),
        delning ? el('p', { id: 'synklage', class: 'svag liten' }, synkText()) : null,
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

  /** Lista där man kryssar i vilka som är med. */
  function spelarval(finns, valda, andra) {
    return el('ul', { class: 'lista' }, finns.map((s) => {
      const med = valda.includes(s.id);
      return el('li', {}, el('button', {
        type: 'button', class: 'rad', 'aria-pressed': String(med),
        onclick: () => {
          if (!med && valda.length >= Rakna.MAX_SPELARE) return besked('Högst 8 spelare kan vara med.');
          andra(s.id, !med);
          visa(true);
        },
      }, bricka(s.namn), el('strong', { class: 'mitt' }, s.namn), el('span', { class: 'kryss', 'aria-hidden': 'true' }, med ? '✓' : '')));
    }));
  }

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
      spelarval(finns, valda, (id, med) => { if (med) nyttSpel.valda.add(id); else nyttSpel.valda.delete(id); }),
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
          go: 0, anteckning: '', totaler: null, antalOmgangar: null,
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
          // Samma nummer på alla mobiler, så att en omgång aldrig sparas dubbelt.
          g.omgangar.push({ id: 'omg-' + (g.omgangar.length + 1), poang: g.utkast });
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
    if (g.status === 'avslutat' || !spelMed(g.id)) return ga('#/slut/' + g.id, true); // någon annan hann före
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

  function knappsats({ sid, under, tillbaka, varde, knapptext, klar, langd = 4, tomtext = 'Skriv poängen för omgången' }) {
    let minus = varde < 0;
    let siffror = Number.isInteger(varde) ? String(Math.abs(varde)) : '';
    let orord = true; // första siffran ersätter en gammal poäng

    const ruta = el('div', { role: 'status' });
    const minusknapp = el('button', { type: 'button', class: 'minus', onclick: () => tryck('-') }, '± Minus');
    const klarknapp = knapp(knapptext, () => tryck('Enter'), 'stor');

    function rita() {
      const tom = !siffror && !minus;
      ruta.className = 'siffra' + (tom ? ' tom' : '');
      ruta.textContent = tom ? tomtext : (minus ? '−' : '') + siffror;
      minusknapp.setAttribute('aria-pressed', String(minus));
      klarknapp.disabled = !siffror;
    }
    function tryck(t) {
      if (/^[0-9]$/.test(t)) {
        if (orord || siffror === '0') siffror = '';
        if (siffror.length < langd) siffror += t;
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
    const omgang = g.omgangar.length;
    return knappsats({
      sid,
      under: 'Omgång ' + (g.omgangar.length + 1),
      tillbaka: '#/spel/' + id,
      varde: g.utkast[sid],
      knapptext: efter ? 'Klar, vidare till ' + namn(efter) : 'Klar',
      klar: (p) => {
        if (spelMed(id) !== g || g.status !== 'pagaende' || g.lage !== 'mata' || g.omgangar.length !== omgang) {
          ga('#/spel/' + id, true);
          return besked('Omgången är redan sparad på en annan mobil.');
        }
        g.utkast[sid] = p;
        g.visas = false;
        spara();
        // Räkna om: någon annan kan ha skrivit in nästa spelare under tiden, och den poängen är hemlig.
        const nu = Rakna.nastaUtanPoang(g, sid);
        ga(nu ? '#/skriv/' + id + '/' + nu : '#/spel/' + id, true);
      },
    });
  }

  /* ---------- Rätta ---------- */

  /** Rättar ett loggat spel där bara totalen finns. */
  function rattaTotal(g, hem, sid) {
    if (!g.spelare.includes(sid)) {
      return sida('Vems total ska ändras?', hem,
        el('ul', { class: 'lista' }, g.spelare.map((s) => el('li', {},
          el('a', { class: 'rad', href: '#/ratta/' + g.id + '/total/' + s },
            bricka(namn(s)), el('strong', { class: 'mitt' }, namn(s)), el('span', { class: 'hoger' }, talText(g.totaler[s]) + ' ›'))))));
    }
    return knappsats({
      sid, under: 'Total för hela spelet', tomtext: 'Skriv totalen för spelet', langd: 5,
      tillbaka: '#/ratta/' + g.id, varde: g.totaler[sid], knapptext: 'Spara ändringen',
      klar: (p) => {
        g.totaler[sid] = p;
        spara();
        ga(hem, true);
        besked('Ändringen är sparad.');
      },
    });
  }

  function rattasida(id, oid, sid) {
    const g = spelMed(id);
    if (!g) return ga('#/', true);
    const hem = (g.status === 'avslutat' ? '#/historik/' : '#/spel/') + id;
    if (g.totaler) return rattaTotal(g, hem, oid === 'total' ? sid : null);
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

  function harLogg() {
    try { return localStorage.getItem(NYCKEL_LOGG) !== null; } catch (e) { return false; }
  }

  function historiksida() {
    const klara = data.spel.filter((g) => g.status === 'avslutat')
      .sort((a, b) => b.datum.localeCompare(a.datum) || String(b.avslutat).localeCompare(String(a.avslutat)));
    return sida('Historik', '#/',
      lank(harLogg() ? 'Fortsätt logga ett tidigare spel' : 'Logga ett tidigare spel', '#/logga'),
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
      g.anteckning ? el('p', { class: 'anteckning' }, g.anteckning) : null,
      el('ul', { class: 'lista resultat' }, resultatrader(Rakna.stallning(g))),
      g.totaler
        ? el('p', { class: 'svag' }, 'Bara totalen är sparad' + (g.antalOmgangar ? ' (' + g.antalOmgangar + (g.antalOmgangar === 1 ? ' omgång' : ' omgångar') + ').' : '.'))
        : [el('h2', {}, 'Alla omgångar'), tabell(g)],
      lank('Ändra poäng', '#/ratta/' + id),
      lank('Ändra datum och anteckning', '#/datum/' + id),
      knapp('Ta bort spelet', () => taBort(g), 'fara'));
  }

  function datumsida(id) {
    const g = spelMed(id);
    if (!g || g.status !== 'avslutat') return ga('#/historik', true);
    const falt = el('input', { id: 'datum', type: 'date', value: g.datum, max: lokaltDatum(new Date()) });
    const text = el('textarea', { id: 'text', rows: '3', maxlength: '500' }, g.anteckning);
    const antalet = g.totaler ? el('input', { id: 'antalet', inputmode: 'numeric', maxlength: '3', autocomplete: 'off', value: g.antalOmgangar || '' }) : null;
    return sida('Ändra spelet', '#/historik/' + id,
      el('form', {
        onsubmit: (e) => {
          e.preventDefault();
          if (!giltigtDatum(falt.value)) return besked('Välj vilken dag ni spelade, senast i dag.');
          const antal = antalet ? tolkaAntal(antalet.value) : null;
          if (antal === undefined) return besked('Antalet omgångar ska vara 1 eller mer, eller tomt.');
          g.datum = falt.value;
          g.anteckning = text.value.trim();
          g.antalOmgangar = antal;
          spara();
          ga('#/historik/' + id, true);
        },
      },
      el('label', { for: 'datum' }, 'När spelades spelet?'), el('p', {}, falt),
      antalet ? [el('label', { for: 'antalet' }, 'Hur många omgångar? (frivilligt)'), el('p', {}, antalet)] : null,
      el('label', { for: 'text' }, 'Anteckning (frivilligt)'), el('p', {}, text),
      el('button', { class: 'knapp stor', type: 'submit' }, 'Spara')));
  }

  /* ---------- Maratontabell och rekord ---------- */

  let maratonval = { falt: 'total', ar: null };

  function maratonsida() {
    const allaAr = Rakna.ar(data.spel);
    if (!allaAr.includes(maratonval.ar)) maratonval.ar = null;
    const { falt, ar } = maratonval;
    const rader = Rakna.sorteraMaraton(Rakna.maraton(data.spel, ar), falt);
    if (!rader.length) {
      return sida('Maratontabell', '#/', el('p', { class: 'svag' }, 'Här samlas alla avslutade spel. Avsluta ett spel eller logga ett tidigare, så fylls tabellen på.'),
        lank('Logga ett tidigare spel', '#/logga'));
    }
    const snitt = (n) => (n === null ? '–' : n.toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
    const varde = (r) => (falt === 'snitt' ? snitt(r.snitt) : talText(r[falt]));
    const antal = (n, en, flera) => n + ' ' + (n === 1 ? en : flera);
    const valjare = el('select', { id: 'ar', onchange: () => { maratonval.ar = valjare.value || null; visa(true); } },
      el('option', { value: '' }, 'Alla tider'),
      allaAr.map((a) => el('option', { value: a, selected: a === ar }, a)));
    return sida('Maratontabell', '#/',
      el('label', { for: 'ar' }, 'Visa'), el('p', {}, valjare),
      el('div', { class: 'val tre', role: 'group', 'aria-label': 'Sortera på' },
        [['total', 'Total'], ['vinster', 'Vinster'], ['snitt', 'Snitt']].map(([f, t]) => el('button', {
          type: 'button', 'aria-pressed': String(f === falt), onclick: () => { maratonval.falt = f; visa(true); },
        }, t))),
      el('ul', { class: 'lista resultat' }, rader.map((r) => el('li', {},
        el('div', { class: 'rad' + (r.plats === 1 ? ' etta' : '') },
          el('span', { class: 'plats' }, r.plats === null ? '–' : String(r.plats)),
          el('span', { class: 'mitt' }, el('strong', {}, namn(r.id)),
            el('span', { class: 'liten' }, 'Total ' + talText(r.total) + ' · Snitt ' + snitt(r.snitt)),
            el('span', { class: 'liten' }, antal(r.vinster, 'vinst', 'vinster') + ' · ' + r.spel + ' spel · ' + antal(r.omgangar, 'omgång', 'omgångar'))),
          el('span', { class: 'total' }, varde(r)))))),
      el('p', { class: 'svag liten' }, 'Snitt är poäng per omgång. Spel där antalet omgångar är okänt räknas inte in i snittet. Delad vinst räknas som en vinst för var och en.'),
      el('h2', {}, 'Rekord'),
      el('div', { class: 'tabellram' }, el('table', {},
        el('thead', {}, el('tr', {}, ['Spelare', 'Omgång', 'Spel'].map((t) => el('th', { scope: 'col' }, t)))),
        el('tbody', {}, rader.map((r) => el('tr', {}, el('th', { scope: 'row', class: 'bryt' }, namn(r.id)),
          el('td', {}, r.bastaOmgang === null ? '–' : talText(r.bastaOmgang)), el('td', {}, talText(r.bastaSpel))))))),
      el('p', { class: 'svag liten' }, 'Bästa omgången och högsta totalen i ett spel.'));
  }

  /* ---------- Logga ett tidigare spel ---------- */

  const NYCKEL_LOGG = 'marklunds-go-logg';
  let logg = null; // det som är ifyllt men inte sparat än

  function hamtaLogg() {
    if (logg) return logg;
    logg = { datum: '', spelare: [], satt: 'omgangar', omgangar: [{}], totaler: {}, antal: '', anteckning: '' };
    try {
      const l = JSON.parse(localStorage.getItem(NYCKEL_LOGG));
      if (l && Array.isArray(l.spelare) && Array.isArray(l.omgangar) && l.omgangar.length && l.totaler) logg = { ...logg, ...l };
    } catch (e) { /* börja om med ett tomt formulär */ }
    logg.spelare = logg.spelare.filter((id) => spelareMed(id));
    return logg;
  }
  function sparaLogg() {
    try { localStorage.setItem(NYCKEL_LOGG, JSON.stringify(logg)); } catch (e) { /* bara ett utkast */ }
  }
  function tomLogg() {
    logg = null;
    try { localStorage.removeItem(NYCKEL_LOGG); } catch (e) { /* bara ett utkast */ }
  }

  function loggsida() {
    const l = hamtaLogg();
    const finns = data.spelare.filter((s) => !s.borttagen || l.spelare.includes(s.id));
    l.spelare = finns.filter((s) => l.spelare.includes(s.id)).map((s) => s.id);
    const harAlla = (p) => l.spelare.every((id) => Number.isInteger(p[id]));
    const falt = (id, nyckel, extra) => {
      const f = el(extra.tagg || 'input', { id, ...extra, tagg: null, oninput: () => { l[nyckel] = f.value; sparaLogg(); } });
      f.value = l[nyckel];
      return f;
    };
    const cell = (nr, id, p) => el('td', {}, el('a', {
      class: 'cell', href: '#/loggskriv/' + nr + '/' + id,
      'aria-label': namn(id) + ', omgång ' + (nr + 1) + ': ' + (Number.isInteger(p[id]) ? talText(p[id]) : 'skriv poäng'),
    }, Number.isInteger(p[id]) ? talText(p[id]) : '＋'));

    const poang = l.spelare.length < Rakna.MIN_SPELARE
      ? el('p', { class: 'svag' }, 'Välj minst 2 spelare först.')
      : l.satt === 'omgangar' ? [
        el('div', { class: 'tabellram' }, el('table', {},
          el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Omgång'), l.spelare.map((id) => el('th', { scope: 'col' }, namn(id))))),
          el('tbody', {}, l.omgangar.map((p, nr) => el('tr', {}, el('th', { scope: 'row' }, String(nr + 1)), l.spelare.map((id) => cell(nr, id, p))))))),
        knapp('Lägg till en omgång', () => {
          l.omgangar.push({});
          sparaLogg();
          ga('#/loggskriv/' + (l.omgangar.length - 1) + '/' + l.spelare[0]);
        }),
        l.omgangar.length > 1 ? knapp('Ta bort omgång ' + l.omgangar.length, async () => {
          if (Object.keys(l.omgangar[l.omgangar.length - 1]).length && !await fraga({
            rubrik: 'Ta bort omgång ' + l.omgangar.length + '?', text: 'Poängen i den omgången försvinner.', ja: 'Ta bort', fara: true,
          })) return;
          l.omgangar.pop();
          sparaLogg();
          visa(true);
        }, 'fara') : null,
      ] : [
        el('ul', { class: 'lista' }, l.spelare.map((id) => el('li', {}, el('a', { class: 'rad', href: '#/loggskriv/total/' + id },
          bricka(namn(id)), el('strong', { class: 'mitt' }, namn(id)),
          el('span', { class: 'hoger' }, Number.isInteger(l.totaler[id]) ? talText(l.totaler[id]) : 'Skriv total ›'))))),
        el('label', { for: 'antal' }, 'Hur många omgångar? (frivilligt)'),
        el('p', {}, falt('antal', 'antal', { inputmode: 'numeric', maxlength: '3', autocomplete: 'off' })),
      ];

    return sida('Logga ett tidigare spel', '#/historik',
      el('label', { for: 'loggdatum' }, 'När spelades det?'),
      el('p', {}, falt('loggdatum', 'datum', { type: 'date', max: lokaltDatum(new Date()) })),
      el('h2', {}, 'Vilka var med?'),
      spelarval(finns, l.spelare, (id, med) => {
        l.spelare = med ? l.spelare.concat(id) : l.spelare.filter((x) => x !== id);
        sparaLogg();
      }),
      namnfalt((id) => { if (l.spelare.length < Rakna.MAX_SPELARE) l.spelare.push(id); sparaLogg(); }),
      el('h2', {}, 'Poäng'),
      el('div', { class: 'val tva' }, [['omgangar', 'Varje omgång'], ['totalt', 'Bara totalen']].map(([s, t]) => el('button', {
        type: 'button', 'aria-pressed': String(l.satt === s), onclick: () => { l.satt = s; sparaLogg(); visa(true); },
      }, t))),
      poang,
      el('label', { for: 'anteckning' }, 'Anteckning (frivilligt)'),
      el('p', {}, falt('anteckning', 'anteckning', { tagg: 'textarea', rows: '3', maxlength: '500' })),
      knapp('Spara i historiken', () => {
        const total = l.satt === 'totalt';
        if (!giltigtDatum(l.datum)) return besked('Välj vilken dag ni spelade, senast i dag.');
        if (l.spelare.length < Rakna.MIN_SPELARE) return besked('Välj minst 2 spelare.');
        if (!(total ? harAlla(l.totaler) : l.omgangar.every(harAlla))) return besked('Någon saknar poäng.');
        const antal = tolkaAntal(l.antal);
        if (total && antal === undefined) return besked('Antalet omgångar ska vara 1 eller mer, eller tomt.');
        const bara = (p) => Object.fromEntries(l.spelare.map((id) => [id, p[id]]));
        const g = {
          id: nyttId(), typ: 'loggat', status: 'avslutat',
          startat: new Date(l.datum + 'T12:00:00').toISOString(), avslutat: new Date().toISOString(), datum: l.datum,
          planerat: null, spelare: l.spelare,
          omgangar: total ? [] : l.omgangar.map((p) => ({ id: nyttId(), poang: bara(p) })),
          utkast: {}, lage: 'mellan', visas: false, go: 0, anteckning: l.anteckning.trim(),
          totaler: total ? bara(l.totaler) : null, antalOmgangar: total ? antal : null,
        };
        data.spel.push(g);
        if (!spara()) { data.spel.pop(); return; }
        tomLogg();
        ga('#/historik/' + g.id, true);
        besked('Spelet är sparat i historiken.');
      }, 'stor'),
      knapp('Töm formuläret', async () => {
        if (!await fraga({ rubrik: 'Töm formuläret?', text: 'Det du har fyllt i här försvinner. Sparade spel påverkas inte.', ja: 'Töm', fara: true })) return;
        tomLogg();
        visa();
      }, 'fara tyst'));
  }

  function loggskrivsida(vad, sid) {
    const l = hamtaLogg();
    const p = vad === 'total' ? l.totaler : l.omgangar[Number(vad)];
    if (!p || !l.spelare.includes(sid)) return ga('#/logga', true);
    const efter = Rakna.nastaUtanPoang({ spelare: l.spelare, utkast: { ...p, [sid]: 0 } }, sid);
    return knappsats({
      sid,
      under: vad === 'total' ? 'Total för hela spelet' : 'Omgång ' + (Number(vad) + 1),
      tomtext: vad === 'total' ? 'Skriv totalen för spelet' : undefined,
      langd: vad === 'total' ? 5 : 4,
      tillbaka: '#/logga',
      varde: p[sid],
      knapptext: efter ? 'Klar, vidare till ' + namn(efter) : 'Klar',
      klar: (tal) => {
        p[sid] = tal;
        sparaLogg();
        ga(efter ? '#/loggskriv/' + vad + '/' + efter : '#/logga', true);
      },
    });
  }

  const giltigtDatum = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= '1900-01-01' && d <= lokaltDatum(new Date());
  /** Tomt ger null, ett heltal från 1 ger talet, annat ger undefined. */
  function tolkaAntal(text) {
    const t = String(text).trim();
    if (!t) return null;
    return /^\d{1,3}$/.test(t) && Number(t) > 0 ? Number(t) : undefined;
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
    logg = null;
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
      el('p', {}, delning
        ? 'Spelen delas med familjen, men det är ändå bra att spara en fil ibland.'
        : 'Allt sparas bara på den här mobilen. Spara en fil ibland, så finns resultaten kvar om mobilen går sönder.'),
      knapp('Spara till en fil', sparaKopia, 'stor'),
      el('p', { class: 'svag liten' }, 'Poängen i pågående spel är dolda i filen.'),
      el('h2', {}, 'Har du en fil sedan tidigare?'),
      val,
      delning
        ? el('p', { class: 'svag' }, 'En fil ersätter allt, så det går inte medan du delar. Sluta dela först. Läs sedan in filen och gå med igen.')
        : knapp('Läs in från en fil', () => val.click()),
      fore && !delning ? knapp('Ångra senaste inläsningen', async () => {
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

  /* ---------- Dela med familjen ---------- */

  let synkar = false;
  let synkaIgen = false;
  let synkTid = null;
  let synkLage = { klar: delning ? hamtaSynkad() : null, fel: null };

  function hamtaSynkad() {
    const d = new Date(Number(localStorage.getItem(NYCKEL_SYNKAD)) || NaN);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function hamtaDelning() {
    try {
      const d = JSON.parse(localStorage.getItem(NYCKEL_DELNING));
      return d && Delning.arLank(d.kod) && d.bas ? d : null;
    } catch (e) { return null; }
  }

  const FELTEXT = {
    FEL_KOD: 'Den här mobilen är inte med längre. Tryck på Sluta dela och gå sedan med igen.',
    INTE_KLAR: 'Delningen är inte igång än. Försök igen om en stund.',
    NY_VERSION: 'Det finns en nyare version av appen. Stäng appen helt och öppna den igen.',
    INGET_NAT: 'Ingen kontakt just nu. Allt sparas på mobilen och skickas när nätet är tillbaka.',
  };

  const fragaDatabasen = (kod, sedan, dokument) =>
    anropa('marklunds_go_synk', { p_kod: kod, p_sedan: sedan, p_dokument: dokument });

  async function anropa(funktion, varden) {
    let svar;
    try {
      svar = await fetch(Delning.ADRESS + '/rest/v1/rpc/' + funktion, {
        method: 'POST',
        headers: { apikey: Delning.NYCKEL, 'Content-Type': 'application/json' },
        body: JSON.stringify(varden),
        signal: AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined,
      });
    } catch (e) { throw new Error('INGET_NAT'); }
    if (svar.ok) return svar.json();
    const fel = await svar.json().catch(() => ({}));
    if (fel.message === 'FEL_KOD') throw new Error('FEL_KOD');
    throw new Error(svar.status === 404 ? 'INTE_KLAR' : 'INGET_NAT');
  }

  /** Byter innehåll utan att byta objekt, så att skärmen som är framme fortsätter att fungera. */
  function bytInnehall(ny) {
    const fore = Object.fromEntries(data.spel.map((g) => [g.id, g.status]));
    const behall = (gamla, nya) => nya.map((n) => {
      const g = gamla.find((x) => x.id === n.id);
      if (!g) return n;
      Object.keys(g).forEach((k) => { if (!(k in n)) delete g[k]; });
      return Object.assign(g, n);
    });
    data.spelare = behall(data.spelare, ny.spelare);
    data.spel = behall(data.spel, ny.spel);
    // Avslutade någon spelet medan vi tittar på det? Visa resultatet från sista plats.
    const [sidan, id] = location.hash.replace(/^#\/?/, '').split('/');
    const g = spelMed(id);
    if ((sidan === 'spel' || sidan === 'skriv') && g && g.status === 'avslutat' && fore[id] === 'pagaende') {
      ga('#/slut/' + id, true);
    } else if (['', 'spel', 'historik', 'maraton'].includes(sidan) && !document.querySelector('dialog')) visa(true);
  }

  async function synka() {
    clearTimeout(synkTid);
    if (!delning) return;
    if (synkar) { synkaIgen = true; return; }
    synkar = true;
    const min = delning;
    try {
      for (let varv = 0; varv < 50; varv += 1) {
        const ut = Delning.andringar(data, min.bas).slice(0, 50);
        if (varv && !ut.length) break;
        const svar = await fragaDatabasen(min.kod, min.rev, ut);
        if (delning !== min) return; // delningen stängdes av under tiden
        const sparade = Object.fromEntries(ut.filter((d) => svar.sparade.includes(d.id)).map((d) => [d.id, d.data]));
        const ny = Delning.taEmot(data, min.bas, svar.dokument, sparade);
        Lagring.kontrollera(ny.data);
        const andrat = JSON.stringify(ny.data) !== JSON.stringify(data);
        if (andrat) {
          localStorage.setItem(NYCKEL, JSON.stringify(ny.data));
          bytInnehall(ny.data);
        }
        min.bas = ny.bas;
        min.rev = svar.rev;
        if (svar.dokument.length) localStorage.setItem(NYCKEL_DELNING, JSON.stringify(min));
      }
      synkLage = { klar: new Date(), fel: null };
      try { localStorage.setItem(NYCKEL_SYNKAD, String(Date.now())); } catch (e) { /* fullt */ }
    } catch (e) {
      synkLage.fel = FELTEXT[e.message] || 'Delningen fungerar inte just nu. Dina spel finns kvar på mobilen.';
    } finally {
      synkar = false;
      if (delning) {
        clearTimeout(synkTid);
        synkTid = setTimeout(synka, synkaIgen ? 300 : synkLage.fel ? 60000 : 15000);
        synkaIgen = false;
        if (document.visibilityState !== 'visible') clearTimeout(synkTid);
      }
      ritaSynkLage();
    }
  }
  function synkaSnart() {
    if (!delning) return;
    if (synkar) { synkaIgen = true; return; }
    clearTimeout(synkTid);
    synkTid = setTimeout(synka, 500);
  }

  /** Till exempel "klockan 14:05" eller "31 december klockan 14:05". */
  function narText(d) {
    const tid = 'klockan ' + d.toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
    return lokaltDatum(d) === lokaltDatum(new Date()) ? tid : d.toLocaleDateString('sv-SE', { day: 'numeric', month: 'long' }) + ' ' + tid;
  }
  function synkText() {
    const nar = synkLage.klar ? 'Senast uppdaterad ' + narText(synkLage.klar) + '.' : '';
    return synkLage.fel ? [synkLage.fel, nar].filter(Boolean).join(' ') : nar || 'Hämtar …';
  }
  function ritaSynkLage() {
    const ruta = document.getElementById('synklage');
    if (ruta && ruta.textContent !== synkText()) ruta.textContent = synkText();
  }

  function delasida() {
    if (!delning) {
      return sida('Dela med familjen', '#/',
        el('p', {}, 'Då ser alla i familjen samma spelare, historik och maratontabell på sin egen mobil.'),
        lank('Gå med', '#/gamed', 'stor'),
        el('p', { class: 'svag' }, 'Be någon som redan är med att öppna Dela med familjen och trycka på Bjud in en mobil. Då får du en kod.'));
    }
    setTimeout(() => synka(), 0);
    return sida('Dela med familjen', '#/',
      el('p', {}, el('strong', {}, 'Delningen är på.'), ' Ni ser samma spelare och spel.'),
      el('p', { id: 'synklage', class: 'svag', role: 'status' }, synkText()),
      lank('Bjud in en mobil', '#/bjudin', 'stor'),
      el('p', { class: 'svag liten' }, 'Bjud bara in familjen. Alla som är med kan se och ändra era spel.'),
      knapp('Sluta dela på den här mobilen', async () => {
        if (!await fraga({
          rubrik: 'Sluta dela?',
          text: 'Spelen finns kvar på den här mobilen och hos de andra, men ändringar skickas inte längre. Någon måste bjuda in dig för att du ska vara med igen.',
          ja: 'Sluta dela', fara: true,
        })) return;
        clearTimeout(synkTid);
        delning = null;
        inbjudan = null;
        localStorage.removeItem(NYCKEL_DELNING);
        localStorage.removeItem(NYCKEL_SYNKAD);
        visa();
      }, 'fara tyst'));
  }

  /* ---------- Bjud in en mobil ---------- */

  let inbjudan = null; // { siffror, lank, slut } så länge den gäller

  function qrbild(text) {
    const rutor = Qr.skapa(text);
    const n = rutor.length + 8; // fyra rutor vit kant runt om
    const ny = (tagg, egenskaper) => {
      const e = document.createElementNS('http://www.w3.org/2000/svg', tagg);
      Object.entries(egenskaper).forEach(([k, v]) => e.setAttribute(k, v));
      return e;
    };
    const svg = ny('svg', { viewBox: `0 0 ${n} ${n}`, class: 'qr', role: 'img', 'aria-label': 'QR-kod för att gå med', 'shape-rendering': 'crispEdges' });
    svg.append(ny('rect', { width: n, height: n, fill: '#fff' }), ny('path', {
      fill: '#000', d: rutor.map((rad, r) => rad.map((v, k) => (v ? `M${k + 4} ${r + 4}h1v1h-1z` : '')).join('')).join(''),
    }));
    return svg;
  }

  function bjudinsida() {
    if (!delning) return ga('#/dela', true);
    const ruta = el('div', { class: 'inbjudan' });
    const igen = (text, knapptext) => ruta.replaceChildren(el('p', { role: 'alert' }, text), knapp(knapptext, skapa, 'stor'));

    async function skapa() {
      inbjudan = null;
      ruta.replaceChildren(el('p', { role: 'status' }, 'Skapar en kod …'));
      synka(); // så att den nya mobilen får det senaste
      try {
        const svar = await anropa('marklunds_go_bjud_in', { p_kod: delning.kod });
        inbjudan = { siffror: svar.siffror, lank: svar.lank, slut: Date.now() + svar.sekunder * 1000 };
      } catch (e) {
        return igen(e.message === 'INGET_NAT'
          ? 'Ingen kontakt just nu. Kontrollera att mobilen har nät och försök igen.' : FELTEXT[e.message], 'Försök igen');
      }
      return document.contains(ruta) ? visaKoden() : undefined;
    }

    function visaKoden() {
      const min = inbjudan;
      const adress = location.href.split(/[?#]/)[0] + '#/gamed/' + min.lank;
      const siffror = min.siffror.slice(0, 3) + ' ' + min.siffror.slice(3);
      const text = 'Gå med i Marklunds GO: ' + adress + '\n\nEller skriv koden ' + siffror
        + ' i appen, under Dela med familjen och Gå med. Gäller i 10 minuter, för en mobil.';
      const kvar = el('p', { class: 'svag' });
      ruta.replaceChildren(
        el('p', {}, 'På den nya mobilen: öppna appen, tryck på ', el('strong', {}, 'Dela med familjen'), ' och ',
          el('strong', {}, 'Gå med'), '. Skriv sedan:'),
        el('p', { class: 'sifferkod', 'aria-label': 'Koden är ' + [...min.siffror].join(' ') }, siffror),
        kvar,
        el('p', {}, 'Eller skanna med mobilens vanliga kamera:'),
        qrbild(adress),
        knapp('Skicka en länk', async () => {
          if (navigator.share) {
            try { await navigator.share({ title: 'Marklunds GO', text }); return; } catch (e) { if (e.name === 'AbortError') return; }
          }
          try { await navigator.clipboard.writeText(text); besked('Länken är kopierad. Klistra in den i ett meddelande.'); } catch (e) {
            fraga({ rubrik: 'Kopiera länken', text, ja: 'Klar', nej: null });
          }
        }));

      let fragar = 0;
      const klocka = async () => {
        if (!document.contains(ruta) || inbjudan !== min) return;
        const sekunder = Math.ceil((min.slut - Date.now()) / 1000);
        if (sekunder <= 0) { inbjudan = null; igen('Koden har gått ut.', 'Visa en ny kod'); return; }
        const minuter = Math.ceil(sekunder / 60);
        const ny = 'Gäller i ' + (minuter > 1 ? minuter + ' minuter' : 'mindre än en minut') + ' till, för en mobil.';
        if (kvar.textContent !== ny) kvar.textContent = ny;
        fragar += 1;
        if (fragar % 3 === 0 && document.visibilityState === 'visible') {
          const lage = await anropa('marklunds_go_inbjudan_lage', { p_kod: delning?.kod, p_lank: min.lank }).catch(() => null);
          if (!document.contains(ruta) || inbjudan !== min) return;
          if (lage === 'ANVAND') {
            inbjudan = null;
            ruta.replaceChildren(
              el('p', { class: 'klart', role: 'status' }, 'Klart! En mobil till är med.'),
              el('p', {}, 'Nu ser ni samma spelare och spel.'),
              lank('Till startsidan', '#/', 'stor'), knapp('Bjud in en mobil till', skapa));
            return;
          }
          if (lage === 'SPARRAD') { inbjudan = null; igen('Någon har skrivit fel kod för många gånger. Visa en ny kod.', 'Visa en ny kod'); return; }
        }
        setTimeout(klocka, 1000);
      };
      klocka();
    }

    setTimeout(() => (inbjudan && inbjudan.slut > Date.now() ? visaKoden() : skapa()), 0);
    return sida('Bjud in en mobil', '#/dela', ruta);
  }

  /* ---------- Gå med ---------- */

  const GAMEDFEL = {
    FEL_INBJUDAN: 'Koden stämmer inte. Kontrollera siffrorna och försök igen.',
    UTGANGEN: 'Koden har gått ut. Be om en ny.',
    ANVAND: 'Koden är redan använd av en annan mobil. Be om en ny.',
    FOR_MANGA: 'För många felaktiga försök. Be om en ny kod.',
    INGET_NAT: 'Ingen kontakt just nu. Kontrollera att mobilen har nät och försök igen.',
  };
  const gamedfel = (e) => GAMEDFEL[e.message] || FELTEXT[e.message] || 'Det gick inte att gå med. Försök igen om en stund.';

  /** Mobilens eget slumpade namn. Tappar den nätet mitt i kan samma kod användas igen. */
  function mobilnamn() {
    let id = localStorage.getItem(NYCKEL_MOBIL);
    if (!id) {
      id = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(NYCKEL_MOBIL, id);
    }
    return id;
  }

  /** Byter inbjudan mot familjekoden och hämtar familjens spel. */
  async function losIn(inbjudan) {
    const svar = await anropa('marklunds_go_ga_med', { p_inbjudan: inbjudan, p_mobil: mobilnamn() });
    if (svar.fel) throw new Error(svar.fel);
    const allt = await fragaDatabasen(svar.kod, 0, []);
    return { kod: svar.kod, rev: allt.rev, ...Delning.taEmot(Lagring.tomData(), {}, allt.dokument, {}) };
  }

  function gaMedKlart(familj) {
    let fore = null;
    try {
      const nya = Delning.laggTillEgna(data, familj.data);
      if (data.spelare.length || data.spel.length) {
        fore = JSON.stringify(data);
        localStorage.setItem(NYCKEL_FORE, fore);
      }
      Lagring.kontrollera(nya);
      const ny = { kod: familj.kod, rev: familj.rev, bas: familj.bas };
      localStorage.setItem(NYCKEL_DELNING, JSON.stringify(ny));
      localStorage.setItem(NYCKEL, JSON.stringify(nya));
      delning = ny;
      data = nya;
    } catch (e) {
      try { localStorage.removeItem(NYCKEL_DELNING); if (fore) localStorage.setItem(NYCKEL, fore); } catch (e2) { /* fullt */ }
      return false;
    }
    nyttSpel = null;
    logg = null;
    synkLage = { klar: null, fel: null };
    synka();
    ga('#/medklart', true);
    return true;
  }

  function medklartsida() {
    if (!delning) return ga('#/dela', true);
    return sida('Klart!', null,
      el('p', { class: 'klart' }, 'Nu ser ni samma spelare och spel.'),
      el('p', {}, 'Du behöver inte göra något mer. Allt uppdateras av sig självt när mobilen har nät.'),
      lank('Till startsidan', '#/', 'stor'));
  }

  function gamedsida(inkod) {
    if (delning) {
      return sida('Den här mobilen är redan med', '#/dela',
        el('p', {}, 'Du behöver inte göra något. Inbjudan är inte använd, så en annan mobil kan ta den.'),
        lank('Till startsidan', '#/', 'stor'));
    }
    const ruta = el('div', {});
    let upptagen = false;

    async function forsok(inbjudan, visaFel) {
      if (upptagen) return;
      upptagen = true;
      try {
        const familj = await losIn(inbjudan);
        if (document.contains(ruta)) fraganOmEgna(familj);
      } catch (e) { visaFel(gamedfel(e), e.message); } finally { upptagen = false; }
    }

    function fraganOmEgna(familj) {
      const gaMed = () => {
        if (!gaMedKlart(familj)) ruta.replaceChildren(el('p', { role: 'alert' }, 'Det gick inte att spara på mobilen. Inget har ändrats. Stäng appen, öppna den och försök igen.'));
      };
      if (!data.spelare.length && !data.spel.length) return gaMed();
      const familjTom = !familj.data.spelare.length && !familj.data.spel.length;
      return ruta.replaceChildren(
        el('h2', { tabindex: '-1' }, 'Koden stämmer. Så här blir det:'),
        el('ul', { class: 'punkter' },
          el('li', {}, 'Den här mobilen har ' + innehall(data) + '. ' + (familjTom ? 'Det delas nu med familjen.' : 'Familjen har ' + innehall(familj.data) + '.')),
          familjTom ? null : el('li', {}, 'Allt läggs ihop, så att alla ser allt.'),
          el('li', {}, el('strong', {}, 'Inget försvinner.')),
          familjTom ? null : el('li', {}, 'Spelare med samma namn blir samma person.')),
        knapp(familjTom ? 'Gå med' : 'Gå med och lägg ihop', gaMed, 'stor'), lank('Avbryt', '#/dela'));
    }

    function sifferruta() {
      const fel = el('p', { class: 'fel', role: 'alert' });
      const falt = el('input', {
        id: 'sifferkod', class: 'sifferfalt', inputmode: 'numeric', autocomplete: 'one-time-code', placeholder: '000 000', enterkeyhint: 'go',
        oninput: () => {
          const s = falt.value.replace(/\D/g, '').slice(0, 6);
          falt.value = s.length > 3 ? s.slice(0, 3) + ' ' + s.slice(3) : s;
          if (s.length === 6) skicka(); else fel.textContent = '';
        },
      });
      const skicka = () => {
        const s = falt.value.replace(/\D/g, '');
        if (s.length !== 6) { fel.textContent = 'Koden har 6 siffror. Skriv alla.'; return; }
        fel.textContent = 'Kontrollerar koden …';
        falt.readOnly = true;
        forsok(s, (text, sort) => {
          fel.textContent = text;
          falt.readOnly = false;
          if (sort in GAMEDFEL && sort !== 'INGET_NAT') falt.value = '';
          falt.focus();
        });
      };
      ruta.replaceChildren(el('form', { onsubmit: (e) => { e.preventDefault(); skicka(); } },
        el('label', { for: 'sifferkod' }, 'Skriv de 6 siffrorna'), falt, fel,
        el('button', { class: 'knapp stor', type: 'submit' }, 'Gå med')),
      el('p', { class: 'svag' }, 'Siffrorna står på mobilen som redan är med, under Dela med familjen och Bjud in en mobil.'));
      setTimeout(() => falt.focus(), 0);
    }

    function lankruta() {
      const fel = el('p', { class: 'fel', role: 'alert' });
      const ja = knapp('Gå med', () => {
        fel.textContent = 'Ansluter …';
        forsok(inkod.toLowerCase(), (text, sort) => {
          fel.textContent = sort === 'FEL_INBJUDAN' ? 'Inbjudan gäller inte längre. Be om en ny.' : text;
        });
      }, 'stor');
      // Safari på iPhone: appen på hemskärmen har ett eget minne och märker inte att man går med här.
      const iSafari = navigator.standalone === false;
      ruta.replaceChildren(...(iSafari ? [
        el('h2', {}, 'Har du appen på hemskärmen?'),
        el('p', {}, 'Gå med där i stället. Öppna appen från hemskärmen, tryck på ', el('strong', {}, 'Dela med familjen'), ' och ',
          el('strong', {}, 'Gå med'), '. Skriv sedan de 6 siffrorna. De står på den andra mobilen eller i meddelandet du fick.'),
        el('h2', {}, 'Använder du appen här i webbläsaren?'),
      ] : [el('p', {}, 'Du är inbjuden till familjens spel. Tryck på knappen, så ser ni samma spelare och spel.')]), ja, fel,
      lank('Jag vill skriva siffror i stället', '#/gamed'));
    }

    if (Delning.arLank(inkod)) lankruta(); else sifferruta();
    return sida('Gå med', '#/dela', ruta);
  }

  window.addEventListener('online', () => synka());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') synka(); else clearTimeout(synkTid);
  });

  /* ---------- Övningsbordet ---------- */

  // Ligger för sig själv. Övningen delas inte, räknas inte och följer inte med i säkerhetskopian.
  const NYCKEL_OVNING = 'marklunds-go-ovning';
  let bord = null;

  function hamtaOvning() {
    try {
      const o = JSON.parse(localStorage.getItem(NYCKEL_OVNING));
      return Korsord.hel(o) ? o : null;
    } catch (e) { return null; }
  }
  function sparaOvning(o) {
    try { localStorage.setItem(NYCKEL_OVNING, JSON.stringify(o)); } catch (e) { besked('Övningen gick inte att spara.'); }
  }

  function ovasida() {
    const gammal = hamtaOvning();
    const pagar = gammal && !gammal.slut;
    let antal = 4;
    const beskriv = () => 'Då säger du GO ' + (Math.floor((112 - Korsord.START * antal) / antal) + 1) + ' gånger.';
    const text = el('p', { class: 'svag liten', role: 'status' }, beskriv());
    const knappar = [2, 3, 4, 5, 6, 7, 8].map((n) => el('button', {
      type: 'button', 'aria-pressed': String(n === antal),
      onclick: () => {
        antal = n;
        knappar.forEach((k, i) => k.setAttribute('aria-pressed', String(i + 2 === n)));
        text.textContent = beskriv();
      },
    }, String(n)));
    return sida('Öva på spelbordet', '#/',
      el('p', {}, 'Du spelar ensam och bygger ditt eget korsord. Övningen räknas inte i historiken eller maratontabellen.'),
      pagar ? lank('Fortsätt övningen', '#/bord', 'stor') : null,
      el('h2', {}, 'Hur många ska vi låtsas att ni är?'),
      el('p', { class: 'svag liten' }, 'Ju fler ni är, desto fortare tar brickorna slut.'),
      el('div', { class: 'val fyra' }, knappar), text,
      knapp('Starta en ny övning', async () => {
        if (pagar && !await fraga({
          rubrik: 'Börja om?', text: 'Övningen du håller på med försvinner.', ja: 'Ja, börja om', nej: 'Nej, behåll den',
        })) return;
        sparaOvning(Korsord.nyOmgang(antal));
        bord = null;
        ga('#/bord');
      }, pagar ? '' : 'stor'));
  }

  function ovningsresultat(o) {
    const p = Korsord.rakna(o);
    const rad = (text, tal) => el('div', {}, el('span', {}, text), el('strong', {}, talText(tal)));
    return el('div', { class: 'facit' },
      el('h2', {}, 'Din poäng: ' + talText(p.total)),
      rad('Vågräta ord', p.vagratt), rad('Lodräta ord', p.lodratt), rad('Brickor utan ord', p.minus ? -p.minus : 0),
      p.ord.length ? el('details', {}, el('summary', {}, 'Visa alla ord'),
        p.ord.map((x) => rad(x.text + (x.riktning === 'vagratt' ? ' →' : ' ↓'), x.poang))) : null,
      lank('Öva igen', '#/ova', 'stor'));
  }

  function bordsida() {
    if (bord && document.contains(bord.rot)) return null; // rör inte bordet mitt i ett drag
    const o = hamtaOvning();
    if (!o) return ga('#/ova', true);
    const fragaAvsluta = async (rubrik, nej) => {
      if (await fraga({
        rubrik, text: 'Då räknas poängen. Brickor som inte ligger i något ord ger minus.', ja: 'Avsluta och räkna', nej,
      })) bord.avsluta();
    };
    const klar = el('button', {
      type: 'button', class: 'avsluta', hidden: o.slut, onclick: () => fragaAvsluta('Avsluta övningen?', 'Fortsätt öva'),
    }, 'Avsluta');
    bord = Bord.skapa({
      omgang: o, hjalp: { el, besked }, resultat: ovningsresultat,
      hogenSlut: () => fragaAvsluta('Högen är slut. Vill du avsluta?', 'Fortsätt bygga'),
      andrad: (ny) => { sparaOvning(ny); klar.hidden = ny.slut; },
    });
    return [
      el('div', { class: 'bordhuvud' }, el('a', { class: 'tillbaka', href: '#/ova' }, '‹ Tillbaka'),
        el('h1', { tabindex: '-1' }, 'Övning'), klar),
      bord.rot,
    ];
  }

  /* ---------- Välj skärm ---------- */

  const SIDOR = {
    '': startsida, spelare: (id) => (id ? spelarandring(id) : spelarsida()), nytt: nyttspelsida,
    spel: spelsida, skriv: skrivsida, ratta: rattasida, slut: slutsida,
    historik: (id) => (id ? historikspel(id) : historiksida()), datum: datumsida, kopia: kopiasida,
    dela: delasida, bjudin: bjudinsida, gamed: gamedsida, medklart: medklartsida, maraton: maratonsida, logga: loggsida, loggskriv: loggskrivsida,
    ova: ovasida, bord: bordsida,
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
    document.body.classList.toggle('bordlage', rita === bordsida);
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
  synka();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
