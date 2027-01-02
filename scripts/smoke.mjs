// Shopper smoke test: can someone find, open and price products?
// Usage: node scripts/smoke.mjs <base-url> [--light]
//   --light  production-safe: health, categories, 2 searches, 1 product (few billed Taobao calls)
// Prints a JSON report and exits 1 if any check fails.
const base = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const light = process.argv.includes('--light');
const results = [];
let failed = 0;

async function check(name, fn) {
  const t = Date.now();
  try {
    const detail = await fn();
    results.push({ name, ok: true, ms: Date.now() - t, detail });
  } catch (e) {
    failed += 1;
    results.push({ name, ok: false, ms: Date.now() - t, error: String(e.message || e) });
  }
}

async function get(path, opts = {}) {
  const res = await fetch(base + path, opts);
  const text = await res.text();
  if (!res.ok) throw new Error(`${path} -> HTTP ${res.status}: ${text.slice(0, 200)}`);
  try { return JSON.parse(text); } catch { return text; }
}

function assert(cond, msg) { if (!cond) throw new Error(msg); }

const cfg = await get('/api/config').catch(() => ({}));
const live = cfg.dataSource === 'taobao';

await check('health', async () => { const r = await get('/api/health'); assert(r.ok, 'health not ok'); return 'ok'; });

let deps = [];
await check('categories', async () => {
  const r = await get('/api/catalog/categories');
  deps = r.departments;
  assert(deps.length >= 15, `only ${deps.length} departments`);
  const thin = deps.filter((d) => d.children.length < 4).map((d) => d.id);
  assert(!thin.length, `departments with <4 subcategories: ${thin}`);
  return `${deps.length} departments, ${deps.reduce((s, d) => s + d.children.length, 0)} subcategories`;
});

// The ontology as the live site sends it (no preview-only hasProducts), for checks of the shipped
// browser code that must not depend on which sample products exist.
const ontologyOnly = () => deps.map(({ hasProducts, ...d }) => ({ ...d, children: d.children.map(({ hasProducts: _h, ...c }) => c) }));

