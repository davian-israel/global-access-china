(function () {
  'use strict';
  var G = window.GAC, h = G.h;

  // Old links searched from the home page; searches now live on the shop page.
  var oldQ = G.qs('q');
  if (oldQ) { location.replace('/shop.html?q=' + encodeURIComponent(oldQ)); return; }

  document.addEventListener('DOMContentLoaded', function () {
    G.config().then(function (c) {
      if (c.seaFlatUsd !== undefined) document.getElementById('sea-rate').textContent = G.money(c.seaFlatUsd).replace('.00', '');
      if (c.airUsdPerKg !== undefined) document.getElementById('air-rate').textContent = G.money(c.airUsdPerKg).replace('.00', '') + '/kg';
      if (c.airMinKg !== undefined) document.getElementById('air-min').textContent = c.airMinKg + ' kg minimum · about 1–2 weeks';
    });

    var tiles = document.getElementById('dept-tiles');
    G.categories().then(function (deps) {
      tiles.textContent = '';
      // Featured departments first, under their own heading (from the ontology's home rows), in live mode
      // too. Preview only: departments with no sample products go last and say so plainly (they open a
      // page that points to nearby departments). Live mode has no hasProducts field.
      var empty = function (d) { return d.hasProducts === false; };
      var tile = function (d) {
        var hint = empty(d) ? 'Not in the preview yet' : d.hint || '';
        return h('a', { class: 'tile' + (empty(d) ? ' tile-empty' : ''), href: G.categoryUrl(d.id), 'data-empty': empty(d) ? '1' : null },
          h('span', { class: 'tile-icon' }, G.deptIcon(d.icon, 26)), h('strong', { text: d.en }), h('span', { class: 'small muted', text: hint }));
      };
      // Featured departments get their own heading so shoppers see which tiles are the main ones.
      G.tileGroups(deps).forEach(function (g, i) {
        var grid = h('div', { class: 'tiles' });
        g.items.forEach(function (d) { grid.appendChild(tile(d)); });
        if (!g.title) { tiles.appendChild(grid); return; }
        var id = 'dept-group-' + i;
        tiles.appendChild(h('section', { class: 'tile-group', 'aria-labelledby': id, 'data-group': g.title },
          h('h3', { id: id, class: 'tile-group-title', text: g.title }), grid));
      });
    });

    // Recently viewed (this browser only): no API call.
    var recentWrap = document.getElementById('recent-home');
    var recentSec = G.viewed.section(null, function () { recentWrap.hidden = true; });
    if (recentSec) { document.getElementById('recent-home-mount').appendChild(recentSec); recentWrap.hidden = false; }

    var rows = document.getElementById('home-rows');
    G.api('/catalog/home').then(function (list) {
      rows.textContent = '';
      if (!list.length) { rows.appendChild(h('p', { class: 'muted', text: 'Search above or browse a department to get started.' })); return; }
      list.forEach(function (row) {
        var scroller = h('div', { class: 'hscroll' });
        row.items.forEach(function (p) { scroller.appendChild(G.productCard(p)); });
        rows.appendChild(h('section', { class: 'stack', style: 'gap:14px', 'aria-label': row.category.en },
          h('div', { class: 'rowhead' }, h('h2', { style: 'font-size:24px', text: 'Best sellers in ' + row.category.en }), h('a', { href: G.categoryUrl(row.category.id), text: 'See more' })),
          scroller));
      });
    }).catch(function (e) { G.showError(rows, e); });

    document.getElementById('paste-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var msg = document.getElementById('paste-msg');
      msg.textContent = 'Looking up the product…';
      G.api('/catalog/from-link', { method: 'POST', body: { url: document.getElementById('link').value } })
        .then(function (p) { location.href = '/product.html?id=' + encodeURIComponent(p.id); })
        .catch(function (e) { G.showError(msg, e); });
    });
  });
})();
