/* Listing page for both searches (?q=) and categories (?c=), with sort, price filter and paging. */
(function () {
  'use strict';
  var G = window.GAC, h = G.h;

  function params() {
    var p = new URLSearchParams(location.search);
    return { q: p.get('q') || '', c: p.get('c') || '', sort: p.get('sort') || '', min: p.get('min') || '', max: p.get('max') || '', page: Math.max(1, Number(p.get('page')) || 1) };
  }

  function href(p) {
    var u = new URLSearchParams();
    ['q', 'c', 'sort', 'min', 'max'].forEach(function (k) { if (p[k]) u.set(k, p[k]); });
    if (p.page > 1) u.set('page', p.page);
    return '/shop.html?' + u.toString();
  }

  function go(change) {
    var p = Object.assign(params(), change);
    G.listPrefs.save(p); // remember this sort and price for the rest of the visit
    location.href = href(p);
  }

  document.addEventListener('DOMContentLoaded', function () {
    var p = G.listPrefs.apply(params(), G.listPrefs.read());
    if (p.remembered) { try { history.replaceState(null, '', href(p)); } catch (e) {} }
    var out = document.getElementById('results');
    var sortSel = document.getElementById('sort');
    document.getElementById('min').value = p.min;
    document.getElementById('max').value = p.max;
    sortSel.value = p.sort || (p.c ? 'best' : 'relevance');
    sortSel.addEventListener('change', function () { go({ sort: sortSel.value, page: 1 }); });
    document.getElementById('price-form').addEventListener('submit', function (e) {
      e.preventDefault();
      go({ min: document.getElementById('min').value, max: document.getElementById('max').value, page: 1 });
    });

    if (!p.q && !p.c) {
      document.getElementById('results-title').textContent = 'All departments';
      renderDepartments(out);
      sideDepartments(null);
      document.getElementById('price-form').hidden = true;
      document.querySelector('.toolbar select').parentNode.hidden = true;
      return;
    }

    var qs = '?page=' + p.page + (p.sort ? '&sort=' + p.sort : '') + (p.min ? '&min=' + encodeURIComponent(p.min) : '') + (p.max ? '&max=' + encodeURIComponent(p.max) : '');
    var url = p.c ? '/catalog/browse/' + encodeURIComponent(p.c) + qs : '/catalog/search' + qs + '&q=' + encodeURIComponent(p.q);
    out.appendChild(h('p', { class: 'muted', text: p.c ? 'Loading products…' : 'Searching Taobao…' }));
    G.api(url).then(function (r) {
      var title = p.c ? r.category.en : 'Results for “' + p.q + '”';
      document.title = (p.c ? r.category.en : p.q) + ' · Global-AccessChina';
      document.getElementById('results-title').textContent = title;
      document.getElementById('results-count').textContent = r.items.length
        ? (r.total && r.total > r.items.length ? r.total.toLocaleString() + ' products' : r.items.length + ' products on this page') + (r.sample ? ' (sample catalogue)' : '')
        : '';
      crumbs(p, r);
      filterChips(p, r);
      if (p.c) sideCategory(r); else sideDepartments(null);
      out.textContent = '';
      if (!r.items.length) out.appendChild(noResults(p, r));
      r.items.forEach(function (it) { out.appendChild(G.productCard(it)); });
      pager(p, r);
    }).catch(function (e) { G.showError(out, e); });
  });

  /* Zero-result help, built from the category ontology and this browser's recent searches:
     no extra API calls, so no Taobao cost. */
  function noResults(p, r) {
    var box = h('div', { class: 'panel stack noresults', style: 'grid-column:1/-1' },
      h('h2', { text: p.q ? 'No products found for “' + p.q + '”' : 'No products found here yet' }),
      h('p', { class: 'muted', text: r.sample ? 'The preview catalogue is small. Live Taobao products appear once the store is connected.' : 'Try fewer or different words, or one of the suggestions below.' }));
    if (p.min || p.max) {
      box.appendChild(h('div', null, h('button', { type: 'button', class: 'btn ghost', text: 'Remove price filter',
        onclick: function () { go({ min: '', max: '', page: 1 }); } })));
    }
    var extra = h('div', { class: 'stack', style: 'gap:16px' });
    box.appendChild(extra);
    box.appendChild(h('a', { href: '/shop.html', text: 'Browse all departments' }));
    Promise.all([G.categories(), G.excludedCategories()]).then(function (res) {
      var deps = res[0], excluded = res[1];
      var ex = p.q ? G.excludedFor(p.q, excluded) : null;
      if (ex) extra.appendChild(h('p', { class: 'chip', text: 'We don’t sell ' + ex.en.toLowerCase() + ': ' + ex.reason + '.' }));
      var near = p.q ? G.closestCategories(p.q, deps, 5) : [];
      if (near.length) extra.appendChild(chipGroup('Did you mean', near.map(function (c) { return { href: G.categoryUrl(c.id), text: c.text, sub: c.sub }; })));
      var rec = G.recentSearches().filter(function (x) { return x.toLowerCase() !== p.q.toLowerCase(); }).slice(0, 5);
      if (rec.length) extra.appendChild(chipGroup('Your recent searches', rec.map(function (x) { return { href: '/shop.html?q=' + encodeURIComponent(x), text: x }; })));
      if (!near.length) {
        var featured = [];
        deps.forEach(function (d) {
          if (d.featured) featured.push({ href: G.categoryUrl(d.id), text: d.en });
          d.children.forEach(function (c) { if (c.featured) featured.push({ href: G.categoryUrl(c.id), text: c.en }); });
        });
        if (featured.length) extra.appendChild(chipGroup('Featured departments', featured));
      }
    });
    return box;
  }

  /* Removable chips for the filters in use, so a shopper on a phone sees and undoes them
     without scrolling back to the filter panel. Pure URL changes: no extra API calls. */
  function filterChips(p, r) {
    var el = document.getElementById('active-filters');
    var list = G.activeFilters(p, p.c ? r.category : null);
    el.textContent = '';
    el.hidden = !list.length;
    if (!list.length) return;
    if (p.remembered) el.appendChild(h('p', { class: 'small muted', style: 'margin:0 0 6px', text: 'Kept from your last search. Tap a filter to remove it.' }));
    var ul = h('ul', { role: 'list', 'aria-label': 'Active filters' }, list.map(function (f) {
      return h('li', null, h('button', { type: 'button', class: 'fchip', 'aria-label': 'Remove filter: ' + f.label,
        onclick: function () { go(Object.assign({ page: 1 }, f.remove)); } },
        h('span', { text: f.label }), h('span', { class: 'x', 'aria-hidden': 'true', text: '×' })));
    }));
    if (list.length > 1) {
      var all = { page: 1 };
      list.forEach(function (f) { Object.assign(all, f.remove); });
      ul.appendChild(h('li', null, h('button', { type: 'button', class: 'fclear', text: 'Clear all', onclick: function () { go(all); } })));
    }
    el.appendChild(ul);
  }

  function chipGroup(title, links) {
    return h('section', { class: 'stack', style: 'gap:8px' }, h('h3', { style: 'font-size:16px', text: title }),
      h('ul', { class: 'opts', role: 'list' }, links.map(function (l) {
        return h('li', null, h('a', { class: 'opt', href: l.href, style: 'display:inline-flex;align-items:center;text-decoration:none' },
          h('span', { text: l.text }), l.sub ? h('span', { class: 'small muted', text: '\u00a0' + l.sub }) : null));
      })));
  }

  function crumbs(p, r) {
    var c = document.getElementById('crumbs');
    c.appendChild(h('a', { href: '/', text: 'Home' }));
    if (p.c) {
      if (r.category.parent) { c.appendChild(h('span', { 'aria-hidden': 'true', text: '/' })); c.appendChild(h('a', { href: G.categoryUrl(r.category.parent.id), text: r.category.parent.en })); }
      c.appendChild(h('span', { 'aria-hidden': 'true', text: '/' }));
      c.appendChild(h('span', { text: r.category.en }));
    } else {
      c.appendChild(h('span', { 'aria-hidden': 'true', text: '/' }));
      c.appendChild(h('span', { text: 'Search' }));
    }
  }

  function sideCategory(r) {
    var list = document.getElementById('cat-list');
    document.getElementById('cat-title').textContent = r.category.parent ? r.category.parent.en : r.category.en;
    list.textContent = '';
    var parentId = r.category.parent ? r.category.parent.id : r.category.id;
    list.appendChild(h('li', null, h('a', { href: G.categoryUrl(parentId), 'aria-current': parentId === r.category.id ? 'page' : null, text: 'All ' + (r.category.parent ? r.category.parent.en : r.category.en).toLowerCase() })));
    r.subcategories.forEach(function (s) {
      list.appendChild(h('li', null, h('a', { href: G.categoryUrl(s.id), 'aria-current': s.id === r.category.id ? 'page' : null, text: s.en })));
    });
  }

  function sideDepartments() {
    var list = document.getElementById('cat-list');
    G.categories().then(function (deps) {
      list.textContent = '';
      deps.forEach(function (d) { list.appendChild(h('li', null, h('a', { href: G.categoryUrl(d.id), text: d.en }))); });
    });
  }

  function renderDepartments(out) {
    out.textContent = '';
    out.className = 'stack';
    G.categories().then(function (deps) {
      deps.forEach(function (d) {
        out.appendChild(h('section', { class: 'panel stack', style: 'gap:10px' },
          h('h2', { style: 'font-size:18px' }, h('a', { href: G.categoryUrl(d.id), style: 'color:#101828;text-decoration:none', text: d.en })),
          h('div', { class: 'opts' }, d.children.map(function (c) { return h('a', { class: 'opt', href: G.categoryUrl(c.id), style: 'text-decoration:none', text: c.en }); }))));
      });
    });
  }

  function pager(p, r) {
    var el = document.getElementById('pager');
    if (p.page > 1) el.appendChild(h('button', { type: 'button', class: 'btn ghost', text: '← Previous', onclick: function () { go({ page: p.page - 1 }); } }));
    if (p.page > 1 || r.hasMore) el.appendChild(h('span', { class: 'muted small', text: 'Page ' + p.page }));
    if (r.hasMore) el.appendChild(h('button', { type: 'button', class: 'btn ghost', text: 'Next →', onclick: function () { go({ page: p.page + 1 }); } }));
  }
})();
