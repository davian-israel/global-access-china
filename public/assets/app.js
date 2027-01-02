/* Global-AccessChina storefront: shared helpers. All text from Taobao is inserted with
   textContent (never innerHTML) so seller content cannot inject scripts. */
(function () {
  'use strict';

  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'text') el.textContent = v;
        else if (k === 'class') el.className = v;
        else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? '' : v);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c === null || c === undefined || c === false) continue;
      if (Array.isArray(c)) c.forEach(function (x) { if (x) el.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); });
      else el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return el;
  }

  function api(path, opts) {
    opts = opts || {};
    var init = { method: opts.method || 'GET', headers: { Accept: 'application/json' } };
    if (opts.body) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
    if (opts.auth) init.headers.Authorization = opts.auth;
    return fetch('/api' + path, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (b) {
        if (!r.ok) { var e = new Error(Array.isArray(b.message) ? b.message.join(' ') : b.message || ('Error ' + r.status)); e.status = r.status; throw e; }
        return b;
      });
    });
  }

  function money(n) { return '$' + Number(n || 0).toFixed(2); }
  function qs(name) { return new URLSearchParams(location.search).get(name); }

  var CART_KEY = 'gac_cart_v1';
  var cart = {
    read: function () { try { return JSON.parse(localStorage.getItem(CART_KEY) || '[]'); } catch (e) { return []; } },
    write: function (items) { try { localStorage.setItem(CART_KEY, JSON.stringify(items)); } catch (e) {} updateCartCount(); },
    add: function (item) {
      var items = cart.read();
      var hit = items.find(function (x) { return x.productId === item.productId && (x.skuId || null) === (item.skuId || null); });
      if (hit) hit.qty = Math.min(99, hit.qty + item.qty); else items.push(item);
      cart.write(items);
    },
    count: function () { return cart.read().reduce(function (s, x) { return s + x.qty; }, 0); },
    clear: function () { cart.write([]); }
  };

  function updateCartCount() {
    var el = document.getElementById('cart-count');
    if (el) el.textContent = String(cart.count());
  }

  var configPromise = null;
  function config() { if (!configPromise) configPromise = api('/config').catch(function () { return { dataSource: 'sample', checkoutEnabled: false }; }); return configPromise; }

  function globeSvg() {
    var ns = 'http://www.w3.org/2000/svg';
    var s = document.createElementNS(ns, 'svg');
    s.setAttribute('width', '22'); s.setAttribute('height', '22'); s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', '#fff'); s.setAttribute('stroke-width', '2'); s.setAttribute('aria-hidden', 'true');
    ['M3 12h18', 'M12 3a14 14 0 0 1 0 18', 'M12 3a14 14 0 0 0 0 18'].forEach(function (d) { var p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); s.appendChild(p); });
    var c = document.createElementNS(ns, 'circle'); c.setAttribute('cx', '12'); c.setAttribute('cy', '12'); c.setAttribute('r', '9'); s.appendChild(c);
    return s;
  }

  function header() {
    var mount = document.getElementById('site-header');
    if (!mount) return;
    var q = qs('q') || '';
    // One line on phones: the "coming soon" part is dropped below 640px (CSS .more).
    mount.appendChild(h('div', { class: 'topbar' }, 'Shipping now to Ghana', h('span', { class: 'more', text: ' · Nigeria, Kenya and the Caribbean coming soon' })));
    var preview = h('div', { class: 'preview', id: 'preview-banner', role: 'note', hidden: true },
      h('span', { class: 'ptext' }, 'Preview:', h('span', { class: 'more', text: ' these are' }), ' sample products.', h('span', { class: 'more', text: ' Live Taobao products and checkout switch on soon.' }), h('span', { class: 'less', text: ' Checkout soon.' })),
      h('button', { type: 'button', class: 'pclose', 'aria-label': 'Hide this notice', title: 'Hide this notice', text: '×', onclick: function () { notices.hide('preview'); preview.hidden = true; var i = document.getElementById('q'); if (i) i.focus(); } }));
    mount.appendChild(preview);
    var input = h('input', { id: 'q', type: 'search', name: 'q', value: q, placeholder: 'Search in English, e.g. wireless earbuds', autocomplete: 'off' });
    mount.appendChild(h('header', { class: 'site' }, h('div', { class: 'wrap row' },
      h('a', { class: 'brand', href: '/' }, h('span', { class: 'mark' }, globeSvg()), h('span', null, 'Global-Access', h('span', { class: 'c', text: 'China' }))),
      searchForm(input),
      h('a', { class: 'btn ghost track', href: '/order.html', 'aria-label': 'Track order' }, 'Track', h('span', { class: 'more', text: '\u00a0order' })),
      h('a', { class: 'cartlink', href: '/cart.html' }, 'Cart (', h('span', { id: 'cart-count', text: '0' }), ')')
    )));
    mount.appendChild(categoryBar());
    updateCartCount();
    config().then(function (c) { if (c.dataSource === 'sample' && !notices.hidden('preview')) preview.hidden = false; });
  }

  /* Notices the shopper has hidden, remembered for this visit only (sessionStorage), so a new
     visit shows them again. Only known notice ids are stored. */
  var NOTICE_KEY = 'gac_hidden_notices_v1';
  var NOTICE_IDS = ['preview'];
  var notices = {
    read: function () { try { var v = JSON.parse(sessionStorage.getItem(NOTICE_KEY) || '[]'); return Array.isArray(v) ? v.filter(function (x) { return NOTICE_IDS.indexOf(x) >= 0; }) : []; } catch (e) { return []; } },
    hidden: function (id) { return notices.read().indexOf(id) >= 0; },
    hide: function (id) {
      if (NOTICE_IDS.indexOf(id) < 0) return;
      var list = notices.read(); if (list.indexOf(id) < 0) list.push(id);
      try { sessionStorage.setItem(NOTICE_KEY, JSON.stringify(list)); } catch (e) {}
    }
  };

  /* Search suggestions as you type: departments from the category ontology (already loaded for the
     menu) and this browser's recent searches. No extra API calls, so no Taobao cost. */
  var RECENT_KEY = 'gac_recent_searches_v1';
  var recent = {
    read: function () { try { var r = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(r) ? r.filter(function (x) { return typeof x === 'string'; }) : []; } catch (e) { return []; } },
    add: function (q) {
      q = String(q || '').trim().slice(0, 80);
      if (!q) return;
      var list = recent.read().filter(function (x) { return x.toLowerCase() !== q.toLowerCase(); });
      list.unshift(q);
      try { localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 8))); } catch (e) {}
    },
    /** Forget every search, and tell the page so any list of them on screen goes too. */
    clear: function () {
      try { localStorage.removeItem(RECENT_KEY); } catch (e) {}
      document.dispatchEvent(new CustomEvent('gac:recent-cleared'));
    }
  };

  function words(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean); }

  /** Score how well the typed words match a concept's labels: every typed word must start a label word. */
  function matchScore(typed, labels) {
    var best = 0;
    labels.forEach(function (label, i) {
      var lw = words(label);
      var ok = typed.every(function (t) { return lw.some(function (w) { return w.indexOf(t) === 0 || (t.length > 3 && w.indexOf(t.replace(/s$/, '')) === 0); }); });
      if (!ok) return;
      var score = (i === 0 ? 3 : 2) + (label.toLowerCase().indexOf(typed.join(' ')) === 0 ? 2 : 0);
      if (score > best) best = score;
    });
    return best;
  }

  /** Score every concept in the ontology (preferred label plus altLabels) with `scorer`, best first. */
  function rankConcepts(deps, scorer) {
    var hits = [];
    deps.forEach(function (d) {
      var s = scorer([d.en].concat(d.alt || []));
      if (s) hits.push({ kind: 'cat', id: d.id, text: d.en, sub: 'Department', score: s + 0.5, empty: d.hasProducts === false });
      d.children.forEach(function (c) {
        var cs = scorer([c.en].concat(c.alt || []));
        if (cs) hits.push({ kind: 'cat', id: c.id, text: c.en, sub: 'in ' + d.en, score: cs, empty: c.hasProducts === false, parent: d });
      });
    });
    return hits.sort(function (a, b) { return b.score - a.score; });
  }

  function suggestFor(q, deps) {
    var typed = words(q);
    var out = [];
    var rec = recent.read();
    if (!typed.length) {
      if (!rec.length) return [];
      return rec.slice(0, 5).map(function (r) { return { kind: 'recent', text: r }; }).concat({ kind: 'clear', text: 'Clear recent searches' });
    }
    rec.forEach(function (r) { if (out.length < 3 && r.toLowerCase().indexOf(q.trim().toLowerCase()) === 0 && r.toLowerCase() !== q.trim().toLowerCase()) out.push({ kind: 'recent', text: r }); });
    var hits = rankConcepts(deps, function (labels) { return matchScore(typed, labels); });
    /* First row: search everything for exactly what was typed, so the list always offers a tap even
       when no department matches (or, in the preview, every match is empty). Like Amazon's typeahead. */
    var all = { kind: 'search', text: q.trim().replace(/\s+/g, ' ').slice(0, 80), sub: 'in all departments' };
    return [all].concat(out, stockedSuggestions(hits).slice(0, 6 - out.length));
  }

  /* In the preview, a department with no sample products would open an empty page, so it is not
     suggested; an empty subcategory is swapped for its department when that has products ("boots"
     -> Shoes). hasProducts comes from the cached category list; live mode has no such field, so
     every suggestion is kept as it is. */
  function stockedSuggestions(hits) {
    var seen = {};
    return hits.map(function (x) {
      if (!x.empty) return x;
      var p = x.parent;
      if (!p || p.hasProducts === false) return null;
      return { kind: 'cat', id: p.id, text: p.en, sub: 'Department (no ' + x.text + ' in the preview yet)', score: x.score };
    }).filter(function (x) { if (!x || seen[x.id]) return false; seen[x.id] = true; return true; });
  }

  /** Levenshtein distance, giving up (returns max+1) once it is clearly above `max`. */
  function editDistance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var prev = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      var cur = [i], low = i;
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (cur[j] < low) low = cur[j];
      }
      if (low > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }

  /** How closely a typed word matches a label word (0 = not at all), allowing a typo or two in
      longer words ("sneekers", "blendr"); fewer edits score higher. */
  function nearWord(t, w) {
    if (t.length < 3) return t === w ? 1 : 0;
    if (w.indexOf(t) === 0) return 1;
    var stem = function (x) { return x.replace(/(es|s)$/, ''); };
    var max = t.length >= 6 ? 2 : t.length >= 4 ? 1 : 0;
    if (!max) return 0;
    var d = Math.min(editDistance(t, w, max), editDistance(stem(t), stem(w), max));
    return d <= max ? 1 - d * 0.25 : 0;
  }

  function fuzzyScore(typed, labels) {
    var best = 0;
    labels.forEach(function (label, i) {
      var lw = words(label);
      var s = typed.reduce(function (sum, t) { return sum + Math.max.apply(null, lw.map(function (w) { return nearWord(t, w); }).concat(0)); }, 0) / typed.length;
      if (s >= 0.5 && s + (i === 0 ? 0.1 : 0) > best) best = s + (i === 0 ? 0.1 : 0);
    });
    return best;
  }

  /** "Did you mean": the departments closest to a search, exact word matches first, then near spellings.
      In the preview, departments with no sample products are skipped (hasProducts === false comes
      from the cached category list; live mode has no such field, so nothing is skipped). */
  function closestCategories(q, deps, n) {
    var typed = words(q).filter(function (t) { return t.length > 1; });
    if (!typed.length) return [];
    var hits = rankConcepts(deps, function (labels) { return matchScore(typed, labels); });
    if (!hits.length) hits = rankConcepts(deps, function (labels) { return fuzzyScore(typed, labels); });
    var seen = {};
    return hits.filter(function (x) { if (x.empty || seen[x.id]) return false; seen[x.id] = true; return true; }).slice(0, n || 5);
  }

  /* Plural-insensitive word stem: "dresses" -> "dress", "watches" -> "watch", "shoes" -> "shoe", "batteries" -> "battery". */
  function stem(w) {
    if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + 'y';
    if (/sses$/.test(w)) return w.slice(0, -2);
    if (w.length > 4 && /(ch|sh|x|z)es$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && /[^s]s$/.test(w)) return w.slice(0, -1);
    return w;
  }

  /** "Shop the department": the ontology concept a search names outright, every word of one of its
      labels present in the query ("black trainers" -> Trainers). Most specific label wins; no fuzzy
      guesses, so a link only appears when we are sure. Runs in the browser: no Taobao calls. */
  var LABEL_FILLER = { and: 1, the: 1, of: 1, for: 1, with: 1 };
  /* "1 product", "2 products": counts shown to shoppers and screen readers. */
  function plural(n, one, many) { return Number(n).toLocaleString('en-GB') + ' ' + (n === 1 ? one : (many || one + 's')); }
  /* Results line: Taobao's total when it is larger than this page, else the count on this page. */
  function resultsCount(shown, total) {
    if (!shown) return '';
    return total && total > shown ? plural(total, 'product') : plural(shown, 'product') + ' on this page';
  }
  /* Heading and message for an empty results or department page. In the preview (r.sample) the
     page says plainly that only sample products are searched and that live Taobao search will fill
     it, naming the department; with a price filter on, the filter is the likelier cause. Live text
     is unchanged. Pure: no API calls. */
  /* "Women's clothing" -> "women's clothing" mid-sentence, keeping USB, DIY, MC4, Wi-Fi, T-shirts. */
  function lowerLabel(s) {
    return String(s || '').split(' ').map(function (w) {
      return /[A-Z0-9]/.test(w.slice(1)) || /^[A-Z]-/.test(w) ? w : w.toLowerCase();
    }).join(' ');
  }
  function emptyNotice(p, r) {
    var cat = r.category || r.within || null;
    var name = cat && cat.en ? cat.en : '';
    var filtered = !!(p.min || p.max);
    if (!r.sample) {
      return { preview: false, title: p.q ? 'No products found for “' + p.q + '”' : 'No products found here yet',
        text: 'Try fewer or different words, or one of the suggestions below.' };
    }
    if (filtered) {
      return { preview: true, title: p.q ? 'No sample products match “' + p.q + '” at this price' : 'No sample ' + (name ? lowerLabel(name) : 'products') + ' at this price',
        text: 'Try removing the price filter. This preview has only a small set of sample products; live Taobao search switches on soon.' };
    }
    if (p.q) {
      return { preview: true, title: 'No sample products match “' + p.q + '”' + (name ? ' in ' + name : ''),
        text: 'This preview searches a small set of sample products only. When live Taobao search is switched on, this search runs on Taobao itself.' };
    }
    return { preview: true, title: name ? 'No ' + lowerLabel(name) + ' in the preview yet' : 'Nothing here in the preview yet',
      text: 'This preview has only a small set of sample products, and none are in ' + (name || 'this department') + ' yet. When live Taobao search is switched on, this page fills with ' + (name ? lowerLabel(name) : 'products') + ' from Taobao sellers.' };
  }
  /** Home tile order. Featured departments come first: a department is featured when it, or one of its
     subcategories, is a home row in taxonomy.ts (e.g. Beauty via Human hair wigs). Preview only: departments
     with no sample products go last (hasProducts === false; live mode has no such field). Ontology order
     is kept inside each group. */
  function tileOrder(deps) {
    var feat = function (d) { return !!d.featured || (d.children || []).some(function (c) { return !!c.featured; }); };
    var rank = function (d) { return (d.hasProducts === false ? 2 : 0) + (feat(d) ? 0 : 1); };
    return (deps || []).map(function (d, i) { return { d: d, i: i, r: rank(d) }; })
      .sort(function (a, b) { return a.r - b.r || a.i - b.i; })
      .map(function (x) { return x.d; });
  }
  /** Home tiles in groups: "Featured departments" (featured per the ontology and, in the preview, stocked),
     then "More departments", each in tileOrder order. When either group would be empty there is one untitled group. */
  function tileGroups(deps) {
    var feat = function (d) { return d.hasProducts !== false && (!!d.featured || (d.children || []).some(function (c) { return !!c.featured; })); };
    var order = tileOrder(deps), top = order.filter(feat), rest = order.filter(function (d) { return !feat(d); });
    if (!top.length || !rest.length) return order.length ? [{ title: '', items: order }] : [];
    return [{ title: 'Featured departments', items: top }, { title: 'More departments', items: rest }];
  }
  function departmentFor(q, deps) {
    var typed = words(q).map(stem);
    if (!typed.length) return null;
    var best = null;
    function consider(c, parent) {
      [c.en].concat(c.alt || []).forEach(function (label, i) {
        var lw = words(label).filter(function (w) { return w.length > 1 && !LABEL_FILLER[w]; }).map(stem);
        if (!lw.length || lw.join('').length < 3) return;
        if (!lw.every(function (w) { return typed.indexOf(w) >= 0; })) return;
        var score = lw.length * 10 + (parent ? 2 : 0) + (i === 0 ? 1 : 0);
        if (!best || score > best.score) best = { id: c.id, en: c.en, icon: (parent || c).icon, parent: parent ? { id: parent.id, en: parent.en } : null, score: score };
      });
    }
    deps.forEach(function (d) { consider(d, null); d.children.forEach(function (c) { consider(c, d); }); });
    return best;
  }

  /** Categories we deliberately do not sell (from the ontology's EXCLUDED list) that a search names. */
  function excludedFor(q, excluded) {
    var typed = words(q).filter(function (t) { return t.length >= 4; });
    if (!typed.length) return null;
    return excluded.find(function (x) { var lw = words(x.en); return typed.some(function (t) { return lw.some(function (w) { return nearWord(t, w); }); }); }) || null;
  }

  function searchForm(input) {
    var list = h('ul', { class: 'suggest', id: 'q-suggest', role: 'listbox', 'aria-label': 'Search suggestions', hidden: true });
    var status = h('span', { class: 'sr', role: 'status', 'aria-live': 'polite' });
    var scope = searchScope(input);
    var form = h('form', { class: 'search', action: '/shop.html', method: 'get', role: 'search' },
      h('label', { class: 'sr', for: 'q', text: 'Search products' }), scope, input, h('button', { type: 'submit', text: 'Search' }), list, status);
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', 'q-suggest');
    var items = [];
    var active = -1;
    var deps = [];
    categories().then(function (d) { deps = d; });

    function close() { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1; }
    function go(item) {
      if (item.kind === 'clear') { recent.clear(); close(); items = []; status.textContent = 'Recent searches cleared.'; return; }
      if (item.kind === 'cat') { location.href = categoryUrl(item.id); return; }
      if (item.kind === 'search') scope.value = '';
      if (!scope.value) scope.removeAttribute('name'); // form.submit() skips the submit handler
      input.value = item.text; recent.add(item.text); close(); form.submit();
    }
    function setActive(i) {
      active = i;
      Array.prototype.forEach.call(list.children, function (li, j) { li.setAttribute('aria-selected', String(j === i)); });
      if (i >= 0) input.setAttribute('aria-activedescendant', 'q-opt-' + i); else input.removeAttribute('aria-activedescendant');
    }
    function render() {
      items = suggestFor(input.value, deps);
      list.textContent = '';
      active = -1;
      if (!items.length) { close(); status.textContent = ''; return; }
      items.forEach(function (it, i) {
        var li = h('li', { id: 'q-opt-' + i, role: 'option', 'aria-selected': 'false', class: it.kind },
          it.kind === 'search' ? h('span', { class: 'ico', 'aria-hidden': 'true' }, deptIcon('search', 18))
            : h('span', { class: 'ico', 'aria-hidden': 'true', text: { recent: '↺', clear: '×' }[it.kind] || '▦' }),
          h('span', { class: 'lbl' }, h('span', { text: it.text }), it.sub ? h('span', { class: 'small muted', text: ' ' + it.sub }) : null));
        li.addEventListener('mousedown', function (e) { if (e.button) return; e.preventDefault(); go(it); });
        list.appendChild(li);
      });
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      var n = items.filter(function (it) { return it.kind !== 'clear' && it.kind !== 'search'; }).length;
      status.textContent = plural(n, 'suggestion') + '. Use up and down arrows to choose.';
    }
    input.addEventListener('input', render);
    input.addEventListener('focus', render);
    input.addEventListener('blur', function () { setTimeout(close, 120); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (list.hidden) render();
        if (!items.length) return;
        e.preventDefault();
        var n = items.length;
        setActive(e.key === 'ArrowDown' ? (active + 1) % n : (active <= 0 ? n - 1 : active - 1));
      } else if (e.key === 'Enter' && active >= 0 && !list.hidden) {
        e.preventDefault(); go(items[active]);
      } else if (e.key === 'Escape' && !list.hidden) {
        e.stopPropagation(); close();
      }
    });
    form.addEventListener('submit', function () {
      recent.add(input.value);
      if (!scope.value) scope.removeAttribute('name'); // "All departments": keep the URL clean
    });
    return form;
  }

  /* On a department page (or a search inside one) the header search stays inside that
     department by default, like Amazon's search box; "All departments" is one tap away.
     Built from the ontology already loaded for the menu: no extra API calls. In the preview, a
     department with no sample products is not offered (searching it can only find nothing), and
     the box falls back to the parent department or to all departments. */
  function scopeOptions(id, deps) {
    var out = [{ value: '', text: 'All departments' }];
    var full = function (x) { return x.hasProducts !== false; };
    deps.forEach(function (d) {
      var sub = d.children.filter(function (c) { return c.id === id; })[0];
      if ((d.id === id || sub) && full(d)) out.push({ value: d.id, text: d.en });
      if (sub && full(sub)) out.push({ value: sub.id, text: sub.en });
    });
    return out.length > 1 ? out : [];
  }
  function searchScope(input) {
    var sel = h('select', { class: 'scope', name: 'c', 'aria-label': 'Search in', hidden: true });
    var id = /\/shop\.html$/.test(location.pathname) ? qs('c') : '';
    if (!id) return sel;
    var hint = input.placeholder;
    function sync() {
      var o = sel.options[sel.selectedIndex];
      input.placeholder = sel.value && o ? 'Search in ' + o.text : hint;
    }
    categories().then(function (deps) {
      var opts = scopeOptions(id, deps);
      if (!opts.length) return;
      opts.forEach(function (o) { sel.appendChild(h('option', { value: o.value, text: o.text })); });
      sel.value = opts.some(function (o) { return o.value === id; }) ? id : opts[opts.length - 1].value;
      sel.hidden = false;
      sel.parentNode && sel.parentNode.classList.add('scoped');
      sync();
    });
    sel.addEventListener('change', sync);
    return sel;
  }

  var ontologyPromise = null;
  function ontology() {
    if (!ontologyPromise) ontologyPromise = api('/catalog/categories').catch(function () { return {}; });
    return ontologyPromise;
  }
  function categories() { return ontology().then(function (r) { return r.departments || []; }); }
  function excludedCategories() { return ontology().then(function (r) { return r.excluded || []; }); }

  function categoryUrl(id) { return '/shop.html?c=' + encodeURIComponent(id); }

  /* Department pictograms: simple original line drawings on a 24x24 grid, keyed by the
     `icon` property each department carries in the category ontology (taxonomy.ts).
     Decorative only (the department name is always written next to them). */
  function circ(cx, cy, r) { return 'M' + (cx - r) + ' ' + cy + 'a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -2 * r + ' 0'; }
  var DEPT_ICONS = {
    search: 'M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13zM20 20l-4.8-4.8',
    dress: 'M9 3h6M10 3 9 8h6l-1-5M9 8 5 21h14L15 8',
    shirt: 'M8 3 3 6l2 4 3-1v12h8V9l3 1 2-4-5-3c-1 2-2 3-4 3S9 5 8 3z',
    sock: 'M8 3h6v9l4 4a3 3 0 0 1-4 4l-6-6V3zM8 7h6',
    shoe: 'M3 17V9l4 1 3 3 8 1a3 3 0 0 1 3 3v1H3zM3 20h18',
    bag: 'M5 8h14l-1 13H6L5 8zM9 8V6a3 3 0 0 1 6 0v2',
    watch: circ(12, 12, 5) + 'M9 8l1-5h4l1 5M9 16l1 5h4l1-5M12 10v2l1.5 1.5',
    lipstick: 'M8 21h8v-9H8zM10 12V7l4-3v8',
    phone: 'M9 2h6a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2',
    laptop: 'M5 5h14v10H5zM2 19h20',
    blender: 'M8 3h8l-1 10H9L8 3zM7 13h10v8H7zM11 17h2',
    house: 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-5h4v5',
    pot: 'M4 10h16v4a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6v-4zM2 10h20M9 7V4M15 7V4',
    blocks: 'M4 14h7v7H4zM13 14h7v7h-7zM8.5 5h7v7h-7z',
    ball: circ(12, 12, 9) + 'M12 7l4 3-1.5 5h-5L8 10z',
    car: 'M3 16v-4l2-5h14l2 5v4H3zM3 12h18' + circ(7.5, 17, 2) + circ(16.5, 17, 2),
    wrench: 'M14.5 4.5a4 4 0 0 0 5 5L10 19a2.1 2.1 0 0 1-3-3l9.5-9.5a4 4 0 0 1-2-2z',
    sun: circ(12, 12, 4) + 'M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5',
    sprout: 'M12 21v-9M12 12c0-4 3-7 8-7 0 5-3 7-8 7zM12 14c0-3-2-5-6-5 0 4 2 5 6 5z',
    tractor: 'M4 14V8h6l2 6h7v3M10 8V5' + circ(7, 17, 3) + circ(18, 18, 2),
    paw: circ(7, 9, 1.5) + circ(12, 6, 1.5) + circ(17, 9, 1.5) + 'M8 17c0-3 2-5 4-5s4 2 4 5-2 3-4 3-4 0-4-3z',
    gift: 'M4 10h16v4H4zM5 14h14v7H5zM12 10v11M12 10c-2 0-4-1-4-3s3-2 4 3c1-5 4-5 4-3s-2 3-4 3',
    tag: 'M3 3h8l10 10-8 8L3 11V3z' + circ(7.5, 7.5, 1.5)
  };
  function iconPath(key) { return DEPT_ICONS[key] || DEPT_ICONS.tag; }
  function deptIcon(key, size) {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    var attrs = { viewBox: '0 0 24 24', width: size || 24, height: size || 24, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8,
      'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false', class: 'dicon' };
    Object.keys(attrs).forEach(function (k) { svg.setAttribute(k, attrs[k]); });
    var path = document.createElementNS(NS, 'path');
    path.setAttribute('d', iconPath(key));
    svg.appendChild(path);
    return svg;
  }

  /** "All categories" menu plus a scrollable strip of departments, like AliExpress and Amazon. */
  function categoryBar() {
    var panel = h('div', { class: 'megamenu', id: 'megamenu', hidden: true, role: 'region', 'aria-label': 'All categories' });
    var btn = h('button', { type: 'button', class: 'allcats', 'aria-expanded': 'false', 'aria-controls': 'megamenu' }, '\u2630  All categories');
    var strip = h('nav', { class: 'catstrip', 'aria-label': 'Departments' });
    function close() { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
    btn.addEventListener('click', function () {
      var open = panel.hidden;
      panel.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    document.addEventListener('click', function (e) { if (!panel.hidden && !panel.contains(e.target) && e.target !== btn) close(); });
    categories().then(function (deps) {
      deps.forEach(function (d) {
        strip.appendChild(h('a', { href: categoryUrl(d.id), text: d.en }));
        panel.appendChild(h('div', { class: 'megacol' },
          h('a', { class: 'megahead', href: categoryUrl(d.id) }, deptIcon(d.icon, 20), h('span', { text: d.en })),
          h('ul', null, d.children.map(function (c) { return h('li', null, h('a', { href: categoryUrl(c.id), text: c.en })); }))));
      });
    });
    return h('div', { class: 'catbar' }, h('div', { class: 'wrap catbar-row' }, btn, strip), h('div', { class: 'wrap', style: 'position:relative' }, panel));
  }

  function footer() {
    var mount = document.getElementById('site-footer');
    if (!mount) return;
    var help = h('div', { class: 'stack', style: 'gap:6px' }, h('strong', { style: 'color:#101828', text: 'Help' }),
      h('a', { href: '/#how', text: 'How it works' }), h('a', { href: '/order.html', text: 'Track an order' }));
    mount.appendChild(h('footer', { class: 'site' }, h('div', { class: 'wrap' },
      h('div', { class: 'stack', style: 'max-width:380px;gap:6px' }, h('strong', { style: 'color:#101828;font-size:17px', text: 'Global-AccessChina' }),
        h('span', { text: 'Shop like you’re in China, from anywhere. Products come from independent Taobao and Tmall sellers; Global-AccessChina is an independent buying service, not affiliated with Taobao.' })),
      help)));
    config().then(function (c) {
      if (c.whatsapp) help.appendChild(h('a', { href: 'https://wa.me/' + String(c.whatsapp).replace(/\D/g, ''), rel: 'noopener', target: '_blank', text: 'Chat on WhatsApp' }));
    });
  }

  /** Taobao image CDN serves resized copies when "_WxH.jpg" is appended; use small ones in grids. */
  function thumb(url, size) {
    if (!url) return url;
    if (/alicdn\.com|tbcdn\.cn/.test(url) && /\.(jpe?g|png|webp)$/i.test(url)) return url + '_' + size + 'x' + size + '.jpg';
    return url;
  }

  function soldText(n) {
    if (n === null || n === undefined || !(n > 0)) return null;
    return (n >= 10000 ? (n / 1000).toFixed(0) + 'k' : n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n)) + ' sold';
  }

  function productCard(p) {
    var img = p.image || (p.images && p.images[0]);
    var hint = p.airHintUsd !== undefined ? 'Air shipping about ' + money(p.airHintUsd) : null;
    var sold = soldText(p.sales);
    return h('a', { class: 'card', href: '/product.html?id=' + encodeURIComponent(p.id) },
      h('div', { class: 'img' }, img ? h('img', { src: thumb(img, 400), alt: p.title, loading: 'lazy', referrerpolicy: 'no-referrer' }) : 'Photo coming soon'),
      h('div', { class: 'body' }, h('div', { class: 't', text: p.title }),
        h('div', { class: 'pricerow' }, h('span', { class: 'price', text: money(p.priceUsd) }), sold ? h('span', { class: 'small muted', text: sold }) : null),
        hint ? h('div', { class: 'chip', text: hint }) : null));
  }

  function showError(mount, err) {
    mount.textContent = '';
    mount.appendChild(h('div', { class: 'err', role: 'alert', text: (err && err.message) || 'Something went wrong. Please try again.' }));
  }

  /* Active filters on a listing page, each with the URL change that removes it.
     p: { q, c, sort, min, max }; cat: the browsed category (with .parent) or null. */
  var SORT_LABELS = { relevance: 'Best match', best: 'Best sellers', price_asc: 'Price: low to high', price_desc: 'Price: high to low' };
  function activeFilters(p, cat) {
    var out = [];
    if (cat && p.q) out.push({ key: 'c', label: 'In ' + cat.en, remove: { c: '' } }); // search inside a department
    else if (cat && cat.parent) out.push({ key: 'c', label: cat.en, remove: { c: cat.parent.id } });
    var min = Number(p.min) > 0 ? Number(p.min) : 0, max = Number(p.max) > 0 ? Number(p.max) : 0;
    if (min || max) {
      var whole = function (n) { return '$' + (n % 1 ? n.toFixed(2) : n); };
      out.push({ key: 'price', label: min && max ? whole(min) + ' – ' + whole(max) : min ? 'Over ' + whole(min) : 'Under ' + whole(max), remove: { min: '', max: '' } });
    }
    var dflt = p.c && !p.q ? 'best' : 'relevance';
    if (p.sort && p.sort !== dflt && SORT_LABELS[p.sort]) out.push({ key: 'sort', label: SORT_LABELS[p.sort], remove: { sort: '' } });
    return out;
  }

  /* The shopper's last sort and price filter, remembered for this visit only (sessionStorage),
     so a new search or department keeps them. Applied to the URL before the one listing
     request, so it never adds an API call. apply() is pure so the smoke test can run it. */
  var PREFS_KEY = 'gac_list_prefs';
  var listPrefs = {
    clean: function (x) {
      x = x || {};
      var num = function (v) { var n = Number(v); return v !== '' && v != null && isFinite(n) && n > 0 ? String(n) : ''; };
      return { sort: SORT_LABELS[x.sort] ? x.sort : '', min: num(x.min), max: num(x.max) };
    },
    read: function () { try { return listPrefs.clean(JSON.parse(sessionStorage.getItem(PREFS_KEY) || '{}')); } catch (e) { return listPrefs.clean(); } },
    save: function (p) { try { sessionStorage.setItem(PREFS_KEY, JSON.stringify(listPrefs.clean(p))); } catch (e) {} },
    /* p: listing params from the URL. Returns p with the remembered values filled in when the
       URL is a search or department that sets no sort or price of its own. */
    apply: function (p, saved) {
      saved = listPrefs.clean(saved);
      if (!(p.q || p.c) || p.sort || p.min || p.max || !(saved.sort || saved.min || saved.max)) return p;
      return Object.assign({}, p, saved, { remembered: true });
    }
  };

  /* Recently viewed products, kept in this browser only (localStorage). Only what the product
     page already loaded is stored (id, title, first photo, price when viewed), so showing the row
     costs no API calls. Sold counts are not kept: they would go stale. */
  var VIEWED_KEY = 'gac_recent_products_v1';
  var VIEWED_MAX = 12;
  var viewed = {
    clean: function (x) {
      if (!x || typeof x.id !== 'string' || !/^[\w.:-]{1,64}$/.test(x.id)) return null;
      var title = typeof x.title === 'string' ? x.title.trim().slice(0, 200) : '';
      var price = Number(x.priceUsd);
      if (!title || !isFinite(price) || price <= 0) return null;
      var img = typeof x.image === 'string' && /^(https:\/\/|\/\/|\/assets\/)/.test(x.image) ? x.image.slice(0, 500) : null;
      return { id: x.id, title: title, image: img, priceUsd: Math.round(price * 100) / 100 };
    },
    read: function (exceptId) {
      var list;
      try { list = JSON.parse(localStorage.getItem(VIEWED_KEY) || '[]'); } catch (e) { list = []; }
      if (!Array.isArray(list)) list = [];
      return list.map(viewed.clean).filter(function (x) { return x && x.id !== exceptId; }).slice(0, VIEWED_MAX);
    },
    add: function (p) {
      var item = viewed.clean({ id: p && p.id, title: p && p.title, image: p && (p.image || (p.images && p.images[0])), priceUsd: p && p.priceUsd });
      if (!item) return;
      var list = viewed.read(item.id);
      list.unshift(item);
      try { localStorage.setItem(VIEWED_KEY, JSON.stringify(list.slice(0, VIEWED_MAX))); } catch (e) {}
    },
    clear: function () { try { localStorage.removeItem(VIEWED_KEY); } catch (e) {} },
    /* A "Recently viewed" row of product cards, or null when there is nothing to show. */
    section: function (exceptId, onClear) {
      var list = viewed.read(exceptId);
      if (!list.length) return null;
      var scroller = h('div', { class: 'hscroll' });
      list.forEach(function (p) { scroller.appendChild(productCard(p)); });
      var sec = h('section', { class: 'stack recent-viewed', style: 'gap:14px', 'aria-labelledby': 'recent-viewed-h' });
      sec.appendChild(h('div', { class: 'rowhead' },
        h('h2', { id: 'recent-viewed-h', style: 'font-size:24px', text: 'Recently viewed' }),
        h('button', { type: 'button', class: 'linkbtn', onclick: function () { viewed.clear(); sec.remove(); if (onClear) onClear(); } }, 'Clear history')));
      sec.appendChild(h('p', { class: 'small muted', style: 'margin:0', text: 'Saved on this device only. Prices shown are from when you viewed them.' }));
      sec.appendChild(scroller);
      return sec;
    }
  };

  window.GAC = { h: h, api: api, activeFilters: activeFilters, scopeOptions: scopeOptions, listPrefs: listPrefs, viewed: viewed, notices: notices, money: money, qs: qs, cart: cart, config: config, productCard: productCard, showError: showError, categories: categories, excludedCategories: excludedCategories, categoryUrl: categoryUrl, thumb: thumb,
    closestCategories: closestCategories, departmentFor: departmentFor, plural: plural, resultsCount: resultsCount, emptyNotice: emptyNotice, tileOrder: tileOrder, tileGroups: tileGroups, lowerLabel: lowerLabel, excludedFor: excludedFor, recentSearches: recent.read, clearRecentSearches: recent.clear, suggestFor: suggestFor, deptIcon: deptIcon, iconPath: iconPath, DEPT_ICONS: DEPT_ICONS };
  document.addEventListener('DOMContentLoaded', function () { header(); footer(); });
})();
