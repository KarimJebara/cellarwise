// Add stock: find or scan a product, then say how many, where, and until when.
import { api, transactionOf } from '../api.js';
import { scanningSupport, startScanner } from '../scan.js';
import { LookupError, barcodeVariants, isStoreInternal, lookupProduct, normaliseScan } from '../barcode.js';
import { formatAmount, formatDay, inDays } from '../model.js';
import { createStepper, pageHead } from '../components.js';
import { h, icon, clear, toast } from '../ui.js';

// Few choices on purpose. The exact date, read off the pack, comes first.
const QUICK_DATES = [
  ['3 days', 3],
  ['1 week', 7],
  ['1 month', 30],
  ['1 year', 365],
];
const MAX_RESULTS = 8;

const looksLikeBarcode = (text) => /^\d{8,14}$/.test(text);
const NOT_A_PRODUCT = 'That isn’t a product barcode. Point the camera at the barcode on the pack.';

/** `productId` (optional) comes from the route: #/add/12 starts on that product. Returns a cleanup function. */
export function renderAdd(root, ctx, productId) {
  const state = {
    product: null, // the product being added to (existing, or just created)
    draftName: '', // name for a brand-new product
    pendingBarcode: '', // barcode to attach once a new product exists
    amount: 1,
    placeId: ctx.data.places[0]?.id ?? null,
    bestBefore: null, // null = not chosen yet, '' = explicitly no date, else YYYY-MM-DD
    busy: false,
  };
  let scanner = null;
  let starting = false;
  let disposed = false;
  let lookupToken = 0;

  const support = scanningSupport();
  const activeProducts = ctx.data.products.filter((p) => p.active !== 0);

  const errorEl = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const noteEl = h('p', { class: 'hint', 'aria-live': 'polite', hidden: true });
  const setError = (message) => {
    errorEl.textContent = message;
    errorEl.hidden = !message;
  };
  const setNote = (message) => {
    noteEl.textContent = message;
    noteEl.hidden = !message;
  };

  const video = h('video', { class: 'scanner__video', muted: true, playsinline: true });
  const scanPanel = h('div', { class: 'scanner', hidden: true }, video, h('div', { class: 'scanner__frame', 'aria-hidden': 'true' }));
  const body = h('div', { class: 'add__body' });

  // ---- scanning ----------------------------------------------------------------------------

  const scanLabel = h('span');
  const scanButton = h('button', { class: 'btn btn--block', type: 'button', onClick: () => toggleScan() }, icon('camera', 20), scanLabel);
  const syncScanButton = () => {
    const on = scanner !== null;
    scanLabel.textContent = on ? 'Stop camera' : 'Scan a barcode';
    scanButton.classList.toggle('btn--primary', !on);
    scanButton.disabled = starting;
  };

  async function toggleScan() {
    if (scanner) return stopScan();
    if (starting) return;
    starting = true;
    setError('');
    syncScanButton();
    try {
      const started = await startScanner(video, onScan, () => {
        scanner = null;
        scanPanel.hidden = true;
        setNote('The camera stopped. Tap Scan to start it again.');
        syncScanButton();
      });
      if (disposed) {
        started.stop(); // left the screen while the permission prompt was open
        return;
      }
      scanner = started;
      scanPanel.hidden = false;
      setNote('Point the camera at a barcode.');
    } catch (err) {
      setError(err.message);
    } finally {
      starting = false;
      syncScanButton();
    }
  }

  function stopScan() {
    scanner?.stop();
    scanner = null;
    scanPanel.hidden = true;
    syncScanButton();
  }

  /** A camera read. Misreads and QR codes that are not products are ignored and scanning carries on. */
  function onScan(raw) {
    const code = normaliseScan(raw);
    if (code) handleCode(code);
    else setNote(NOT_A_PRODUCT);
  }

  function handleTyped(text) {
    const code = normaliseScan(text);
    if (code) handleCode(code);
    else setError('That barcode number doesn’t look right. Check the digits and try again.');
  }

  async function handleCode(code) {
    const mine = ++lookupToken;
    stopScan(); // one code at a time: no racing lookups, and the camera isn't kept on
    setError('');
    setNote(`Looking up ${code}…`);
    try {
      const known = await findLocally(code);
      if (mine !== lookupToken || disposed) return;
      if (known) return chooseProduct(known);

      if (isStoreInternal(code)) {
        startNew('', code);
        setNote('This is a shop’s own label code (deli, bakery, loose items), so it can’t be looked up. Give it a name to save it.');
        return;
      }
      let online = null;
      let lookupFailed = '';
      try {
        online = await lookupProduct(code);
      } catch (err) {
        if (!(err instanceof LookupError)) throw err;
        lookupFailed = err.message;
      }
      if (mine !== lookupToken || disposed) return;
      if (online) {
        startNew(online.name, code);
        setNote(`Found it${online.stores ? ` (sold at ${online.stores})` : ''}. Check the name, then choose the date.`);
      } else {
        startNew('', code);
        setNote(lookupFailed ? `${lookupFailed} Give it a name to save it.` : 'We don’t know this barcode yet. Give it a name to save it.');
      }
    } catch (err) {
      if (mine !== lookupToken || disposed) return;
      setNote('');
      setError(`Couldn’t check that barcode right now. ${err.message}`);
    }
  }

  /** A product already in this pantry, under any common spelling of the barcode. */
  async function findLocally(code) {
    for (const value of barcodeVariants(code)) {
      try {
        const match = (await api.productByBarcode(value))?.product;
        if (match) return match;
      } catch (err) {
        if (err.status !== 400 && err.status !== 404) throw err; // 400/404 = not known here
      }
    }
    return null;
  }

  // ---- choosing a product ------------------------------------------------------------------

  function chooseProduct(product) {
    stopScan();
    state.product = product;
    state.draftName = '';
    state.pendingBarcode = '';
    state.amount = 1;
    const place = ctx.data.places.find((p) => p.id === product.location_id) ?? ctx.data.places[0];
    state.placeId = place?.id ?? null;
    state.bestBefore = product.default_best_before_days > 0 ? inDays(product.default_best_before_days) : null;
    setNote('');
    showDetails();
  }

  function startNew(name, barcode) {
    stopScan();
    state.product = null;
    state.draftName = name;
    state.pendingBarcode = barcode;
    state.amount = 1;
    state.bestBefore = null;
    showDetails();
  }

  // ---- finder ------------------------------------------------------------------------------

  const searchInput = h('input', {
    class: 'search__input',
    type: 'search',
    placeholder: 'Type a name or barcode number',
    'aria-label': 'Type a name or barcode number',
    autocomplete: 'off',
    onInput: () => {
      setNote('');
      drawResults();
    },
    onKeydown: (e) => {
      if (e.key === 'Enter' && looksLikeBarcode(searchInput.value.trim())) handleTyped(searchInput.value.trim());
    },
  });
  const resultsEl = h('div', { class: 'results' });
  const finderEl = h(
    'div',
    { class: 'finder' },
    support.ok ? scanButton : h('p', { class: 'hint' }, support.reason),
    h('div', { class: 'search' }, icon('search', 20), searchInput),
    resultsEl,
  );

  function stockLine(product) {
    const lots = ctx.data.lots.filter((l) => l.productId === product.id);
    if (lots.length === 0) return 'None in stock';
    return lots.map((l) => `${formatAmount(l.amount)} in ${ctx.data.places.find((p) => p.id === l.placeId)?.name ?? ''}`).join(', ');
  }

  function drawResults() {
    clear(resultsEl);
    const typed = searchInput.value.trim();
    const q = typed.toLowerCase();
    if (!q) return;
    const all = activeProducts.filter((p) => p.name.toLowerCase().includes(q));
    const rows = all.slice(0, MAX_RESULTS).map((p) =>
      h('button', { class: 'result', type: 'button', onClick: () => chooseProduct(p) }, h('span', { class: 'result__text' }, h('span', { class: 'result__name' }, p.name), h('span', { class: 'result__meta' }, stockLine(p))), icon('chevron', 18)),
    );
    resultsEl.append(...rows);
    if (all.length > MAX_RESULTS) resultsEl.append(h('p', { class: 'hint' }, `Showing ${MAX_RESULTS} of ${all.length}. Keep typing to narrow it down.`));
    if (looksLikeBarcode(typed)) {
      resultsEl.append(h('button', { class: 'result result--new', type: 'button', onClick: () => handleTyped(typed) }, icon('scan', 18), `Look up barcode ${typed}`));
    }
    resultsEl.append(
      h('button', { class: 'result result--new', type: 'button', onClick: () => startNew(typed, '') }, icon('add', 18), all.length ? `None of these? Add “${typed}” as new` : `Add “${typed}” as a new item`),
    );
  }

  function showFinder() {
    clear(body).append(finderEl);
    syncScanButton();
    drawResults();
  }

  // ---- details form ------------------------------------------------------------------------

  function buildDetails() {
    const isNew = !state.product;
    const name = state.product?.name ?? state.draftName;
    const have = state.product ? ctx.data.lots.filter((l) => l.productId === state.product.id) : [];
    const haveText = have.length ? `You have ${stockLine(state.product)}.` : isNew ? 'New item.' : 'None in stock right now.';

    const stepper = createStepper({ value: state.amount, min: 1, max: 999, labelledBy: 'howmany-add', onChange: (n) => { state.amount = n; sync(); } });
    const nameInput = isNew
      ? h('input', { class: 'input', value: state.draftName, required: true, autocomplete: 'off', onInput: (e) => { state.draftName = e.target.value; } })
      : null;

    const placeChips = ctx.data.places.map((p) => [p, h('button', { class: 'pick', type: 'button', 'data-tone': p.tone, onClick: () => { state.placeId = p.id; sync(); } }, p.name)]);
    const dateInput = h('input', { class: 'input input--date', type: 'date', 'aria-label': 'Best before date', onChange: (e) => { state.bestBefore = e.target.value || null; sync(); } });
    const quick = [
      ...QUICK_DATES.map(([label, days]) => [inDays(days), h('button', { class: 'pick', type: 'button', onClick: () => { state.bestBefore = inDays(days); sync(); } }, label)]),
      ['', h('button', { class: 'pick', type: 'button', onClick: () => { state.bestBefore = ''; sync(); } }, 'No date')],
    ];
    const hint = h('p', { class: 'hint', 'aria-live': 'polite' });
    const submit = h('button', { class: 'btn btn--primary btn--block btn--big', type: 'submit' });

    function sync() {
      const placeName = ctx.data.places.find((p) => p.id === state.placeId)?.name ?? 'stock';
      for (const [p, btn] of placeChips) btn.setAttribute('aria-pressed', String(p.id === state.placeId));
      for (const [value, btn] of quick) btn.setAttribute('aria-pressed', String(state.bestBefore === value));
      dateInput.value = state.bestBefore ?? '';
      hint.textContent = state.bestBefore === null ? 'Choose a best-before date, or “No date”.' : state.bestBefore === '' ? 'No date: it won’t be flagged as expiring.' : formatDay(state.bestBefore);
      submit.disabled = state.busy || state.bestBefore === null;
      submit.textContent = state.busy ? 'Adding…' : `Add ${formatAmount(state.amount)} to ${placeName}`;
    }

    const form = h(
      'form',
      { class: 'details', onSubmit: (e) => { e.preventDefault(); submitAdd(); } },
      h('div', { class: 'details__head' }, h('div', null, h('h2', { class: 'details__name' }, name || 'New item'), h('p', { class: 'hint' }, haveText)), h('button', { class: 'link-btn', type: 'button', onClick: () => { state.product = null; setError(''); showFinder(); } }, 'Change')),
      isNew ? h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Name'), nameInput) : null,
      h('div', { class: 'field' }, h('span', { class: 'field__label' }, 'Best before'), dateInput, h('div', { class: 'chips' }, quick.map(([, btn]) => btn)), hint),
      h('div', { class: 'field' }, h('span', { class: 'field__label', id: 'howmany-add' }, 'How many?'), stepper.el),
      h('div', { class: 'field' }, h('span', { class: 'field__label' }, 'Where does it go?'), h('div', { class: 'chips' }, placeChips.map(([, btn]) => btn))),
      h('div', { class: 'details__bar' }, submit),
    );
    form.sync = sync;
    sync();
    return form;
  }

  let details = null;
  function showDetails() {
    details = buildDetails();
    clear(body).append(details);
  }

  async function submitAdd() {
    if (state.busy || state.bestBefore === null) return;
    state.busy = true;
    setError('');
    details.sync();
    try {
      if (!state.product) {
        const name = state.draftName.trim();
        if (!name) throw new Error('Give this item a name first.');
        const unitId = ctx.data.units.find((u) => u.name === 'Piece')?.id ?? ctx.data.units[0]?.id;
        const created = await api.createProduct({ name, placeId: state.placeId, unitId });
        state.product = { id: created.created_object_id, name }; // kept, so a retry never creates it twice
      }
      if (state.pendingBarcode) {
        await api.addBarcode(state.product.id, state.pendingBarcode);
        state.pendingBarcode = '';
      }
      const result = await api.add(state.product.id, { amount: state.amount, bestBefore: state.bestBefore, placeId: state.placeId });
      const transactionId = transactionOf(result);
      const placeName = ctx.data.places.find((p) => p.id === state.placeId)?.name ?? '';
      const message = `Added ${formatAmount(state.amount)} ${state.product.name} to ${placeName}`;
      const hashAtAdd = location.hash;
      // The stock is saved. If refreshing fails, say so, but never treat the add as failed.
      let refreshed = true;
      await ctx.refresh({ quiet: true }).catch(() => { refreshed = false; });
      toast(refreshed ? message : `${message}. Saved, but the list couldn’t refresh.`, transactionId ? { label: 'Undo', onAction: () => undoAdd(transactionId, hashAtAdd) } : {});
      Object.assign(state, { product: null, draftName: '', bestBefore: null, amount: 1, busy: false });
      searchInput.value = '';
      setNote('Added. Scan or find the next one.');
      showFinder();
    } catch (err) {
      state.busy = false;
      setError(err.message);
      details.sync();
    }
  }

  async function undoAdd(transactionId, hashAtAdd) {
    try {
      await api.undo(transactionId);
      await ctx.refresh({ quiet: location.hash !== hashAtAdd });
      toast('Undone');
    } catch (err) {
      toast(err.message);
    }
  }

  // ---- mount -------------------------------------------------------------------------------

  root.append(pageHead('Add', 'Scan a barcode or search, then set the date.'), h('div', { class: 'add' }, scanPanel, errorEl, noteEl, body));

  const preset = productId ? activeProducts.find((p) => p.id === productId) : null;
  if (preset) chooseProduct(preset);
  else showFinder();

  return () => {
    disposed = true;
    lookupToken += 1;
    scanner?.stop();
    scanner = null;
  };
}
