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
    var browsing = !!(p.c && !p.q); // a department page; with q too it is a search inside that department
    sortSel.value = p.sort || (browsing ? 'best' : 'relevance');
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
    var url = browsing ? '/catalog/browse/' + encodeURIComponent(p.c) + qs
      : '/catalog/search' + qs + '&q=' + encodeURIComponent(p.q) + (p.c ? '&c=' + encodeURIComponent(p.c) : '');
    out.appendChild(h('p', { class: 'muted', text: browsing ? 'Loading products…' : 'Searching Taobao…' }));
    G.api(url).then(function (r) {
      var within = browsing ? null : r.within;
      var title = browsing ? r.category.en : 'Results for “' + p.q + '”' + (within ? ' in ' + within.en : '');
      document.title = (browsing ? r.category.en : p.q + (within ? ' in ' + within.en : '')) + ' · Global-AccessChina';
      document.getElementById('results-title').textContent = title;
      document.getElementById('results-count').textContent = r.items.length
        ? G.resultsCount(r.items.length, r.total) + (r.sample ? ' (sample catalogue)' : '')
        : '';
      crumbs(p, browsing ? r.category : within, browsing);
      filterChips(p, browsing ? r.category : within);
      if (browsing) sideCategory(r.category, r.subcategories, G.categoryUrl);
      else if (within) sideCategory(within, within.subcategories, function (id) { return href(Object.assign({}, p, { c: id, page: 1 })); }, href(Object.assign({}, p, { c: '', page: 1 })));
      else sideDepartments(null);
      out.textContent = '';
      if (!r.items.length) out.appendChild(noResults(p, r));
      else if (!p.c) shopDepartment(p);
      r.items.forEach(function (it) { out.appendChild(G.productCard(it)); });
      pager(p, r);
    }).catch(function (e) { G.showError(out, e); });
  });

  /* "Shop the department": when a search names a department or subcategory outright, offer its
     page above the results. Built from the cached ontology: no extra Taobao calls. */
  function shopDepartment(p) {
    var el = document.getElementById('dept-link');
    G.categories().then(function (deps) {
      var d = G.departmentFor(p.q, deps);
      if (!d) return;
      el.textContent = '';
      el.appendChild(h('a', { href: G.categoryUrl(d.id), 'data-dept': d.id },
        d.icon && G.deptIcon ? G.deptIcon(d.icon) : null,
        h('span', null, h('span', { class: 'small muted', text: 'Shop the department' }), h('strong', { text: d.en + (d.parent ? ' in ' + d.parent.en : '') })),
        h('span', { class: 'go', 'aria-hidden': 'true', text: '→' })));
      el.hidden = false;
    }).catch(function () {});
  }

  /* Zero-result help, built from the category ontology and this browser's recent searches:
     no extra API calls, so no Taobao cost. */
  function noResults(p, r) {
    var box = h('div', { class: 'panel stack noresults', style: 'grid-column:1/-1' },
      h('h2', { text: p.q ? 'No products found for “' + p.q + '”' : 'No products found here yet' }),
      h('p', { class: 'muted', text: r.sample ? 'The preview catalogue is small. Live Taobao products appear once the store is connected.' : 'Try fewer or different words, or one of the suggestions below.' }));
    if (p.q && p.c) {
      box.appendChild(h('div', null, h('button', { type: 'button', class: 'btn', text: 'Search all departments for “' + p.q + '”',
        onclick: function () { go({ c: '', page: 1 }); } })));
    }
    if (p.min || p.max) {
      box.appendChild(h('div', null, h('button', { type: 'button', class: 'btn ghost', text: 'Remove price filter',
        onclick: function () { go({ min: '', max: '', page: 1 }); } })));
    }
    var way = !p.q && r.category ? wayOn(r) : null;
    if (way) box.appendChild(way);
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
      if (rec.length) {
        var recBox = chipGroup('Your recent searches', rec.map(function (x) { return { href: '/shop.html?q=' + encodeURIComponent(x), text: x }; }));
        extra.appendChild(recBox);
        document.addEventListener('gac:recent-cleared', function () { recBox.remove(); }, { once: true });
      }
      if (!near.length && !(way && way.childNodes.length)) { // nearby links already shown: keep the page short
        var featured = []; // in the preview, skip featured departments with no sample products
        var offer = function (x) { return x.featured && x.hasProducts !== false; };
        deps.forEach(function (d) {
          if (offer(d)) featured.push({ href: G.categoryUrl(d.id), text: d.en });
          d.children.forEach(function (c) { if (offer(c)) featured.push({ href: G.categoryUrl(c.id), text: c.en }); });
        });
        if (featured.length) extra.appendChild(chipGroup('Featured departments', featured));
      }
    });
    return box;
  }

  /* An empty department page never ends the journey: offer the whole parent department and the
     nearby subcategories. In the preview, only ones that have sample products (the browse
     response says which); live, all of them. Built from the browse response: no extra calls. */
  function wayOn(r) {
    var cat = r.category, parent = cat.parent;
    var full = function (x) { return x.hasProducts !== false; };
    var wrap = h('div', { class: 'stack', style: 'gap:16px', 'data-way-on': cat.id });
    if (parent && full(parent)) {
      wrap.appendChild(h('div', null, h('a', { class: 'btn', href: G.categoryUrl(parent.id), text: 'See all ' + parent.en.toLowerCase() })));
    }
    var near = (r.subcategories || []).filter(function (s) { return s.id !== cat.id && full(s); });
    if (near.length) {
      wrap.appendChild(chipGroup(parent ? 'More in ' + parent.en : 'Shop ' + cat.en + ' by category',
        near.map(function (s) { return { href: G.categoryUrl(s.id), text: s.en }; })));
    }
    return wrap;
  }

  /* Removable chips for the filters in use, so a shopper on a phone sees and undoes them
     without scrolling back to the filter panel. Pure URL changes: no extra API calls. */
  function filterChips(p, cat) {
    var el = document.getElementById('active-filters');
    var list = G.activeFilters(p, cat || null);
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

  function crumbs(p, cat, browsing) {
    var c = document.getElementById('crumbs');
    c.appendChild(h('a', { href: '/', text: 'Home' }));
    if (cat) {
      if (cat.parent) { c.appendChild(h('span', { 'aria-hidden': 'true', text: '/' })); c.appendChild(h('a', { href: G.categoryUrl(cat.parent.id), text: cat.parent.en })); }
      c.appendChild(h('span', { 'aria-hidden': 'true', text: '/' }));
      c.appendChild(browsing ? h('span', { text: cat.en }) : h('a', { href: G.categoryUrl(cat.id), text: cat.en }));
    }
    if (!browsing) {
      c.appendChild(h('span', { 'aria-hidden': 'true', text: '/' }));
      c.appendChild(h('span', { text: 'Search' }));
    }
  }

  /* Department and its subcategories. link(id) builds each href: a plain department page, or,
     when searching inside a department, the same search in that subcategory. */
  function sideCategory(cat, subs, link, allHref) {
    var list = document.getElementById('cat-list');
    document.getElementById('cat-title').textContent = cat.parent ? cat.parent.en : cat.en;
    list.textContent = '';
    if (allHref) list.appendChild(h('li', null, h('a', { href: allHref, text: 'All departments' })));
    var parentId = cat.parent ? cat.parent.id : cat.id;
    list.appendChild(h('li', null, h('a', { href: link(parentId), 'aria-current': parentId === cat.id ? 'page' : null, text: 'All ' + (cat.parent ? cat.parent.en : cat.en).toLowerCase() })));
    (subs || []).forEach(function (s) {
      list.appendChild(h('li', null, h('a', { href: link(s.id), 'aria-current': s.id === cat.id ? 'page' : null, text: s.en })));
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