await check('search suggestions ontology', async () => {
  // Suggestions are built in the browser from these labels, so they cost no Taobao calls.
  const all = deps.flatMap((d) => [d, ...d.children]);
  const withAlt = all.filter((c) => Array.isArray(c.alt) && c.alt.length).length;
  assert(withAlt >= 40, `only ${withAlt} categories have alternative labels`);
  const find = (word) => all.find((c) => (c.alt || []).includes(word));
  for (const [word, id] of [['sneakers', 'shoes-trainers'], ['weave', 'beauty-hair-bundles'], ['jewelry', 'acc-jewellery']]) {
    assert(find(word)?.id === id, `"${word}" does not suggest ${id}`);
  }
  const js = await get('/assets/app.js');
  assert(/role', 'combobox'/.test(js) && /role: 'listbox'/.test(js), 'search box is missing its suggestions list');
  return `${withAlt} categories with alternative labels`;
});

await check('zero-result help', async () => {
  // "Did you mean" runs in the browser from the ontology, so test the shipped code itself.
  const js = await get('/assets/app.js');
  const win = {};
  new Function('window', 'document', js)(win, { addEventListener() {} });
  const G = win.GAC;
  assert(G && G.closestCategories, 'app.js does not expose closestCategories');
  for (const [q, id] of [['sneekers', 'shoes-trainers'], ['blendr', 'app-blenders'], ['lace frontal wig', 'beauty-wigs-lace'], ['solar panel', 'solar-panels']]) {
    const ids = G.closestCategories(q, ontologyOnly(), 5).map((c) => c.id);
    assert(ids[0] === id, `"${q}" suggests ${ids.join(', ') || 'nothing'} first, not ${id}`);
  }
  const cats = await get('/api/catalog/categories');
  assert(G.excludedFor('medicine', cats.excluded), '"medicine" is not explained as excluded');
  assert(!G.excludedFor('dress', cats.excluded), '"dress" wrongly flagged as excluded');
  const featured = deps.flatMap((d) => [d, ...d.children]).filter((c) => c.featured).length;
  assert(featured >= 4, `only ${featured} featured departments to offer`);
  const shop = await get('/assets/shop.js');
  assert(/function noResults/.test(shop) && /Remove price filter/.test(shop), 'search page has no zero-result help');
  return `typos map to departments; ${featured} featured`;
});

await check('preview search suggestions skip empty departments', async () => {
  // Typeahead runs in the browser from the cached category list: test the shipped code, no Taobao calls.
  const js = await get('/assets/app.js');
  const win = {};
  new Function('window', 'document', 'localStorage', js)(win, { addEventListener() {} }, { getItem: () => null, setItem() {}, removeItem() {} });
  const G = win.GAC;
  const all = deps.flatMap((d) => [d, ...d.children.map((c) => ({ ...c, parent: d }))]);
  const byId = Object.fromEntries(all.map((c) => [c.id, c]));
  const cats = (q) => G.suggestFor(q, deps).filter((x) => x.kind === 'cat');
  let typed = 0;
  let swapped = 0;
  for (const c of all) {
    const got = cats(c.en);
    typed += 1;
    const bad = got.filter((x) => byId[x.id].hasProducts === false).map((x) => x.id);
    assert(!bad.length, `typing "${c.en}" suggests empty ${bad}`);
    assert(new Set(got.map((x) => x.id)).size === got.length, `typing "${c.en}" suggests a department twice`);
    if (c.hasProducts !== false) assert(got.some((x) => x.id === c.id), `typing "${c.en}" does not suggest stocked ${c.id}`);
    else if (c.parent && c.parent.hasProducts !== false) {
      assert(got.some((x) => x.id === c.parent.id), `typing empty "${c.en}" does not offer its department ${c.parent.id}`);
      swapped += 1;
    }
  }
  if (live) {
    assert(all.every((c) => c.hasProducts === undefined), 'live category list carries preview flags');
    assert(cats('trainers').some((x) => x.id === 'shoes-trainers'), 'live "trainers" lost Trainers');
    return `${typed} labels typed, every department suggested`;
  }
  assert(all.some((c) => c.hasProducts === false), 'sample catalogue has no empty departments to test');
  return `${typed} labels typed, no empty department suggested, ${swapped} empty subcategories point to their department`;
});

await check('typeahead always offers "search all departments"', async () => {
  // Built in the browser from the cached category list: test the shipped code, no Taobao calls.
  const js = await get('/assets/app.js');
  const win = {};
  new Function('window', 'document', 'localStorage', js)(win, { addEventListener() {} }, { getItem: () => null, setItem() {}, removeItem() {} });
  const G = win.GAC;
  const all = deps.flatMap((d) => [d, ...d.children]);
  const queries = [...all.map((c) => c.en), 'zzqx blorp', '  red   dress  ', 'x'.repeat(200)];
  let lone = 0;
  for (const q of queries) {
    const got = G.suggestFor(q, deps);
    assert(got.length >= 1 && got.length <= 7, `"${q.slice(0, 20)}" gave ${got.length} rows`);
    assert(got[0].kind === 'search' && got[0].text === q.trim().replace(/\s+/g, ' ').slice(0, 80), `"${q.slice(0, 20)}" first row is ${JSON.stringify(got[0])}`);
    assert(got.filter((x) => x.kind === 'search').length === 1, `"${q.slice(0, 20)}" has more than one search-all row`);
    if (got.length === 1) lone += 1;
  }
  assert(G.suggestFor('   ', deps).every((x) => x.kind !== 'search'), 'blank box offers a search-all row');
  assert(/item\.kind === 'search'\) scope\.value = ''/.test(js), 'search-all row does not clear the department scope');
  return `${queries.length} queries, every list starts with a search-all row (${lone} would otherwise be empty)`;
});

await check('preview skips empty departments in "Did you mean" and search scope', async () => {
  // Both are built in the browser from the cached category list: test the shipped code, no Taobao calls.
  const js = await get('/assets/app.js');
  const win = {};
  new Function('window', 'document', js)(win, { addEventListener() {} });
  const G = win.GAC;
  const all = deps.flatMap((d) => [d, ...d.children]);
  const byId = Object.fromEntries(all.map((c) => [c.id, c]));
  const queries = ['sneekers', 'boots', 'wig', 'blendr', 'solar panel', 'dress', 'phone case', 'sofa', 'fertiliser', 'baby shoes'];
  let offered = 0;
  for (const q of queries) {
    const near = G.closestCategories(q, deps, 5);
    offered += near.length;
    const bad = near.filter((c) => byId[c.id].hasProducts === false).map((c) => c.id);
    assert(!bad.length, `"${q}": Did you mean offers empty ${bad}`);
  }
  let scoped = 0;
  for (const d of deps) {
    for (const c of [d, ...d.children]) {
      const opts = G.scopeOptions(c.id, deps).map((o) => o.value);
      const bad = opts.filter((v) => v && byId[v].hasProducts === false);
      assert(!bad.length, `search scope on ${c.id} offers empty ${bad}`);
      if (c.hasProducts !== false) assert(opts.includes(c.id), `search scope on stocked ${c.id} does not offer it: ${opts}`);
      if (opts.length) scoped += 1;
    }
  }
  if (live) {
    // Live: nothing is marked empty, so every concept keeps its scope and near matches.
    assert(scoped === all.length, `live search scope missing on ${all.length - scoped} departments`);
    assert(G.closestCategories('sneekers', deps, 5)[0]?.id === 'shoes-trainers', 'live "sneekers" lost Trainers');
    return `${offered} suggestions, scope on all ${scoped} departments`;
  }
  const emptyCount = all.filter((c) => c.hasProducts === false).length;
  assert(emptyCount > 0, 'sample catalogue has no empty departments to test');
  assert(offered > 0, 'Did you mean offered nothing at all in the preview');
  const app = await get('/assets/app.js');
  assert(/sel\.value = opts\.some/.test(app), 'scope menu still selects a department it did not offer');
  return `${offered} suggestions, none empty; ${emptyCount} empty departments never offered as a scope`;
});

