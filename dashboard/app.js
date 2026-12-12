// Token Launch Radar dashboard. Reads window.RADAR from ../data.js (written
// by main.ts from the same board as board.json), renders the ranked board,
// a detail view with the value factors and the costed farm plan for every
// protocol, and the live-token comparable set kept apart from the board.
// No network, no framework. State can be preset from the query string
// (?q=, ?cat=, ?chain=, ?watch=1, ?sort=, ?detail=<slug>) so a screenshot
// shows exactly the view its filename claims.
(function () {
  var R = window.RADAR;
  var rows = R.rows;
  var params = new URLSearchParams(location.search);
  var state = {
    q: params.get('q') || '',
    cat: params.get('cat') || '',
    chain: params.get('chain') || '',
    watch: params.get('watch') === '1',
    sort: params.get('sort') || 'rank',
    detail: params.get('detail') || (rows[0] && rows[0].slug),
  };

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var money = function (n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(n >= 1e8 ? 0 : 1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'k';
    return '$' + Math.round(n);
  };
  var full = function (n) { return '$' + Math.round(n).toLocaleString('en-US'); };
  var pct = function (n) {
    if (n === null || n === undefined) return '<span class="flat">—</span>';
    var cls = n > 0.05 ? 'up' : n < -0.05 ? 'down' : 'flat';
    return '<span class="' + cls + '">' + (n > 0 ? '+' : '') + n.toFixed(1) + '%</span>';
  };

  // Header, summary stats and the stated model.
  $('asof').innerHTML =
    'Sealed snapshot as of <b>' + esc(R.as_of) + '</b><br>' +
    esc(R.protocols_total) + ' protocols tracked · watchlist floor ' + money(R.floor_usd) + ' TVL';
  var watchTvl = rows.filter(function (r) { return r.watchlist; })
    .reduce(function (a, r) { return a + r.tvl_usd; }, 0);
  var top = rows[0];
  $('stats').innerHTML = [
    [R.board_size + ' <em>ranked</em>', R.watchlist_size + ' watchlist + ' + R.early_size + ' early, below the floor'],
    [money(watchTvl), 'TVL sitting in watchlist protocols with no token recorded'],
    [esc(top.name), 'top of the board · ' + money(top.implied_value_usd) + ' implied on ' + money(top.tvl_usd) + ' TVL'],
    [R.fit.comps + ' live comps', 'already-trading protocols the value curve is fitted on'],
  ].map(function (s) {
    return '<div class="stat"><div class="v">' + s[0] + '</div><div class="k">' + esc(s[1]) + '</div></div>';
  }).join('');

  $('model').innerHTML =
    '<div class="formula">log10(mcap) = ' + R.fit.intercept.toFixed(3) + ' + ' +
      R.fit.slope.toFixed(3) + ' · log10(TVL)</div>' +
    '<p>Fitted on the snapshot\'s own <b>' + R.fit.comps + ' live-token protocols</b> ' +
    '(R² ' + R.fit.r2.toFixed(2) + ', residual ' + R.fit.resid_sd_dex.toFixed(2) + ' dex; ' +
    'comps more than 10× off the curve are dropped and the curve refit). ' +
    'Each pre-token protocol is priced on that curve, then adjusted by its <b>category offset</b> ' +
    '(median comp residual, shrunk when a category has few comps), a small <b>7-day growth</b> factor, ' +
    'an <b>age</b> factor peaking near 18 months tracked, and a <b>chain breadth</b> factor. ' +
    'Model <b>' + esc(R.model_version) + '</b>; no protocol name is special-cased.</p>';

  // Filter options from the board itself.
  var cats = [...new Set(rows.map(function (r) { return r.category || 'Uncategorised'; }))].sort();
  var chains = [...new Set(rows.flatMap(function (r) { return r.chains; }))].sort();
  cats.forEach(function (c) { $('cat').insertAdjacentHTML('beforeend', '<option>' + esc(c) + '</option>'); });
  chains.forEach(function (c) { $('chain').insertAdjacentHTML('beforeend', '<option>' + esc(c) + '</option>'); });
  $('q').value = state.q;
  $('cat').value = state.cat;
  $('chain').value = state.chain;
  $('watch').checked = state.watch;
  $('sort').value = state.sort;

  function visible() {
    var q = state.q.trim().toLowerCase();
    var out = rows.filter(function (r) {
      if (state.watch && !r.watchlist) return false;
      if (state.cat && (r.category || 'Uncategorised') !== state.cat) return false;
      if (state.chain && !r.chains.includes(state.chain)) return false;
      if (q && !(r.name + ' ' + (r.category || '') + ' ' + r.chains.join(' ') + ' ' + r.slug)
        .toLowerCase().includes(q)) return false;
      return true;
    });
    var by = {
      rank: function (a, b) { return a.rank - b.rank; },
      tvl: function (a, b) { return b.tvl_usd - a.tvl_usd; },
      growth: function (a, b) { return (b.change_7d ?? -999) - (a.change_7d ?? -999); },
      multiple: function (a, b) { return b.implied_multiple - a.implied_multiple; },
      cost: function (a, b) { return a.farm_cost_usd - b.farm_cost_usd || a.rank - b.rank; },
    };
    return out.sort(by[state.sort] || by.rank);
  }

  function renderBoard() {
    var list = visible();
    $('count').innerHTML = 'Showing <b>' + list.length + '</b> of ' + rows.length + ' protocols';
    $('empty').hidden = list.length > 0;
    $('rows').innerHTML = list.slice(0, 60).map(function (r) {
      return '<tr data-slug="' + esc(r.slug) + '" class="' +
        (r.rank <= 3 ? 'top3 ' : '') + (r.slug === state.detail ? 'sel' : '') + '">' +
        '<td class="num rank">' + r.rank + '</td>' +
        '<td><span class="name">' + esc(r.name) + '</span>' +
          (r.watchlist ? '<span class="wl">★ watchlist</span>' : '') +
          '<div class="chains">' + esc(r.chains.slice(0, 3).join(' · ')) +
          (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</div></td>' +
        '<td class="cat">' + esc(r.category || '—') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num value">' + money(r.implied_value_usd) + '</td>' +
        '<td class="num">' + r.implied_multiple.toFixed(3) + '×</td>' +
        '<td class="num">' + full(r.farm_cost_usd) + ' / ' + r.farm_days + 'd</td></tr>';
    }).join('');
    document.querySelectorAll('#rows tr').forEach(function (tr) {
      tr.addEventListener('click', function () {
        state.detail = tr.dataset.slug;
        renderBoard();
        renderDetail();
      });
    });
  }

  function factorBar(label, value, shown) {
    var width = Math.max(4, Math.min(100, value * 62));
    return '<div class="factor"><span>' + label + '</span>' +
      '<span class="bar"><i style="width:' + width + '%"></i></span>' +
      '<span class="fv">' + shown + '</span></div>';
  }

  function renderDetail() {
    var r = rows.find(function (x) { return x.slug === state.detail; }) || rows[0];
    var age = r.age_days === null ? 'tracking date not recorded'
      : 'tracked for ' + r.age_days.toLocaleString('en-US') + ' days (since ' + esc(r.listed_at) + ')';
    $('detail').innerHTML =
      '<div class="kicker">Rank #' + r.rank + (r.watchlist ? ' · watchlist' : ' · early, below the floor') + '</div>' +
      '<h2>' + esc(r.name) + '</h2>' +
      '<div class="meta">' + esc(r.category || 'Uncategorised') + ' · ' + esc(r.chains.join(', ')) +
        '<br>' + age + ' · records no token in the snapshot</div>' +
      '<div class="bigvalue">' + full(r.implied_value_usd) +
        ' <small>implied launch value · ' + r.implied_multiple.toFixed(3) + '× its ' +
        money(r.tvl_usd) + ' TVL</small></div>' +
      '<div class="factors">' +
        factorBar('Comps curve', 1, money(r.factors.curve_usd)) +
        factorBar('Category offset', 1 + r.factors.category_offset_dex, (r.factors.category_offset_dex >= 0 ? '+' : '') + r.factors.category_offset_dex.toFixed(2) + ' dex') +
        factorBar('7-day growth', r.factors.growth, '×' + r.factors.growth.toFixed(3)) +
        factorBar('Age', r.factors.age, '×' + r.factors.age.toFixed(3)) +
        factorBar('Chain breadth', r.factors.breadth, '×' + r.factors.breadth.toFixed(3)) +
      '</div>' +
      '<h3>Farm plan — ' + full(r.farm_cost_usd) + ' all-in, ' + r.farm_days + ' days</h3>' +
      '<ol>' + r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<div class="planline">' +
        '<span class="chip">Capital + gas <b>' + full(r.farm_cost_usd) + '</b></span>' +
        '<span class="chip">Window <b>' + r.farm_days + ' days</b></span>' +
        '<span class="chip">TVL 7d <b>' + (r.change_7d === null ? '—' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%') + '</b></span>' +
      '</div>';
  }

  $('live').innerHTML = R.live.map(function (p) {
    return '<div class="livecard"><div class="n">' + esc(p.name) + '</div>' +
      '<div class="m">' + esc(p.category || '—') + '<br>TVL ' + money(p.tvl_usd) +
      ' · mcap ' + money(p.mcap_usd) + ' · <span class="mult">' + p.multiple.toFixed(2) + '×</span></div></div>';
  }).join('');

  $('method').textContent =
    'Method: the board covers all ' + R.watchlist_size + ' watchlist protocols plus the ' +
    R.early_size + ' largest rankable pre-token protocols below the ' + money(R.floor_usd) +
    ' floor (wrapped, staked, bridged and exchange products of live tokens are excluded). ' +
    'Snapshot source: ' + R.source + '.';

  ['q', 'cat', 'chain', 'sort'].forEach(function (id) {
    $(id).addEventListener('input', function () {
      state[id] = $(id).value;
      renderBoard();
    });
  });
  $('watch').addEventListener('change', function () {
    state.watch = $('watch').checked;
    renderBoard();
  });

  renderBoard();
  renderDetail();
})();
