const WHATSAPP_PHONE_NUMBER_ID = '1553653464493426';
const WHATSAPP_TEMPLATE_NAME = 'new_order_notification';
const PRODUCTS = Object.freeze({
  'amlou-amandes': Object.freeze({ name: "Amlou d'amandes", price: 140 })
});

function doPost(e) {
  const params = e && e.parameter ? e.parameter : {};
  let token = '';

  try {
    if (String(params.website || '').trim()) {
      throw new Error('Requête invalide.');
    }

    const order = JSON.parse(String(params.payload || '{}'));
    token = typeof order.requestToken === 'string' ? order.requestToken : '';
    const validated = validateOrder_(order);
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);

    try {
      const cache = CacheService.getScriptCache();
      const cacheKey = 'order-' + validated.reference;
      if (!cache.get(cacheKey)) {
        sendWhatsAppOrder_(validated);
        cache.put(cacheKey, 'sent', 21600);
      }
    } finally {
      lock.releaseLock();
    }

    return response_(token, true);
  } catch (error) {
    console.error(error);
    return response_(token, false);
  }
}

function validateOrder_(order) {
  if (!order || typeof order !== 'object' || Array.isArray(order)) {
    throw new Error('Commande invalide.');
  }

  const reference = String(order.reference || '');
  if (!/^RS-\d+-\d+$/.test(reference) || order.requestToken !== reference) {
    throw new Error('Référence de commande invalide.');
  }
  if (!Array.isArray(order.items) || order.items.length === 0 || order.items.length > 10) {
    throw new Error('Panier invalide.');
  }

  let total = 0;
  const items = order.items.map(function (item) {
    const id = String(item.id || '');
    if (!Object.prototype.hasOwnProperty.call(PRODUCTS, id)) {
      throw new Error('Produit invalide.');
    }

    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
      throw new Error('Quantité invalide.');
    }

    const product = PRODUCTS[id];
    total += product.price * quantity;
    return { name: product.name, quantity: quantity };
  });

  const phone = textValue_(order.phone, 40);
  if (!/^[0-9+(). -]{8,40}$/.test(phone)) {
    throw new Error('Téléphone invalide.');
  }

  const validated = {
    reference: reference,
    name: textValue_(order.name, 120),
    phone: phone,
    city: textValue_(order.city, 120),
    address: textValue_(order.address, 300),
    items: items,
    total: total
  };
  if (orderDetails_(validated).length > 1024) {
    throw new Error('Les détails de la commande sont trop longs.');
  }
  return validated;
}

function textValue_(value, maxLength) {
  const text = String(value || '').trim();
  if (!text || text.length > maxLength) {
    throw new Error('Coordonnées invalides.');
  }
  return text;
}

function orderDetails_(order) {
  return [
    'Référence : ' + order.reference,
    'Nom : ' + order.name,
    'Téléphone : ' + order.phone,
    'Ville : ' + order.city,
    'Adresse : ' + order.address,
    'Produits : ' + order.items.map(function (item) {
      return item.name + ' x ' + item.quantity;
    }).join(', '),
    'Total produits : ' + order.total + ' MAD',
    'Paiement : à la livraison'
  ].join(' | ').replace(/\s+/g, ' ');
}

function sendWhatsAppOrder_(order) {
  const properties = PropertiesService.getScriptProperties();
  const accessToken = properties.getProperty('WHATSAPP_ACCESS_TOKEN');
  const recipient = properties.getProperty('WHATSAPP_ORDER_RECIPIENT');
  const language = properties.getProperty('WHATSAPP_TEMPLATE_LANGUAGE');

  if (!accessToken) {
    throw new Error('WHATSAPP_ACCESS_TOKEN n’est pas configuré.');
  }
  if (!recipient || !/^\+?[1-9]\d{7,14}$/.test(recipient.trim())) {
    throw new Error('WHATSAPP_ORDER_RECIPIENT doit être au format international.');
  }
  if (language !== 'fr' && language !== 'ar') {
    throw new Error('WHATSAPP_TEMPLATE_LANGUAGE doit être fr ou ar.');
  }

  const response = UrlFetchApp.fetch(
    'https://graph.facebook.com/v25.0/' + WHATSAPP_PHONE_NUMBER_ID + '/messages',
    {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + accessToken },
      payload: JSON.stringify({
        messaging_product: 'whatsapp',
        to: recipient.trim().replace(/^\+/, ''),
        type: 'template',
        template: {
          name: WHATSAPP_TEMPLATE_NAME,
          language: { code: language },
          components: [{
            type: 'body',
            parameters: [{ type: 'text', text: orderDetails_(order) }]
          }]
        }
      }),
      muteHttpExceptions: true
    }
  );

  const status = response.getResponseCode();
  if (status < 200 || status >= 300) {
    throw new Error('WhatsApp Cloud API a répondu HTTP ' + status + ': ' + response.getContentText());
  }
}

function response_(token, ok) {
  const message = JSON.stringify({
    source: 'rihal-souss-order',
    token: token,
    ok: ok
  }).replace(/</g, '\\u003c');
  const html = '<!doctype html><html><body><script>' +
    'window.parent.postMessage(' + message + ', "*");' +
    '</script></body></html>';

  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// Test : exécutez cette fonction dans l'éditeur Apps Script
function testerWhatsApp() {
  sendWhatsAppOrder_({ reference: 'RS-1-1', name: 'Test', phone: '0600000000', city: 'Agadir',
    address: 'Test', items: [{ name: "Amlou d'amandes", quantity: 1 }], total: 140 });
}