await check('preview hides empty featured links', async () => {
  const shop = await get('/assets/shop.js'), home = await get('/assets/home.js');
  assert(/featured && x\.hasProducts !== false/.test(shop), 'shop.js still offers featured departments with nothing behind them');
  assert(/Not in the preview yet/.test(home) && /data-empty/.test(home), 'home tiles do not mark empty preview departments');
  const cats = await get('/api/catalog/categories');
  const all = cats.departments.flatMap((d) => [d, ...d.children]);
  if (live) {
    assert(all.every((c) => c.hasProducts === undefined), 'live category list carries preview-only hasProducts');
    return 'live: no preview flags';
  }
  assert(all.every((c) => typeof c.hasProducts === 'boolean'), 'preview category list is missing hasProducts');
  const offered = all.filter((c) => c.featured && c.hasProducts);
  assert(offered.length >= 4, `only ${offered.length} stocked featured departments to offer`);
  for (const c of offered) {
    const b = await get('/api/catalog/browse/' + c.id);
    assert(b.items.length > 0, `${c.id} offered as featured but is empty`);
  }
  const hidden = all.filter((c) => c.featured && !c.hasProducts).map((c) => c.id);
  for (const id of hidden) {
    const b = await get('/api/catalog/browse/' + id);
    assert(b.items.length === 0, `${id} hidden from featured but has products`);
  }
  return `${offered.length} featured offered` + (hidden.length ? `, hidden: ${hidden.join(', ')}` : '');
});

await check('empty department offers a way on', async () => {
  const shop = await get('/assets/shop.js');
  assert(/function wayOn/.test(shop) && /data-way-on/.test(shop) && /See all /.test(shop), 'empty department page has no way on');
  if (live) return 'shop.js offers parent and nearby departments'; // live browse is billed: skip the API part
  // Preview: find an empty subcategory whose department has sample products; its page must point to them.
  for (const d of deps) {
    const dep = await get('/api/catalog/browse/' + d.id);
    const empty = dep.subcategories.find((s) => s.hasProducts === false);
    if (!dep.items.length || !empty) continue;
    const r = await get('/api/catalog/browse/' + empty.id);
    assert(r.sample && r.items.length === 0, `${empty.id} says it is empty but has products`);
    assert(r.category.parent && r.category.parent.id === d.id && r.category.parent.hasProducts === true, `${empty.id} page does not say ${d.id} has products`);
    const near = r.subcategories.filter((s) => s.id !== empty.id && s.hasProducts);
    for (const s of near) {
      const b = await get('/api/catalog/browse/' + s.id);
      assert(b.items.length > 0, `${s.id} says it has products but is empty`);
    }
    return `${empty.id} → ${d.id}` + (near.length ? ' + ' + near.map((s) => s.id).join(', ') : '');
  }
  throw new Error('no department with both stocked and empty sample subcategories to test');
});

await check('empty pages explain the preview', async () => {
  // Runs the shipped emptyNotice on every ontology concept: no Taobao calls.
  const js = await get('/assets/app.js'), shop = await get('/assets/shop.js');
  assert(/G\.emptyNotice\(p, r\)/.test(shop) && /data-preview-empty/.test(shop), 'shop.js does not use emptyNotice');
  const win = {};
  new Function('window', 'document', js)(win, { addEventListener() {} });
  const G = win.GAC;
  const all = deps.flatMap((d) => [d, ...d.children]);
  assert(all.length > 100, `only ${all.length} concepts to test`);
  for (const c of all) {
    const cat = { id: c.id, en: c.en };
    const pv = G.emptyNotice({ q: '', c: c.id }, { sample: true, category: cat, items: [] });
    assert(pv.preview && pv.title.toLowerCase().includes(c.en.toLowerCase()) && /preview/i.test(pv.title), `${c.id}: preview title "${pv.title}"`);
    assert(pv.text.includes(c.en) && /live Taobao search/.test(pv.text), `${c.id}: preview text does not name it or live search`);
    const lv = G.emptyNotice({ q: '', c: c.id }, { sample: false, category: cat, items: [] });
    assert(!lv.preview && !/preview|sample/i.test(lv.title + lv.text), `${c.id}: live page mentions the preview`);
  }
  for (const [en, want] of [['USB drives and storage', 'No USB drives and storage in the preview yet'], ['Wi-Fi and networking', 'No Wi-Fi and networking in the preview yet'],
    ['T-shirts and tops', 'No T-shirts and tops in the preview yet'], ["Women's clothing", "No women's clothing in the preview yet"], ['Tools, DIY and solar', 'No tools, DIY and solar in the preview yet']]) {
    const t = G.emptyNotice({ q: '' }, { sample: true, category: { en } }).title;
    assert(t === want, `"${en}" reads "${t}"`);
  }
  const sq = G.emptyNotice({ q: 'blue kettle', c: '' }, { sample: true, items: [] });
  assert(sq.title === 'No sample products match “blue kettle”' && /runs on Taobao itself/.test(sq.text), `preview search: ${sq.title}`);
  const sf = G.emptyNotice({ q: 'dress', c: '', max: '1' }, { sample: true, items: [] });
  assert(/at this price/.test(sf.title) && /price filter/.test(sf.text), `preview price filter: ${sf.title}`);
  const ls = G.emptyNotice({ q: 'blue kettle', c: '' }, { sample: false, items: [] });
  assert(ls.title === 'No products found for “blue kettle”', `live search title changed: ${ls.title}`);
  if (live) return `${all.length} concepts; live wording unchanged`;
  // Preview: a real empty department response gets the named notice.
  const empty = all.find((c) => c.hasProducts === false);
  const r = await get('/api/catalog/browse/' + empty.id);
  assert(r.sample && !r.items.length, `${empty.id} should be empty in the preview`);
  const n = G.emptyNotice({ q: '', c: empty.id }, r);
  assert(n.title === `No ${G.lowerLabel(empty.en)} in the preview yet`, `${empty.id}: "${n.title}"`);
  return `${all.length} concepts; e.g. "${n.title}"`;
});

