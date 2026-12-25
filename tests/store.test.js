const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const store = require('../js/store.js');

test('catalogue uses the recorded product name and price', () => {
  assert.equal(store.products.length, 1);
  assert.equal(store.products[0].name, "Amlou d'amandes");
  assert.equal(store.products[0].price, 140);
  assert.equal(store.products[0].unit, 'kg');
});

test('cart normalization drops unknown products and invalid quantities', () => {
  assert.deepEqual(store.normalizeCart([
    { id: 'amlou-amandes', quantity: 2 },
    { id: 'unknown', quantity: 1 },
    { id: 'amlou-amandes', quantity: 0 },
    { id: 'amlou-amandes', quantity: 1.5 }
  ]), [{ id: 'amlou-amandes', quantity: 2 }]);
});

test('subtotal multiplies the listed price by valid quantities only', () => {
  assert.equal(store.calculateSubtotal([{ id: 'amlou-amandes', quantity: 3 }]), 420);
  assert.equal(store.calculateSubtotal([{ id: 'unknown', quantity: 3 }]), 0);
});

test('successful WhatsApp order redirects to the confirmation screen', () => {
  const appSource = fs.readFileSync(path.join(__dirname, '../js/app.js'), 'utf8');
  const finishOrderMatch = appSource.match(/function finishOrder\(order\) \{([\s\S]*?)\n  \}/);

  assert.ok(finishOrderMatch, 'finishOrder should be implemented');
  assert.match(finishOrderMatch[1], /window\.location\.hash = 'confirmation';/);
  assert.doesNotMatch(finishOrderMatch[1], /window\.location\.hash = 'accueil';/);
});

test('WhatsApp order URL contains the recipient and complete order details', () => {
  require('../js/store.js');
  const integrations = require('../js/integrations.js');
  const url = integrations.whatsappOrderUrl('+212708173391', {
    reference: 'RS-123-456',
    name: 'Amina',
    phone: '0612345678',
    city: 'Agadir',
    address: 'Rue exemple',
    items: [{ id: 'amlou-amandes', quantity: 2 }],
    total: 280
  });

  assert.ok(url.startsWith('https://wa.me/212708173391?text='));
  assert.match(decodeURIComponent(url), /Amlou d'amandes x 2/);
  assert.match(decodeURIComponent(url), /Total produits : 280 MAD/);
  assert.match(decodeURIComponent(url), /Paiement : à la livraison/);
});
