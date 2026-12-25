(function (root, factory) {
  const integrations = factory();
  if (typeof module === 'object' && module.exports) module.exports = integrations;
  if (root) root.RihalIntegrations = integrations;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function whatsappUrl(value) {
    const number = String(value || '').trim();
    if (!/^\+?[0-9 ()-]+$/.test(number)) return '';
    const digits = number.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) return '';
    return 'https://wa.me/' + digits;
  }

  function isAppsScriptEndpoint(value) {
    try {
      const url = new URL(String(value || ''));
      return url.protocol === 'https:' &&
        url.hostname === 'script.google.com' &&
        /^\/macros\/s\/[A-Za-z0-9_-]+\/exec\/?$/.test(url.pathname);
    } catch (error) {
      return false;
    }
  }

  function whatsappOrderUrl(value, order) {
    const target = whatsappUrl(value);
    if (!target || !order) return '';

    const lines = [
      'Bonjour Rihal Souss, je souhaite confirmer cette commande.',
      '',
      'Référence : ' + order.reference,
      'Nom : ' + order.name,
      'Téléphone : ' + order.phone,
      'Ville : ' + order.city,
      'Adresse : ' + order.address,
      '',
      'Produits :'
    ];

    order.items.forEach(function (item) {
      const store = typeof globalThis !== 'undefined' ? globalThis.RihalStore : null;
      const product = store ? store.products.find(function (candidate) {
        return candidate.id === item.id;
      }) : null;
      if (product) {
        lines.push('- ' + product.name + ' x ' + item.quantity);
      }
    });

    lines.push('', 'Total produits : ' + order.total + ' MAD');
    lines.push('Paiement : à la livraison');
    return target + '?text=' + encodeURIComponent(lines.join('\n'));
  }

  return Object.freeze({
    whatsappUrl: whatsappUrl,
    isAppsScriptEndpoint: isAppsScriptEndpoint,
    whatsappOrderUrl: whatsappOrderUrl
  });
}));