await check('home tiles put featured departments first', async () => {
  // Runs the shipped tileOrder on the real category list (cached ontology, no Taobao calls), in both modes.
  const js = await get('/assets/app.js'), home = await get('/assets/home.js');
  assert(/G\.tile(Order|Groups)\(deps\)/.test(home) && /var order = tileOrder\(deps\)/.test(js), 'home.js does not order tiles with tileOrder');
  const win = {};
  new Function('window', 'document', js)(win, { addEventListener() {} });
  const G = win.GAC;
  const feat = (d) => !!d.featured || d.children.some((c) => c.featured);
  const stocked = (d) => d.hasProducts !== false;
  const order = G.tileOrder(deps);
  assert(order.length === deps.length && new Set(order.map((d) => d.id)).size === deps.length, 'tiles lost or repeated a department');
  const want = deps.filter((d) => stocked(d) && feat(d)).map((d) => d.id);
  assert(want.length >= 3, `only ${want.length} stocked featured departments`);
  const lead = order.slice(0, want.length).map((d) => d.id);
  assert(lead.join() === want.join(), `first tiles ${lead.join()} should be ${want.join()}`);
  const firstEmpty = order.findIndex((d) => !stocked(d));
  assert(firstEmpty < 0 || order.slice(firstEmpty).every((d) => !stocked(d)), 'a stocked department comes after an empty one');
  // Without hasProducts (live mode), featured still lead: including a department featured only through a subcategory.
  const bare = deps.map(({ hasProducts, ...d }) => ({ ...d, children: d.children.map(({ hasProducts: _h, ...c }) => c) }));
  const lo = G.tileOrder(bare), nf = bare.filter(feat).length;
  assert(lo.slice(0, nf).every(feat) && !lo.slice(nf).some(feat), 'live order does not lead with featured departments');
  assert(bare.some((d) => !d.featured && feat(d)), 'no department is featured through a subcategory (test lost its case)');
  return `first: ${lead.join(', ')}`;
});

await check('home tiles show a Featured departments heading', async () => {
  // Runs the shipped tileGroups on the real category list (cached ontology, no Taobao calls), in both modes.
  const js = await get('/assets/app.js'), home = await get('/assets/home.js');
  assert(/G\.tileGroups\(deps\)/.test(home) && /tile-group-title/.test(home) && /aria-labelledby/.test(home), 'home.js does not render labelled tile groups');
  const win = {};
  new Function('window', 'document', js)(win, { addEventListener() {} });
  const G = win.GAC;
  const feat = (d) => d.hasProducts !== false && (!!d.featured || d.children.some((c) => c.featured));
  const flat = (gs) => gs.flatMap((g) => g.items.map((d) => d.id)).join();
  for (const [mode, list] of [['this mode', deps], ['no hasProducts', deps.map(({ hasProducts, ...d }) => d)]]) {
    const gs = G.tileGroups(list);
    assert(gs.length === 2 && gs[0].title === 'Featured departments' && gs[1].title === 'More departments', `${mode}: groups ${gs.map((g) => g.title).join('|')}`);
    assert(gs[0].items.every(feat) && !gs[1].items.some(feat), `${mode}: a tile is in the wrong group`);
    assert(flat(gs) === G.tileOrder(list).map((d) => d.id).join(), `${mode}: groups lost, repeated or reordered a tile`);
  }
  // Nothing featured, or everything featured: one untitled grid, no empty heading.
  const none = G.tileGroups(deps.map((d) => ({ ...d, featured: false, children: d.children.map((c) => ({ ...c, featured: false })) })));
  assert(none.length === 1 && !none[0].title && none[0].items.length === deps.length, 'no featured departments should give one untitled group');
  assert(G.tileGroups([]).length === 0, 'no departments should give no groups');
  const gs = G.tileGroups(deps);
  return `${gs[0].items.length} featured, ${gs[1].items.length} more`;
});

