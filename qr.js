/* Ritar en QR-kod i appen, så att inbjudan aldrig skickas till någon tjänst på nätet.
   skapa(text) ger rader av true (svart) och false (vit), utan vit kant.
   Klarar upp till 106 tecken: version 1–6, felrättning M. Testas i tester/qr.test.js */
(function (rot) {
  'use strict';

  // Per version: hur många kodord som är felrättning i varje block, antal block och kodord totalt.
  const FELRATTNING = [0, 10, 16, 26, 18, 24, 16];
  const BLOCK = [0, 1, 1, 1, 2, 2, 4];
  const TOTALT = [0, 26, 44, 70, 100, 134, 172];

  /** Gångrar i talkroppen GF(256) som QR använder. */
  function ganger(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i -= 1) z = (z << 1) ^ ((z >>> 7) * 0x11d) ^ (((y >>> i) & 1) * x);
    return z;
  }

  function felkodord(data, antal) {
    const delare = Array(antal).fill(0);
    delare[antal - 1] = 1;
    let rotvarde = 1;
    for (let i = 0; i < antal; i += 1) {
      for (let j = 0; j < antal; j += 1) delare[j] = ganger(delare[j], rotvarde) ^ (delare[j + 1] || 0);
      rotvarde = ganger(rotvarde, 2);
    }
    const rest = Array(antal).fill(0);
    data.forEach((b) => {
      const f = b ^ rest.shift();
      rest.push(0);
      delare.forEach((d, i) => { rest[i] ^= ganger(d, f); });
    });
    return rest;
  }

  function kodord(text) {
    const tecken = [...new TextEncoder().encode(text)];
    const plats = (v) => TOTALT[v] - FELRATTNING[v] * BLOCK[v];
    const version = [1, 2, 3, 4, 5, 6].find((v) => tecken.length + 2 <= plats(v));
    if (!version) throw new Error('Texten är för lång för QR-koden.');
    // 0100 = vanlig text, sedan längden och tecknen, sedan 0000.
    const halvor = [4, tecken.length >> 4, tecken.length & 15, ...tecken.flatMap((t) => [t >> 4, t & 15]), 0];
    const data = [];
    for (let i = 0; i < halvor.length; i += 2) data.push((halvor[i] << 4) | halvor[i + 1]);
    for (let fyll = 0xec; data.length < plats(version); fyll ^= 0xec ^ 0x11) data.push(fyll);

    const antal = BLOCK[version];
    const kort = Math.floor(data.length / antal);
    const korta = antal - (data.length % antal);
    let fran = 0;
    const block = Array.from({ length: antal }, (_, i) => {
      const bit = data.slice(fran, fran += kort + (i < korta ? 0 : 1));
      return { bit, fel: felkodord(bit, FELRATTNING[version]) };
    });
    const varva = (falt, langd) => Array.from({ length: langd }, (_, i) => block.map((b) => b[falt][i]))
      .flat().filter((x) => x !== undefined);
    return { version, ord: [...varva('bit', kort + 1), ...varva('fel', FELRATTNING[version])] };
  }

  const MASKER = [
    (r, k) => (r + k) % 2, (r) => r % 2, (r, k) => k % 3, (r, k) => (r + k) % 3,
    (r, k) => (Math.floor(r / 2) + Math.floor(k / 3)) % 2, (r, k) => ((r * k) % 2) + ((r * k) % 3),
    (r, k) => (((r * k) % 2) + ((r * k) % 3)) % 2, (r, k) => (((r + k) % 2) + ((r * k) % 3)) % 2,
  ];

  /** Hur svårläst mönstret är. Lägst är bäst. */
  function straff(rutor) {
    const n = rutor.length;
    let p = 0;
    const rader = [...rutor, ...rutor.map((_, k) => rutor.map((rad) => rad[k]))].map((rad) => rad.map(Number).join(''));
    rader.forEach((rad) => {
      (rad.match(/0{5,}|1{5,}/g) || []).forEach((x) => { p += x.length - 2; });
      for (let i = 0; i + 11 <= n; i += 1) if (/^(10111010000|00001011101)/.test(rad.slice(i, i + 11))) p += 40;
    });
    for (let r = 1; r < n; r += 1) {
      for (let k = 1; k < n; k += 1) {
        const x = rutor[r][k];
        if (x === rutor[r - 1][k] && x === rutor[r][k - 1] && x === rutor[r - 1][k - 1]) p += 3;
      }
    }
    const morka = rutor.flat().filter(Boolean).length / (n * n);
    return p + Math.floor(Math.abs(morka * 100 - 50) / 5) * 10;
  }

  function skapa(text) {
    const { version, ord } = kodord(text);
    const n = version * 4 + 17;
    const rutor = Array.from({ length: n }, () => Array(n).fill(false));
    const last = Array.from({ length: n }, () => Array(n).fill(false));
    const satt = (r, k, v) => { if (r >= 0 && k >= 0 && r < n && k < n) { rutor[r][k] = Boolean(v); last[r][k] = true; } };

    for (let i = 0; i < n; i += 1) { satt(6, i, i % 2 === 0); satt(i, 6, i % 2 === 0); }
    [[3, 3], [3, n - 4], [n - 4, 3]].forEach(([r, k]) => {
      for (let i = -4; i <= 4; i += 1) {
        for (let j = -4; j <= 4; j += 1) { const d = Math.max(Math.abs(i), Math.abs(j)); satt(r + i, k + j, d !== 2 && d !== 4); }
      }
    });
    if (version > 1) {
      for (let i = -2; i <= 2; i += 1) {
        for (let j = -2; j <= 2; j += 1) satt(n - 7 + i, n - 7 + j, Math.max(Math.abs(i), Math.abs(j)) !== 1);
      }
    }

    function format(mask) { // felrättning M har värdet 0
      let rest = mask;
      for (let i = 0; i < 10; i += 1) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
      const bitar = ((mask << 10) | rest) ^ 0x5412;
      const bit = (i) => (bitar >>> i) & 1;
      for (let i = 0; i <= 5; i += 1) satt(i, 8, bit(i));
      satt(7, 8, bit(6)); satt(8, 8, bit(7)); satt(8, 7, bit(8));
      for (let i = 9; i < 15; i += 1) satt(8, 14 - i, bit(i));
      for (let i = 0; i < 8; i += 1) satt(8, n - 1 - i, bit(i));
      for (let i = 8; i < 15; i += 1) satt(n - 15 + i, 8, bit(i));
      satt(n - 8, 8, 1);
    }
    format(0);

    let i = 0;
    for (let hoger = n - 1; hoger > 0; hoger -= 2) {
      if (hoger === 6) hoger = 5;
      const uppat = ((hoger + 1) & 2) === 0;
      for (let steg = 0; steg < n; steg += 1) {
        for (let j = 0; j < 2; j += 1) {
          const r = uppat ? n - 1 - steg : steg;
          const k = hoger - j;
          if (!last[r][k]) { rutor[r][k] = Boolean(((ord[i >> 3] || 0) >>> (7 - (i & 7))) & 1); i += 1; }
        }
      }
    }

    const vand = (mask) => rutor.forEach((rad, r) => rad.forEach((_, k) => {
      if (!last[r][k] && MASKER[mask](r, k) === 0) rad[k] = !rad[k];
    }));
    const poang = MASKER.map((_, mask) => { vand(mask); format(mask); const p = straff(rutor); vand(mask); return p; });
    const bast = poang.indexOf(Math.min(...poang));
    vand(bast);
    format(bast);
    return rutor;
  }

  const api = { skapa };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else rot.Qr = api;
})(typeof self !== 'undefined' ? self : this);
