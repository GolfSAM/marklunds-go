/* Spelbordet: lägga, flytta och zooma. Reglerna finns i korsord.js.
   Bord.skapa(...) ger ett element som sköter sig själv och säger till vid varje ändring. */
(function (rot) {
  'use strict';

  const RUTA = 48; // en ruta i pixlar när zoomen är 1
  const MIN_ZOOM = 0.35;
  const MAX_ZOOM = 1.7;
  const DRAGSTART = 8; // så långt måste fingret röra sig innan det räknas som drag
  const HALLTID = 400;

  /** hjalp = { el, besked }. andrad(omgang) anropas efter varje ändring.
      resultat(omgang) ger det som visas under bordet när omgången är slut.
      hogenSlut() anropas när man trycker Kan inte och det inte finns fler brickor att få. */
  function skapa({ omgang, hjalp, andrad, resultat, hogenSlut }) {
    const { el, besked } = hjalp;
    let o = omgang;
    let vy = { x: 0, y: 0, z: 1 };
    let valda = []; // markerade brickor, den första är den man tryckte på
    let nyBricka = null;
    let senasteNya = 0; // när Kan inte senast gav en bricka
    const pekare = new Map();
    let gest = null;

    const plan = el('div', { class: 'plan' });
    const traffar = el('div', { class: 'traffar' });
    const yta = el('div', { class: 'yta' }, plan,
      el('div', { class: 'zoom' },
        el('button', { type: 'button', 'aria-label': 'Större', onclick: () => zooma(1.25) }, '+'),
        el('button', { type: 'button', 'aria-label': 'Mindre', onclick: () => zooma(0.8) }, '−'),
        el('button', { type: 'button', class: 'visaallt', onclick: () => visaAllt() }, 'Visa allt')));
    const verktyg = el('div', { class: 'verktyg' });
    const hand = el('div', { class: 'hand', role: 'group', 'aria-label': 'Dina brickor' });
    const under = el('div', { class: 'under' });
    const lyfta = el('div', { class: 'lyfta', 'aria-hidden': 'true' });
    const rotel = el('div', { class: 'bord' }, yta, verktyg, hand, under, lyfta);

    /* ---------- Rita ---------- */

    const brickor = new Map(); // samma element hela tiden, så att ett drag aldrig tappas
    function brickel(id) {
      if (!brickor.has(id)) {
        const { b, p } = o.brickor[id];
        brickor.set(id, el('button', {
          type: 'button', class: 'bricka', 'data-id': id, 'aria-label': b + ', ' + p + ' poäng',
          onclick: (e) => { if (e.detail === 0) tryckBricka(id); }, // tangentbord. Fingrar sköts nedan
        }, b, el('small', {}, String(p))));
      }
      return brickor.get(id);
    }

    function ritaVy() {
      plan.style.transform = `translate(${vy.x}px, ${vy.y}px) scale(${vy.z})`;
      const s = RUTA * vy.z;
      yta.style.backgroundSize = `${s}px ${s}px`;
      yta.style.backgroundPosition = `${vy.x}px ${vy.y}px`;
    }

    function markera() {
      brickor.forEach((e, id) => {
        e.classList.toggle('vald', valda.includes(id));
        e.setAttribute('aria-pressed', String(valda.includes(id)));
        e.classList.toggle('ny', id === nyBricka);
      });
      const ankare = valda[0];
      const val = (text, onclick, pa) => el('button', { type: 'button', onclick, 'aria-pressed': pa === undefined ? null : String(pa) }, text);
      if (o.slut) return verktyg.replaceChildren();
      if (ankare === undefined) {
        return verktyg.replaceChildren(el('p', {}, o.hand.length
          ? 'Dra en bricka, eller tryck på den och sedan på en ruta.' : 'Tryck på en bricka för att flytta den.'));
      }
      if (!o.lagda[ankare]) return verktyg.replaceChildren(el('p', {}, 'Tryck på en ruta för att lägga brickan.'));
      const samma = (ids) => ids.length === valda.length && ids.every((id) => valda.includes(id));
      return verktyg.replaceChildren(
        ...Korsord.ordMed(o.lagda, ankare).map(({ ids }) => {
          const pa = samma(ids);
          return val('Hela ' + ids.map((id) => o.brickor[id].b).join(''),
            () => { valda = pa ? [ankare] : [ankare, ...ids.filter((id) => id !== ankare)]; markera(); }, pa);
        }),
        val('Ta tillbaka', () => { const ids = valda; valda = []; satt(Korsord.taTillbaka(o, ids)); }));
    }

    function rita() {
      // Flytta bara det som behövs. Annars tappar knappen fokus.
      const lagg = (e, plats) => { if (e.parentNode !== plats) plats.append(e); };
      Object.entries(o.lagda).forEach(([id, [r, k]]) => {
        const e = brickel(id);
        e.style.left = k * RUTA + 2 + 'px';
        e.style.top = r * RUTA + 1 + 'px';
        lagg(e, plan);
      });
      o.hand.forEach((id) => {
        const e = brickel(id);
        e.style.left = '';
        e.style.top = '';
        lagg(e, hand);
      });
      hand.classList.toggle('manga', o.hand.length > 14);
      hand.hidden = o.slut && !o.hand.length;
      rotel.classList.toggle('slut', o.slut);
      markera();
      if (o.slut) return under.replaceChildren(resultat(o));
      const { ok, hinder } = Korsord.kanGo(o);
      const antal = o.hand.length;
      return under.replaceChildren(
        el('p', { class: 'hogen' }, Korsord.sistaRundan(o)
          ? el('strong', {}, 'Sista rundan! Nästa GO avslutar.')
          : o.hog.length + ' brickor kvar i högen'),
        el('div', { class: 'gorad' },
          el('button', { type: 'button', class: 'knapp stor goknapp', disabled: !ok, onclick: sagGo },
            'GO', ok ? null : el('span', {}, hinder === 'hand'
              ? 'Lägg ' + antal + (antal === 1 ? ' bricka till' : ' brickor till') : 'Alla ord måste sitta ihop')),
          el('button', { type: 'button', class: 'knapp kanintknapp', disabled: ok, onclick: sagKanInte }, 'Kan inte')));
    }

    function satt(ny) {
      o = ny;
      andrad(o);
      rita();
    }

    function sagGo() {
      const fore = o;
      const ny = Korsord.go(o);
      if (ny === fore) return;
      valda = [];
      nyBricka = ny.slut ? null : ny.hand[0];
      satt(ny);
      if (navigator.vibrate) navigator.vibrate(ny.slut ? [200, 80, 200] : 120);
      if (ny.slut) { besked('GO! Omgången är slut.'); visaAllt(); } else {
        besked((Korsord.sistaRundan(ny) ? 'Sista rundan! ' : 'GO! ') + 'Du fick ' + ny.brickor[nyBricka].b + '.');
      }
    }

    function sagKanInte() {
      if (Korsord.sistaRundan(o)) return hogenSlut();
      if (Date.now() - senasteNya < 600) return undefined; // ett dubbeltryck ska bara ge en bricka
      const ny = Korsord.kanInte(o);
      if (ny === o) return undefined;
      senasteNya = Date.now();
      nyBricka = ny.hand.at(-1);
      satt(ny);
      hand.scrollTop = hand.scrollHeight; // den nya ligger sist
      under.querySelector('.kanintknapp').focus({ preventScroll: true });
      if (navigator.vibrate) navigator.vibrate(60);
      return besked((Korsord.sistaRundan(ny) ? 'Sista rundan! ' : '') + 'Du fick ' + ny.brickor[nyBricka].b + '.');
    }

    /* ---------- Zooma och flytta bordet ---------- */

    function zooma(faktor, x = yta.clientWidth / 2, y = yta.clientHeight / 2) {
      const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, vy.z * faktor));
      vy = { z, x: x - (x - vy.x) * (z / vy.z), y: y - (y - vy.y) * (z / vy.z) };
      ritaVy();
    }

    function visaAllt() {
      const lagen = Object.values(o.lagda);
      const r = lagen.map((x) => x[0]);
      const k = lagen.map((x) => x[1]);
      const [r1, r2, k1, k2] = lagen.length ? [Math.min(...r), Math.max(...r), Math.min(...k), Math.max(...k)] : [0, 0, 0, 0];
      const b = yta.clientWidth;
      const h = yta.clientHeight;
      const z = Math.min(1, Math.max(MIN_ZOOM, Math.min(b / ((k2 - k1 + 3) * RUTA), h / ((r2 - r1 + 3) * RUTA))));
      vy = { z, x: b / 2 - ((k1 + k2 + 1) / 2) * RUTA * z, y: h / 2 - ((r1 + r2 + 1) / 2) * RUTA * z };
      ritaVy();
    }

    /** Vilken ruta som ligger under en punkt på skärmen. */
    function rutaVid(x, y) {
      const kant = yta.getBoundingClientRect();
      return [Math.floor((y - kant.top - vy.y) / (RUTA * vy.z)), Math.floor((x - kant.left - vy.x) / (RUTA * vy.z))];
    }
    const inom = (e, x, y) => {
      const k = e.getBoundingClientRect();
      return x >= k.left && x < k.right && y >= k.top && y < k.bottom;
    };

    /* ---------- Trycka ---------- */

    function tryckBricka(id) {
      if (o.slut) return;
      valda = valda.includes(id) ? [] : [id];
      markera();
    }

    function tryckRuta(x, y) {
      if (!valda.length || o.slut) return;
      placera(valda, valda[0], rutaVid(x, y));
    }

    function placera(ids, ankare, ruta) {
      const ny = Korsord.lagg(o, ids, ankare, ruta);
      if (!ny) return besked('Där ligger det redan en bricka.');
      valda = [];
      if (ids.includes(nyBricka)) nyBricka = null;
      return satt(ny);
    }

    /* ---------- Dra ---------- */

    function borjaDra(id) {
      if (!valda.includes(id)) valda = [id];
      gest.typ = 'dra';
      gest.id = id;
      gest.ids = valda.slice();
      markera();
      // Lyft brickorna ovanför fingret så att de syns.
      const s = o.lagda[id] ? vy.z : Math.max(vy.z, 0.8);
      const [r0, k0] = o.lagda[id] || [0, 0];
      lyfta.replaceChildren(...gest.ids.map((x) => {
        const kopia = brickel(x).cloneNode(true);
        kopia.removeAttribute('data-id');
        const [r, k] = o.lagda[x] || [0, 0];
        kopia.style.left = (k - k0) * RUTA - 22 + 'px';
        kopia.style.top = (r - r0) * RUTA - 23 + 'px';
        return kopia;
      }));
      gest.skala = s;
      gest.ids.forEach((x) => brickel(x).classList.add('lyft'));
      plan.append(traffar);
      flyttaDrag();
    }

    const dragpunkt = () => [gest.x, gest.y - (gest.finger ? 34 : 0)];

    function flyttaDrag() {
      const [x, y] = dragpunkt();
      lyfta.style.transform = `translate(${x}px, ${y}px) scale(${gest.skala})`;
      const pa = inom(yta, x, y);
      gest.ruta = pa ? rutaVid(x, y) : null;
      if (!pa) return traffar.replaceChildren();
      const prov = Korsord.lagg(o, gest.ids, gest.id, gest.ruta);
      const [r0, k0] = o.lagda[gest.id] || [0, 0];
      return traffar.replaceChildren(...gest.ids.map((id) => {
        const [r, k] = o.lagda[id] || [0, 0];
        const t = el('span', { class: prov ? 'traff' : 'traff nej' });
        t.style.left = (gest.ruta[1] + k - k0) * RUTA + 'px';
        t.style.top = (gest.ruta[0] + r - r0) * RUTA + 'px';
        return t;
      }));
    }

    function stadaDrag() {
      brickor.forEach((e) => e.classList.remove('lyft'));
      lyfta.replaceChildren();
      traffar.remove();
    }

    function slappDrag() {
      const { id, ids, ruta } = gest;
      stadaDrag();
      const pa = o.lagda[id];
      if (ruta && pa && ruta[0] === pa[0] && ruta[1] === pa[1]) return; // står kvar, fortfarande markerad
      if (ruta) return placera(ids, id, ruta);
      if (pa && gest.y > yta.getBoundingClientRect().bottom) { valda = []; return satt(Korsord.taTillbaka(o, ids)); }
      valda = [];
      return markera();
    }

    function slutaGest() {
      if (!gest) return;
      clearTimeout(gest.tid);
      if (gest.typ === 'dra') { stadaDrag(); valda = []; markera(); }
      gest = null;
    }

    rotel.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || e.target.closest('.zoom')) return;
      const paYtan = yta.contains(e.target);
      const id = e.target.closest('.bricka')?.dataset.id;
      if (!paYtan && !(id && hand.contains(e.target))) return;
      if (gest?.typ === 'dra') return; // ett andra finger stör inte ett drag
      try { rotel.setPointerCapture(e.pointerId); } catch (fel) { /* pekaren är redan borta */ }
      if (paYtan) pekare.set(e.pointerId, [e.clientX, e.clientY]);
      if (pekare.size === 2) {
        slutaGest();
        gest = { typ: 'nyp' };
        return;
      }
      if (gest) return;
      gest = {
        typ: 'vantar', pekare: e.pointerId, finger: e.pointerType !== 'mouse', bricka: id,
        x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY,
      };
      if (id && o.lagda[id] && !o.slut) {
        gest.tid = setTimeout(() => {
          const ord = Korsord.ordMed(o.lagda, id)[0];
          if (ord) valda = [id, ...ord.ids.filter((x) => x !== id)];
          if (navigator.vibrate) navigator.vibrate(20);
          borjaDra(id);
        }, HALLTID);
      }
    });

    rotel.addEventListener('pointermove', (e) => {
      if (gest?.typ === 'nyp' && pekare.has(e.pointerId)) {
        const [a, b] = [...pekare.values()];
        const matt = ([p, q]) => ({ l: Math.max(1, Math.hypot(p[0] - q[0], p[1] - q[1])), x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2 });
        const fore = matt([a, b]);
        pekare.set(e.pointerId, [e.clientX, e.clientY]);
        const nu = matt([...pekare.values()]);
        const kant = yta.getBoundingClientRect();
        vy.x += nu.x - fore.x;
        vy.y += nu.y - fore.y;
        zooma(nu.l / fore.l, nu.x - kant.left, nu.y - kant.top);
        return;
      }
      if (!gest || gest.pekare !== e.pointerId) return;
      const dx = e.clientX - gest.x;
      const dy = e.clientY - gest.y;
      if (gest.typ === 'vantar') {
        if (Math.hypot(e.clientX - gest.x0, e.clientY - gest.y0) < DRAGSTART) return;
        clearTimeout(gest.tid);
        gest.x = e.clientX;
        gest.y = e.clientY;
        if (gest.bricka && !o.slut) borjaDra(gest.bricka); else { gest.typ = 'panorera'; vy.x += dx; vy.y += dy; ritaVy(); }
        return;
      }
      gest.x = e.clientX;
      gest.y = e.clientY;
      if (gest.typ === 'panorera') { vy.x += dx; vy.y += dy; ritaVy(); } else flyttaDrag();
    });

    function upp(e, avbrutet) {
      pekare.delete(e.pointerId);
      if (!gest) return;
      if (gest.typ === 'nyp') { if (!pekare.size) gest = null; return; }
      if (gest.pekare !== e.pointerId) return;
      clearTimeout(gest.tid);
      if (avbrutet) return slutaGest();
      if (gest.typ === 'dra') slappDrag();
      else if (gest.typ === 'vantar') { if (gest.bricka) tryckBricka(gest.bricka); else tryckRuta(e.clientX, e.clientY); }
      gest = null;
    }
    rotel.addEventListener('pointerup', (e) => upp(e, false));
    rotel.addEventListener('pointercancel', (e) => upp(e, true));
    rotel.addEventListener('contextmenu', (e) => e.preventDefault());
    yta.addEventListener('wheel', (e) => {
      e.preventDefault();
      const kant = yta.getBoundingClientRect();
      zooma(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX - kant.left, e.clientY - kant.top);
    }, { passive: false });

    rita();
    requestAnimationFrame(visaAllt); // måtten finns först när bordet är på skärmen
    return { rot: rotel, avsluta: () => { slutaGest(); valda = []; nyBricka = null; satt({ ...o, slut: true }); visaAllt(); } };
  }

  rot.Bord = { skapa };
})(self);
