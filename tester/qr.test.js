const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const Q = require('../qr.js');

const avtryck = (t) => crypto.createHash('sha256').update(Q.skapa(t).map((r) => r.map(Number).join('')).join('\n')).digest('hex').slice(0, 16);

// Avtrycken är tagna när koderna hade lästs av ett oberoende program (jsQR). Ändras de måste koderna läsas igen.
test('QR-koderna ser ut som de som har kontrollerats', () => {
  assert.deepEqual(['GO', 'https://golfsam.github.io/marklunds-go/#/gamed/0123456789abcdef0123456789abcdef', 'x'.repeat(106)].map(avtryck), ['dde234c9a14a2317', '5abe30030994f518', '536f804ac066bd50']);
});

test('storleken följer texten, och för lång text stoppas', () => {
  assert.equal(Q.skapa('GO').length, 21);
  assert.equal(Q.skapa('x'.repeat(106)).length, 41);
  assert.throws(() => Q.skapa('x'.repeat(107)), /för lång/);
});