await check('shop the department link', async () => {
  // A search that names a department outright offers its page above the results; built from the ontology, no API calls.
  const js = await get('/assets/app.js');
  const win = {};
  new Function('window', 'document', js)(win, { addEventListener() {} });
  const G = win.GAC;
  assert(G && G.departmentFor, 'app.js does not expose departmentFor');
  for (const [q, id] of [['black trainers', 'shoes-trainers'], ['Sneakers', 'shoes-trainers'], ['solar panels 200w', 'solar-panels'], ['blenders', 'app-blenders'], ['lace frontal wig', 'beauty-wigs-lace'], ['red dresses', 'women-dresses'],
    // One plain word for a whole department (ontology altLabels), while more specific labels still win.
    ['kitchen', 'kitchen'], ['phone', 'phones'], ['phones', 'phones'], ['hair', 'beauty'], ['solar', 'solar'], ['dog', 'pets'],
    ['kitchen appliances', 'app-kitchen'], ['phone case', 'phones-cases'], ['hair dryer', 'app-hairdryers'], ['laptop bag', 'comp-laptop-acc'],
    // Kids' shoes and furniture concepts: the shoe or furniture word wins over "baby" or "kids" alone.
    ['baby shoes', 'shoes-kids'], ['kids shoes', 'shoes-kids'], ['school shoes', 'shoes-kids'], ['shoes', 'shoes'], ['baby', 'baby'],
    ['office chair', 'home-furniture'], ['sofa', 'home-furniture'], ['dining table', 'home-furniture'], ['desk lamp', 'home-lighting']]) {
    const d = G.departmentFor(q, deps);
    assert(d?.id === id, `"${q}" offers ${d?.id || 'nothing'}, not ${id}`);
  }
  for (const q of ['sneekers', 'xyzzy', 'a', '']) assert(!G.departmentFor(q, deps), `"${q}" wrongly offers a department`);
  const shop = await get('/assets/shop.js');
  const html = await get('/shop.html');
  assert(/function shopDepartment/.test(shop) && /G\.departmentFor\(p\.q/.test(shop), 'search page does not offer the department');
  assert(/else if \(!p\.c\) shopDepartment\(p\)/.test(shop), 'department link not limited to searches outside a department');
  assert(/id="dept-link"[^>]*hidden/.test(html), 'shop.html has no hidden department link slot');
  return 'searches naming a department link to it';
});

await check('result counts read naturally', async () => {
  // "1 product on this page", never "1 products"; large Taobao totals get thousands separators.
  const js = await get('/assets/app.js');
  const win = {};
  new Function('window', 'document', js)(win, { addEventListener() {} });
  const G = win.GAC;
  assert(G && G.resultsCount && G.plural, 'app.js does not expose resultsCount/plural');
  for (const [shown, total, want] of [[1, 1, '1 product on this page'], [1, 0, '1 product on this page'], [2, undefined, '2 products on this page'], [40, 12345, '12,345 products'], [40, 40, '40 products on this page'], [0, 0, '']]) {
    const got = G.resultsCount(shown, total);
    assert(got === want, `resultsCount(${shown}, ${total}) gave "${got}", not "${want}"`);
  }
  assert(G.plural(1, 'suggestion') === '1 suggestion' && G.plural(3, 'suggestion') === '3 suggestions', 'suggestion count not pluralised');
  const shop = await get('/assets/shop.js');
  assert(/G\.resultsCount\(r\.items\.length, r\.total\)/.test(shop) && !/products on this page/.test(shop), 'search page does not use resultsCount');
  return 'singular and plural counts';
});

await check('department icons', async () => {
  // Each department names its pictogram in the ontology; app.js draws it as inline SVG (no images, no API calls).
  const js = await get('/assets/app.js');
  const win = {};
  new Function('window', 'document', js)(win, { addEventListener() {} });
  const G = win.GAC;
  assert(G && G.iconPath && G.DEPT_ICONS, 'app.js does not expose department icons');
  const missing = deps.filter((d) => !d.icon || !G.DEPT_ICONS[d.icon]).map((d) => d.id);
  assert(!missing.length, `departments without a drawn icon: ${missing}`);
  for (const [k, d] of Object.entries(G.DEPT_ICONS)) assert(/^M[\d .,\-a-zA-Z]+$/.test(d) && !/NaN|undefined/.test(d), `bad path for ${k}`);
  const home = await get('/assets/home.js');
  assert(/deptIcon\(d\.icon/.test(home), 'home tiles do not show department icons');
  assert(/megahead[^\n]*deptIcon\(d\.icon/.test(js), 'All categories menu does not show department icons');
  return `${deps.length} departments with icons`;
});

await check('active filter chips', async () => {
  // Chips are built in the browser from the URL, so test the shipped code itself.
  const js = await get('/assets/app.js');
  const win = {};
  new Function('window', 'document', js)(win, { addEventListener() {} });
  const G = win.GAC;
  assert(G && G.activeFilters, 'app.js does not expose activeFilters');
  const sub = { id: 'shoes-trainers', en: 'Trainers', parent: { id: 'shoes', en: 'Shoes' } };
  const f = G.activeFilters({ q: '', c: 'shoes-trainers', sort: 'price_asc', min: '10', max: '50' }, sub);
  assert(f.map((x) => x.key).join() === 'c,price,sort', `chips were ${f.map((x) => x.key)}`);
  assert(f[0].remove.c === 'shoes', 'removing a subcategory does not go back to its department');
  assert(f[1].label === '$10 – $50' && f[1].remove.min === '' && f[1].remove.max === '', `price chip ${f[1].label}`);
  assert(G.activeFilters({ q: 'x', max: '20' }, null)[0].label === 'Under $20', 'max-only price chip wrong');
  assert(!G.activeFilters({ q: 'dress', sort: 'relevance' }, null).length, 'default search shows chips');
  assert(!G.activeFilters({ c: 'shoes', sort: 'best' }, { id: 'shoes', en: 'Shoes', parent: null }).length, 'default department shows chips');
  const shop = await get('/assets/shop.js');
  const page = await fetch(base + '/shop.html').then((r) => r.text());
  assert(/function filterChips/.test(shop) && /id="active-filters"/.test(page), 'search page has no filter chips');
  return 'category, price and sort chips each removable';
});

await check('remembered sort and price', async () => {
  // Kept in sessionStorage and applied to the URL before the single listing request: test the shipped code.
  const js = await get('/assets/app.js');
  const store = {};
  const win = {};
  new Function('window', 'document', 'sessionStorage', js)(win, { addEventListener() {} },
    { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } });
  const P = win.GAC && win.GAC.listPrefs;
  assert(P, 'app.js does not expose listPrefs');
  P.save({ q: 'dress', sort: 'price_asc', min: '10', max: '', page: 3 });
  const saved = P.read();
  assert(saved.sort === 'price_asc' && saved.min === '10' && saved.max === '' && !('q' in saved), `saved ${JSON.stringify(saved)}`);
  const a = P.apply({ q: 'shoes', c: '', sort: '', min: '', max: '', page: 1 }, saved);
  assert(a.remembered && a.sort === 'price_asc' && a.min === '10' && a.q === 'shoes', 'new search does not keep the last sort and price');
  assert(P.apply({ c: 'beauty', sort: 'best', min: '', max: '' }, saved).sort === 'best', 'remembered values override the URL');
  assert(!P.apply({ q: '', c: '', sort: '', min: '', max: '' }, saved).remembered, 'applied on the all-departments page');
  P.save({ q: 'shoes', sort: '', min: '', max: '' });
  assert(!P.apply({ q: 'bag', sort: '', min: '', max: '' }, P.read()).remembered, 'cleared filters still remembered');
  const junk = P.clean({ sort: 'evil', min: '-5', max: 'abc' });
  assert(!junk.sort && !junk.min && !junk.max, 'bad stored values not discarded');
  const shop = await get('/assets/shop.js');
  assert(/listPrefs\.apply/.test(shop) && /listPrefs\.save/.test(shop), 'listing page does not use remembered filters');
  return 'kept across searches, cleared when removed, URL wins';
});

await check('recently viewed products', async () => {
  // Kept in localStorage from data the product page already loaded, so the row costs no API calls.
  const js = await get('/assets/app.js');
  const store = {};
  const win = {};
  new Function('window', 'document', 'localStorage', js)(win, { addEventListener() {} },
    { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } });
  const V = win.GAC && win.GAC.viewed;
  assert(V && V.add && V.read && V.clear && V.section, 'app.js does not expose viewed');
  for (let i = 1; i <= 14; i++) V.add({ id: 'p' + i, title: 'Item ' + i, images: ['https://img.alicdn.com/x' + i + '.jpg'], priceUsd: i, sales: 999 });
  let list = V.read();
  assert(list.length === 12 && list[0].id === 'p14', `kept ${list.length}, newest ${list[0] && list[0].id}`);
  assert(!('sales' in list[0]), 'sold counts stored (they go stale)');
  V.add({ id: 'p5', title: 'Item 5', images: [], priceUsd: 5 });
  list = V.read();
  assert(list[0].id === 'p5' && list.filter((x) => x.id === 'p5').length === 1, 'viewing again does not move it to the front once');
  assert(!V.read('p5').some((x) => x.id === 'p5'), 'current product not excluded');
  V.add({ id: '<script>', title: 'x', priceUsd: 1 }); V.add({ id: 'ok1', title: '', priceUsd: 1 }); V.add({ id: 'ok2', title: 'x', priceUsd: -3 });
  assert(V.read()[0].id === 'p5', 'bad products stored');
  store.gac_recent_products_v1 = JSON.stringify([{ id: 'z', title: 'Z', priceUsd: 2, image: 'javascript:alert(1)' }, 'junk', null]);
  const r = V.read();
  assert(r.length === 1 && r[0].image === null, `stored junk not cleaned: ${JSON.stringify(r)}`);
  store.gac_recent_products_v1 = '{not json';
  assert(V.read().length === 0, 'broken storage not tolerated');
  V.add({ id: 'a', title: 'A', priceUsd: 1 }); V.clear();
  assert(V.read().length === 0, 'clear did not forget');
  const home = await get('/assets/home.js');
  const prod = await get('/assets/product.js');
  const page = await fetch(base + '/').then((x) => x.text());
  assert(/viewed\.section\(/.test(home) && /id="recent-home"/.test(page), 'home page has no recently viewed row');
  assert(/viewed\.add\(p\)/.test(prod) && /viewed\.section\(p\.id/.test(prod), 'product page does not record or show recently viewed');
  return 'newest first, max 12, deduped, junk discarded, clearable';
});

await check('clear recent searches', async () => {
  // Recent searches live in localStorage; the last row of the suggestions list forgets them.
  const js = await get('/assets/app.js');
  const key = 'gac_recent_searches_v1';
  const store = { [key]: JSON.stringify(['wig', 'solar panel']), other: 'keep' };
  const win = {};
  const events = [];
  new Function('window', 'document', 'localStorage', js)(win, { addEventListener() {}, dispatchEvent: (e) => events.push(e.type) },
    { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } });
  const G = win.GAC;
  assert(G && G.suggestFor && G.clearRecentSearches, 'app.js does not expose suggestFor and clearRecentSearches');
  const kinds = (q) => G.suggestFor(q, deps).map((x) => x.kind).join();
  assert(kinds('') === 'recent,recent,clear', `empty search box suggests ${kinds('')}`);
  assert(!/clear/.test(kinds('wi')), 'clear offered among suggestions while typing');
  G.clearRecentSearches();
  assert(!G.recentSearches().length && kinds('') === '', 'searches not forgotten, or clear offered with nothing to clear');
  assert(store.other === 'keep', 'clearing removed something else');
  const shop = await get('/assets/shop.js');
  assert(events.includes('gac:recent-cleared') && /gac:recent-cleared/.test(shop), 'results page keeps showing cleared searches');
  return 'offered under recent searches only, forgets them all, nothing else';
});

await check('compact phone header', async () => {
  // The preview notice can be hidden for the visit (sessionStorage); the bars are one line on phones.
  const js = await get('/assets/app.js');
  const store = {};
  const win = {};
  new Function('window', 'document', 'sessionStorage', js)(win, { addEventListener() {} },
    { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } });
  const N = win.GAC && win.GAC.notices;
  assert(N && N.hide && N.hidden, 'app.js does not expose notices');
  assert(!N.hidden('preview'), 'preview notice hidden before the shopper hid it');
  N.hide('preview'); N.hide('preview'); N.hide('<evil>');
  assert(N.hidden('preview') && N.read().length === 1, `hidden list ${JSON.stringify(N.read())}`);
  store.gac_hidden_notices_v1 = '{not json';
  assert(!N.hidden('preview'), 'broken storage not tolerated');
  assert(/pclose/.test(js) && /aria-label': 'Hide this notice'/.test(js), 'preview notice has no labelled hide button');
  assert(/notices\.hidden\('preview'\)/.test(js), 'header ignores a hidden preview notice');
  const css = await get('/assets/app.css');
  const phone = css.slice(css.indexOf('@media (max-width:640px)'));
  assert(phone.length > 30 && /\.topbar \.more/.test(phone) && /white-space:nowrap/.test(phone) && /form\.search\{order:3/.test(phone), 'phone header rules missing');
  assert(css.indexOf('@media (max-width:640px)') > css.indexOf('header.site .row{display:flex'), 'phone header rules come before the base rules and lose');
  return 'notice hidable for the visit, one-line bars and one header row on phones';
});

await check('search inside a department', async () => {
  // The header scope and the "In Shoes" chip are built in the browser from the ontology: test the shipped code.
  const js = await get('/assets/app.js');
  const win = {};
  new Function('window', 'document', js)(win, { addEventListener() {} });
  const G = win.GAC;
  assert(G && G.scopeOptions, 'app.js does not expose scopeOptions');
  const opts = G.scopeOptions('shoes-trainers', ontologyOnly()).map((o) => o.value);
  assert(opts.join() === ',shoes,shoes-trainers', `scope options for a subcategory were ${opts}`);
  assert(G.scopeOptions('shoes', ontologyOnly()).map((o) => o.value).join() === ',shoes', 'scope options for a department wrong');
  assert(!G.scopeOptions('nope', ontologyOnly()).length, 'unknown department offered as a scope');
  const chip = G.activeFilters({ q: 'boots', c: 'shoes', sort: '', min: '', max: '' }, { id: 'shoes', en: 'Shoes', parent: null });
  assert(chip.length === 1 && chip[0].label === 'In Shoes' && chip[0].remove.c === '', `search-within chip ${JSON.stringify(chip)}`);
  const shop = await get('/assets/shop.js');
  assert(/'&c='/.test(shop) && /Search all departments for/.test(shop), 'listing page does not search inside a department');
  if (light) return 'scope picker and chip (API skipped in light mode)';
  // One search, still one Taobao call: the department's Chinese label narrows the query.
  const term = live ? 'boots' : 'wig';
  const inDept = await get(`/api/catalog/search?q=${term}&c=${live ? 'shoes' : 'beauty'}`);
  assert(inDept.within && inDept.within.id === (live ? 'shoes' : 'beauty'), 'search did not echo its department');
  assert(inDept.items.length > 0, 'no results inside the department');
  if (live) assert(inDept.queryZh.startsWith('鞋靴 '), `Taobao query not scoped: ${inDept.queryZh}`);
  else {
    const elsewhere = await get(`/api/catalog/search?q=${term}&c=kitchen`);
    assert(elsewhere.items.length === 0, `"${term}" found ${elsewhere.items.length} items in Kitchen`);
  }
  const unknown = await get(`/api/catalog/search?q=${term}&c=not-a-department`);
  assert(unknown.within === null && unknown.items.length > 0, 'unknown department breaks search');
  return `${inDept.items.length} results inside ${inDept.within.en}`;
});

const terms = live ? ['wireless earbuds', 'human hair wig', 'dress', 'air fryer', 'trainers', 'phone case'] : ['earbuds', 'wig', 'dress', 'blender', 'phone case', 'backpack'];
let firstId = null;
for (const term of light ? terms.slice(0, 2) : terms) {
  await check(`search "${term}"`, async () => {
    const r = await get('/api/catalog/search?q=' + encodeURIComponent(term));
    assert(r.items.length > 0, 'no results');
    const bad = r.items.filter((i) => !i.title || !(i.priceUsd > 0));
    assert(!bad.length, `${bad.length} results missing title or price`);
    firstId = firstId || r.items[0].id;
    if (live) {
      const noImg = r.items.filter((i) => !i.image).length;
      assert(noImg <= r.items.length / 2, `${noImg}/${r.items.length} results without images`);
      const chinese = r.items.filter((i) => /[㐀-鿿]/.test(i.title)).length;
      assert(chinese <= r.items.length / 2, `${chinese}/${r.items.length} titles still in Chinese (translation key missing?)`);
    }
    firstId = firstId || r.items[0].id;
    return `${r.items.length} results`;
  });
}

if (!light) {
  for (const d of deps) {
    await check(`browse ${d.id}`, async () => {
      const r = await get('/api/catalog/browse/' + d.id);
      if (live) assert(r.items.length > 0, 'empty department');
      return `${r.items.length} items`;
    });
  }
  await check('sorted and filtered search', async () => {
    const r = await get('/api/catalog/search?q=' + encodeURIComponent(terms[0]) + '&sort=price_asc&min=1&max=500');
    const prices = r.items.map((i) => i.priceUsd);
    if (!live) assert([...prices].sort((a, b) => a - b).join() === prices.join(), 'price sort not ascending');
    return `${r.items.length} items`;
  });
  await check('home rows', async () => {
    const rows = await get('/api/catalog/home');
    assert(rows.length > 0, 'no home rows');
    return `${rows.length} rows`;
  });
}

await check('product page data', async () => {
  assert(firstId, 'no product to open');
  const p = await get('/api/catalog/products/' + encodeURIComponent(firstId));
  assert(p.title && p.priceUsd > 0, 'missing title or price');
  assert(p.weightKg > 0, 'missing weight');
  return `${p.title.slice(0, 40)} · $${p.priceUsd}`;
});

await check('cart quote', async () => {
  const q = await get('/api/catalog/quote', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ method: 'sea', items: [{ productId: firstId, qty: 1 }] }) });
  assert(q.total > 0, 'no total');
  return `$${q.total}`;
});

for (const page of ['/', '/shop.html', '/shop.html?q=dress', '/shop.html?c=beauty', '/product.html?id=x', '/cart.html', '/order.html', '/assets/app.js', '/assets/shop.js', '/assets/app.css']) {
  await check(`page ${page}`, async () => {
    const res = await fetch(base + page);
    assert(res.ok, `HTTP ${res.status}`);
    return 'ok';
  });
}

console.log(JSON.stringify({ base, mode: live ? 'live' : 'sample', light, passed: results.length - failed, failed, results }, null, 2));
process.exit(failed ? 1 : 0);
