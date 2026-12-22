import { PAYMENT_METHODS, methodOffered, CUSTOMER_FIELDS, SHIPPING_FIELDS, DRAFT_KEY, restoreDraft, validateContact, buildOrderDraft } from './order-draft.js';
import { PaymentServiceError, validatePaymentResponse } from './payment-service.js';
import { countryByCode } from './countries.js';
import { regionByCode, regionName } from './regions.js';

const ATTEMPT_KEY = 'calibration-gas.payment-attempt.v1';
export function createCheckoutStore({ cart, storage, currency = 'USD', language = 'en', config = {}, service, onEvent = () => {} }) {
  const fields = restoreDraft(storage);
  // A picked region is shown in the current language.
  const restoredRegion = regionByCode(fields.shipping.countryCode, fields.shipping.cityProvinceCode);
  if (restoredRegion) fields.shipping.cityProvince = regionName(restoredRegion, language);
  const paymentMode = config.paymentMode === 'simulation' ? 'simulation' : 'live';
  let simulationStatus = 'idle';
  const methodAvailability = Object.fromEntries(PAYMENT_METHODS.map(method => [method, methodOffered(method, currency) && (paymentMode === 'simulation' || (Boolean(service.configured) && service.capabilities?.[method] === true))]));
  // Restore contact data, but never restore a payment method that is unavailable now.
  if (!methodAvailability[fields.method]) fields.method = null;
  const listeners = new Set();
  let session = {}, revision = 0, busy = false, error = null;
  let attemptKey = null;
  // Viettel Post fee for the current cart + address: idle (details incomplete) → loading → ready | error.
  const idleQuote = () => ({ status: 'idle', fee: 0, hours: null, service: null, options: [], error: null, key: null });
  // The service the customer picked is kept while it is still offered; otherwise the cheapest (listed first).
  const readyQuote = (options, key) => {
    const chosen = options.find(option => option.code === fields.shippingService) ?? options[0];
    return { status: 'ready', fee: chosen.fee, hours: chosen.hours, service: chosen.code, options, error: null, key };
  };
  const quoteKeyOf = order => JSON.stringify([order.items.map(item => [item.barcode, item.quantity, item.customMix ?? null]), order.shipping.address.trim(), order.shipping.cityProvince.trim()]);
  let quote = idleQuote();
  const draft = () => buildOrderDraft(cart.getItems(), fields, currency, session, quote);
  const fingerprint = () => JSON.stringify(buildOrderDraft(cart.getItems(), fields, currency, {}, quote));
  try {
    const attempt = JSON.parse(storage?.getItem(ATTEMPT_KEY));
    // The stored attempt carries the fee it was made with, so a reload can match it and keep checking its payment.
    const savedQuote = quote;
    if (Number.isSafeInteger(attempt?.shippingFee)) quote = { status: 'ready', fee: attempt.shippingFee, hours: attempt.shippingHours ?? null, service: attempt.shippingService ?? null, options: Array.isArray(attempt.shippingOptions) ? attempt.shippingOptions : [], error: null, key: null };
    if (paymentMode === 'live' && attempt?.fingerprint === fingerprint() && typeof attempt.key === 'string') {
      quote.key = quoteKeyOf(draft());
      attemptKey = attempt.key;
      if (typeof attempt.orderId === 'string') session.orderId = attempt.orderId;
      if (typeof attempt.transactionId === 'string' && session.orderId) {
        session.transactionId = attempt.transactionId;
        // Stored status is never evidence of payment. Recheck with the service.
        session.status = 'pending';
      }
    } else quote = savedQuote;
  } catch { quote = idleQuote(); /* Invalid storage is ignored. */ }

  function snapshot() {
    const order = draft();
    const errors = validateContact(order.customer, order.shipping, order.vatInvoice);
    const shippingUnlocked = order.items.length > 0;
    const paymentUnlocked = shippingUnlocked && Object.keys(errors).length === 0;
    return { order, errors, shippingUnlocked, paymentUnlocked, busy, error, paymentMode, simulationStatus, configured: service.configured, methodAvailability,
      shipping: { status: quote.status, fee: quote.fee, hours: quote.hours, service: quote.service, options: quote.options, error: quote.error },
      // Paying needs a known shipping fee: the amount charged is goods + Viettel Post.
      canPay: paymentUnlocked && quote.status === 'ready' && methodAvailability[fields.method] === true,
      checkoutURL: session.checkoutURL ?? null, bank: session.bank ?? null };
  }
  function publish() {
    try {
      storage?.setItem(DRAFT_KEY, JSON.stringify({ version: 1, ...fields }));
      if (paymentMode === 'live') {
        if (attemptKey) storage?.setItem(ATTEMPT_KEY, JSON.stringify({ key: attemptKey, fingerprint: fingerprint(), orderId: session.orderId, transactionId: session.transactionId, shippingFee: quote.status === 'ready' ? quote.fee : null, shippingHours: quote.hours, shippingService: quote.service, shippingOptions: quote.options }));
        else storage?.removeItem(ATTEMPT_KEY);
      }
    } catch { /* Keep the session usable when browser storage is unavailable. */ }
    listeners.forEach(listener => listener(snapshot()));
  }
  // Ask Viettel Post for the fee once the cart and delivery details are complete (debounced while typing).
  // A newer request or any change makes an older answer stale (quoteSerial).
  let quoteTimer = null, quoteSerial = 0;
  function scheduleQuote(force = false) {
    const order = draft();
    const complete = order.items.length > 0 && Object.keys(validateContact(order.customer, order.shipping, order.vatInvoice)).length === 0;
    if (!complete) { clearTimeout(quoteTimer); quoteTimer = null; quoteSerial++; quote = idleQuote(); return; }
    // Simulation mode has no backend: shipping is free there.
    if (paymentMode === 'simulation') { quote = { ...idleQuote(), status: 'ready' }; return; }
    // The fee depends only on the cart and the address: picking a payment method or editing the email keeps it.
    const key = quoteKeyOf(order);
    if (!force && quote.key === key && (quote.status === 'ready' || quote.status === 'loading')) return;
    clearTimeout(quoteTimer); quoteSerial++;
    quote = { ...idleQuote(), status: 'loading', key };
    const serial = quoteSerial;
    quoteTimer = setTimeout(async () => {
      quoteTimer = null;
      try {
        const result = await service.getShippingQuote(order);
        if (serial !== quoteSerial) return;
        quote = readyQuote(result.options, key);
      } catch (failure) {
        if (serial !== quoteSerial) return;
        quote = { ...idleQuote(), status: 'error', error: typeof failure?.detail === 'string' ? failure.detail : null, key };
      }
      publish();
    }, 600);
  }
  function invalidate() { revision++; session = {}; simulationStatus = 'idle'; busy = false; error = null; attemptKey = null; scheduleQuote(); publish(); }
  let firstCartEvent = true;
  cart.subscribe(() => { if (firstCartEvent) { firstCartEvent = false; return; } invalidate(); });
  function emit(type) { onEvent(type, structuredClone(draft())); }
  async function run(action) {
    if (busy) return;
    const currentRevision = revision;
    busy = true; error = null; publish();
    const isCurrent = () => revision === currentRevision;
    try { await action(isCurrent); }
    catch (failure) {
      if (isCurrent()) {
        error = failure instanceof PaymentServiceError ? failure.code : 'service_error';
        // The order behind a restored attempt is no longer known in this browser; start a fresh one.
        if (error === 'order_expired') { session = {}; attemptKey = null; }
        // The server's Viettel Post fee differs from the one shown: fetch the current fee and let the customer review it.
        if (error === 'shipping_changed') { session = {}; attemptKey = null; scheduleQuote(true); }
        // A network error is not proof that the provider failed a transaction.
        session.status = session.transactionId ? 'pending' : 'idle';
      }
    } finally { if (isCurrent()) { busy = false; publish(); } }
  }
  function accept(response) {
    validatePaymentResponse(response, draft(), session.transactionId);
    const wasConfirmed = session.status === 'confirmed';
    session = { ...session, status: response.status, transactionId: response.transactionId,
      amountPaid: response.status === 'confirmed' ? response.amountPaid : null,
      checkoutURL: response.checkoutURL ?? null, bank: response.bank ?? null };
    publish();
    if (response.status === 'confirmed' && !wasConfirmed) emit('payment-confirmed');
    schedulePoll();
  }
  // Live payments are confirmed by provider webhooks; poll quietly until the order is PAID.
  let pollTimer = null;
  function schedulePoll() {
    const waiting = paymentMode === 'live' && session.transactionId && session.status === 'pending';
    if (!waiting) { clearTimeout(pollTimer); pollTimer = null; return; }
    if (pollTimer) return;
    pollTimer = setTimeout(async () => {
      pollTimer = null;
      if (busy || !session.transactionId) { schedulePoll(); return; }
      const currentRevision = revision;
      try {
        const response = await service.getPaymentStatus(session.orderId, session.transactionId);
        if (revision === currentRevision && !busy) accept(response);
      } catch { /* Keep waiting; a failed status check is not a failed payment. */ }
      schedulePoll();
    }, 4000);
  }
  schedulePoll();
  // A restored cart with complete details has no fee yet (unless a stored attempt carried one).
  if (quote.status === 'idle') scheduleQuote();
  return {
    getState: snapshot,
    retryShippingQuote() { if (quote.status === 'error') { scheduleQuote(true); publish(); } },
    subscribe(listener) { listeners.add(listener); listener(snapshot()); return () => listeners.delete(listener); },
    selectShippingService(code) {
      if (quote.status !== 'ready' || quote.service === code || !quote.options.some(option => option.code === code)) return;
      fields.shippingService = code;
      quote = readyQuote(quote.options, quote.key);
      // A different service is a different amount: any payment already started no longer matches.
      invalidate();
    },
    selectCountry(code) {
      const country = countryByCode(code);
      const shipping = fields.shipping;
      shipping.countryCode = country?.code ?? ''; shipping.country = country?.name ?? '';
      // City / Province belongs to the country it was entered for: a different country clears it, the same country keeps it.
      if (shipping.cityProvinceCountry && shipping.cityProvinceCountry !== shipping.countryCode) {
        Object.assign(shipping, { cityProvince: '', cityProvinceCode: '', cityProvinceCountry: '' });
      }
      invalidate();
    },
    selectRegion(code) {
      const shipping = fields.shipping;
      const region = regionByCode(shipping.countryCode, code);
      if (!region) return;
      Object.assign(shipping, { cityProvince: regionName(region, language), cityProvinceCode: region.code, cityProvinceCountry: shipping.countryCode });
      invalidate();
    },
    setField(group, key, value) {
      if (!(group === 'customer' ? CUSTOMER_FIELDS : group === 'shipping' ? SHIPPING_FIELDS : []).includes(key)) return;
      if (group === 'shipping' && ['countryCode', 'cityProvinceCode', 'cityProvinceCountry'].includes(key)) return;
      fields[group][key] = String(value).slice(0, 500);
      if (group === 'shipping' && key === 'country') fields.shipping.countryCode = '';
      // Typed text is not a picked region; it belongs to the current country.
      if (group === 'shipping' && key === 'cityProvince') {
        fields.shipping.cityProvinceCode = '';
        fields.shipping.cityProvinceCountry = fields.shipping.cityProvince ? fields.shipping.countryCode : '';
      }
      invalidate();
    },
    // Optional VAT invoice: when on, Company and Tax code become required (see validateContact).
    setInvoice(value) { if (fields.wantsInvoice !== Boolean(value)) { fields.wantsInvoice = Boolean(value); invalidate(); } },
    selectMethod(value) { if (PAYMENT_METHODS.includes(value) && methodAvailability[value] && fields.method !== value) { fields.method = value; invalidate(); } },
    startPayment() {
      if (!snapshot().canPay || busy || (session.transactionId && session.status !== 'failed')) return Promise.resolve();
      if (paymentMode === 'simulation') return run(async isCurrent => {
        simulationStatus = 'loading'; publish();
        await new Promise(resolve => setTimeout(resolve, 300));
        if (isCurrent()) simulationStatus = fields.method === 'bank_transfer' ? 'awaiting_confirmation' : 'pending';
      });
      if (session.status === 'failed') { session = {}; attemptKey = null; }
      return run(async isCurrent => {
        if (!service.configured) throw new PaymentServiceError('not_configured');
        attemptKey ??= globalThis.crypto.randomUUID();
        publish();
        if (!session.orderId) {
          const result = await service.createOrderDraft(draft(), attemptKey);
          if (!isCurrent()) return;
          if (!result || typeof result.orderId !== 'string' || !result.orderId) throw new PaymentServiceError('invalid_response');
          session.orderId = result.orderId; publish(); emit('order-captured');
        }
        const response = await service.createPayment(session.orderId, draft().payment, attemptKey);
        if (isCurrent()) accept(response);
      });
    },
    checkStatus() {
      if (!session.transactionId || session.status === 'confirmed') return Promise.resolve();
      return run(async isCurrent => {
        const response = await service.getPaymentStatus(session.orderId, session.transactionId);
        if (isCurrent()) accept(response);
      });
    },
    // A paid order is finished: empty the cart and drop its payment session (an emptied cart
    // already resets it via cart.subscribe). Contact & shipping details stay for the next order.
    startNewOrder() {
      if (session.status !== 'confirmed' || busy) return;
      if (!cart.clear()) invalidate();
    },
    submitReference(reference) {
      if (!session.transactionId || fields.method !== 'bank_transfer' || !reference.trim() || session.status === 'confirmed') return Promise.resolve();
      return run(async isCurrent => {
        const response = await service.submitBankTransferReference(session.orderId, session.transactionId, reference.trim());
        if (isCurrent()) accept(response);
      });
    },
  };
}
