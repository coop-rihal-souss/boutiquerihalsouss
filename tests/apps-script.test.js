const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../apps-script/Code.gs'), 'utf8');

function createAppsScript(overrides) {
  const calls = [];
  const sentReferences = new Map();
  const properties = Object.assign({
    WHATSAPP_ACCESS_TOKEN: 'test-token',
    WHATSAPP_ORDER_RECIPIENT: '+212708173391',
    WHATSAPP_TEMPLATE_LANGUAGE: 'fr'
  }, overrides || {});
  const context = {
    PropertiesService: {
      getScriptProperties: function () {
        return { getProperty: function (key) { return properties[key] || null; } };
      }
    },
    UrlFetchApp: {
      fetch: function (url, options) {
        calls.push({ url: url, options: options });
        return {
          getResponseCode: function () { return 200; },
          getContentText: function () { return '{"messages":[{"id":"test"}]}'; }
        };
      }
    },
    LockService: {
      getScriptLock: function () {
        return { waitLock: function () {}, releaseLock: function () {} };
      }
    },
    CacheService: {
      getScriptCache: function () {
        return {
          get: function (key) { return sentReferences.get(key) || null; },
          put: function (key, value) { sentReferences.set(key, value); }
        };
      }
    },
    HtmlService: {
      ALLOWALL: 'allow',
      createHtmlOutput: function (html) {
        return {
          html: html,
          setXFrameOptionsMode: function () { return this; }
        };
      }
    },
    console: { error: function () {} }
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return { context: context, calls: calls };
}

function orderPayload(reference) {
  return JSON.stringify({
    reference: reference,
    requestToken: reference,
    name: 'Amina',
    phone: '0612345678',
    city: 'Agadir',
    address: 'Rue exemple',
    items: [{ id: 'amlou-amandes', quantity: 2 }]
  });
}

test('order endpoint sends a localized template with server-calculated order details', () => {
  const app = createAppsScript();
  const result = app.context.doPost({
    parameter: { payload: orderPayload('RS-123-456'), website: '' }
  });
  const request = app.calls[0];
  const payload = JSON.parse(request.options.payload);

  assert.equal(request.url, 'https://graph.facebook.com/v25.0/1553653464493426/messages');
  assert.equal(request.options.headers.Authorization, 'Bearer test-token');
  assert.equal(payload.to, '212708173391');
  assert.equal(payload.template.name, 'new_order_notification');
  assert.equal(payload.template.language.code, 'fr');
  assert.match(payload.template.components[0].parameters[0].text, /Amlou d'amandes x 2/);
  assert.match(payload.template.components[0].parameters[0].text, /Total produits : 280 MAD/);
  assert.match(result.html, /"ok":true/);
  assert.equal('SpreadsheetApp' in app.context, false);
});

test('duplicate order references are sent only once', () => {
  const app = createAppsScript();
  const request = { parameter: { payload: orderPayload('RS-123-456') } };

  app.context.doPost(request);
  app.context.doPost(request);

  assert.equal(app.calls.length, 1);
});

test('invalid orders are rejected without calling WhatsApp', () => {
  const app = createAppsScript();
  const result = app.context.doPost({
    parameter: {
      payload: JSON.stringify({
        reference: 'RS-123-456',
        requestToken: 'RS-123-456',
        name: 'Amina',
        phone: '0612345678',
        city: 'Agadir',
        address: 'Rue exemple',
        items: [{ id: 'unknown', quantity: 2 }]
      })
    }
  });

  assert.equal(app.calls.length, 0);
  assert.match(result.html, /"ok":false/);
});
