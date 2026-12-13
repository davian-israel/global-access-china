/* Listing page for both searches (?q=) and categories (?c=), with sort, price filter and paging. */
(function () {
  'use strict';
  var G = window.GAC, h = G.h;

  function params() {
    var p = new URLSearchParams(location.search);
    return { q: p.get('q') || '', c: p.get('c') || '', sort: p.get('sort') || '', min: p.get('min') || '', max: p.get('max') || '', page: Math.max(1, Number(p.get('page')) || 1) };
  }

  function go(change) {
    var p = Object.assign(params(), change);
    var u = new URLSearchParams();
    ['q', 'c', 'sort', 'min', 'max'].forEach(function (k) { if (p[k]) u.set(k, p[k]); });
    if (p.page > 1) u.set('page', p.page);
    location.href = '/shop.html?' + u.toString();
  }

  document.addEventListener('DOMContentLoaded', function () {
    var p = params();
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
      if (p.c) sideCategory(r); else sideDepartments(null);
      out.textContent = '';
      if (!r.items.length) {
        out.appendChild(h('div', { class: 'panel stack', style: 'grid-column:1/-1' },
          h('strong', { text: 'No products found.' }),
          h('span', { class: 'muted', text: r.sample ? 'The preview catalogue is small. Live Taobao products appear once the store is connected.' : 'Try fewer or different words, remove the price filter, or browse a department.' }),
          h('a', { href: '/shop.html', text: 'Browse all departments' })));
      }
      r.items.forEach(function (it) { out.appendChild(G.productCard(it)); });
      pager(p, r);
    }).catch(function (e) { G.showError(out, e); });
  });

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
