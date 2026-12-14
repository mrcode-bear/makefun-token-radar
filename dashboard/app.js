// Token Launch Radar dashboard (model comps-fit-2). Reads window.RADAR
// from ../data.js (written by main.ts from the same board as board.json):
// summary stats, the stated model, evidence charts (comps scatter with
// the fitted curve, top-10 bear-bull bars, category multiples), the
// ranked board with filters and sorts, a detail view per protocol with
// factor breakdown, bear/base/bull band, opportunity score, farm EV and
// the costed farm plan, the exclusion audit, and the live-token
// comparable set kept apart from the ranking. No network, no framework.
// State can be preset from the query string (?q=, ?cat=, ?chain=,
// ?watch=1, ?sort=, ?detail=<slug>, ?view=detail) so a screenshot shows
// exactly the view its filename claims.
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
  var full = function (n) {
    return n < 10 ? '$' + n.toFixed(2) : '$' + Math.round(n).toLocaleString('en-US');
  };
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
  var bestScore = rows.slice().sort(function (a, b) { return b.opportunity_score - a.opportunity_score; })[0];
  $('stats').innerHTML = [
    [R.board_size + ' <em>ranked</em>', R.watchlist_size + ' watchlist + ' + R.early_size + ' early, below the floor'],
    [money(watchTvl), 'TVL sitting in watchlist protocols with no token recorded'],
    [esc(top.name), 'top implied value · ' + money(top.implied_value_usd) + ' on ' + money(top.tvl_usd) + ' TVL'],
    [esc(bestScore.name) + ' <em>' + bestScore.opportunity_score + '/100</em>',
      'best opportunity score · rank #' + bestScore.rank + ' by value, far cheaper to farm'],
  ].map(function (s) {
    return '<div class="stat"><div class="v">' + s[0] + '</div><div class="k">' + esc(s[1]) + '</div></div>';
  }).join('');

  $('model').innerHTML =
    '<div class="formula">log10(mcap) = ' + R.fit.intercept.toFixed(3) + ' + ' +
      R.fit.slope.toFixed(3) + ' · log10(TVL)</div>' +
    '<p>Fitted on the snapshot\'s own <b>' + R.fit.comps + ' live-token protocols</b> ' +
    '(R² ' + R.fit.r2.toFixed(2) + ', residual ' + R.fit.resid_sd_dex.toFixed(2) + ' dex; ' +
    'comps more than 10× off the curve are dropped and the curve refit). Each pre-token protocol is ' +
    'priced on that curve, then adjusted by its <b>category offset</b> (median comp residual, shrunk ' +
    'when a category has few comps), a <b>TVL-quality haircut</b> where TVL is other protocols\' assets ' +
    'counted again (curators, allocators), small <b>growth</b>, <b>age</b> and <b>chain-breadth</b> factors. ' +
    'Model <b>' + esc(R.model_version) + '</b>; no protocol name is special-cased. Farm EV assumes a ' +
    Math.round(R.assumptions.airdrop_pool_share * 100) + '% community pool, ' +
    Math.round(R.assumptions.launch_prob_watchlist * 100) + '% / ' +
    Math.round(R.assumptions.launch_prob_early * 100) +
    '% launch probability (watchlist / early), shared pro-rata by TVL — a floor, not a promise.</p>';

  // Scatter: live comps, fitted curve, top-12 board diamonds (log-log SVG).
  (function scatter() {
    var W = 860, H = 340, L = 64, B = 36, T = 14, Rt = 16;
    var x0 = 6.5, x1 = 9.8, y0 = 5.5, y1 = 9.6;
    var X = function (tvl) { return L + ((Math.log10(tvl) - x0) / (x1 - x0)) * (W - L - Rt); };
    var Y = function (v) { return H - B - ((Math.log10(v) - y0) / (y1 - y0)) * (H - B - T); };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Comps scatter with fitted curve">';
    [7, 8, 9].forEach(function (e) {
      s += '<line x1="' + X(Math.pow(10, e)) + '" y1="' + T + '" x2="' + X(Math.pow(10, e)) + '" y2="' + (H - B) + '" class="grid"/>' +
        '<text x="' + X(Math.pow(10, e)) + '" y="' + (H - 14) + '" class="axis">' + money(Math.pow(10, e)) + ' TVL</text>';
    });
    [6, 7, 8, 9].forEach(function (e) {
      s += '<line x1="' + L + '" y1="' + Y(Math.pow(10, e)) + '" x2="' + (W - Rt) + '" y2="' + Y(Math.pow(10, e)) + '" class="grid"/>' +
        '<text x="6" y="' + (Y(Math.pow(10, e)) + 4) + '" class="axis">' + money(Math.pow(10, e)) + '</text>';
    });
    var curve = '';
    for (var e = x0; e <= x1; e += 0.1) {
      curve += (curve ? 'L' : 'M') + X(Math.pow(10, e)).toFixed(1) + ' ' +
        Y(Math.pow(10, R.fit.intercept + R.fit.slope * e)).toFixed(1) + ' ';
    }
    s += '<path d="' + curve + '" class="curve"/>';
    R.comps.forEach(function (c) {
      s += '<circle cx="' + X(c.tvl_usd).toFixed(1) + '" cy="' + Y(c.mcap_usd).toFixed(1) +
        '" r="3.2" class="comp"><title>' + esc(c.name) + ' · TVL ' + money(c.tvl_usd) +
        ' · mcap ' + money(c.mcap_usd) + ' (' + c.multiple.toFixed(2) + '×)</title></circle>';
    });
    rows.slice(0, 12).forEach(function (r) {
      var cx = X(r.tvl_usd), cy = Y(r.implied_value_usd);
      s += '<path d="M' + cx + ' ' + (cy - 6) + ' L' + (cx + 6) + ' ' + cy + ' L' + cx + ' ' + (cy + 6) +
        ' L' + (cx - 6) + ' ' + cy + ' Z" class="boardpt"><title>#' + r.rank + ' ' + esc(r.name) +
        ' · implied ' + money(r.implied_value_usd) + ' on ' + money(r.tvl_usd) + ' TVL</title></path>';
    });
    s += '<text x="' + (W - 470) + '" y="30" class="legend">● live comps (' + R.comps.length +
      ')   ◆ board top 12   — fitted curve</text></svg>';
    $('scatter').innerHTML = s;
  })();

  // Top-10 bars with bear-bull whiskers (log scale widths).
  (function topBars() {
    var top10 = rows.slice(0, 10);
    var max = Math.log10(top10[0].band_usd.bull);
    var min = Math.log10(top10[9].band_usd.bear) - 0.15;
    var w = function (v) { return ((Math.log10(v) - min) / (max - min)) * 100; };
    $('topbars').innerHTML = top10.map(function (r) {
      return '<div class="barrow"><span class="bl">#' + r.rank + ' ' + esc(r.name) + '</span>' +
        '<span class="btrack"><span class="whisker" style="left:' + w(r.band_usd.bear) + '%;width:' +
        (w(r.band_usd.bull) - w(r.band_usd.bear)) + '%"></span>' +
        '<span class="bfill" style="width:' + w(r.implied_value_usd) + '%"></span></span>' +
        '<span class="bv">' + money(r.implied_value_usd) + '</span></div>';
    }).join('') + '<p class="note">Whisker = bear ' + money(top10[0].band_usd.bear) + ' to bull ' +
      money(top10[0].band_usd.bull) + ' for #1; every row carries its own band in the detail view.</p>';
  })();

  // Category median multiples.
  (function catBars() {
    var cats = R.categories.filter(function (c) { return c.median_multiple !== null; })
      .sort(function (a, b) { return b.median_multiple - a.median_multiple; }).slice(0, 9);
    var max = Math.max.apply(null, cats.map(function (c) { return c.median_multiple; }));
    $('catbars').innerHTML = cats.map(function (c) {
      return '<div class="barrow"><span class="bl">' + esc(c.category) + '</span>' +
        '<span class="btrack"><span class="bfill alt" style="width:' +
        Math.max(3, (c.median_multiple / max) * 100) + '%"></span></span>' +
        '<span class="bv">' + c.median_multiple.toFixed(2) + '× · ' + c.comps + ' comps</span></div>';
    }).join('') + '<p class="note">' + R.categories.filter(function (c) { return c.median_multiple === null; }).length +
      ' board categories have no live comp and get a zero offset.</p>';
  })();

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
      score: function (a, b) { return b.opportunity_score - a.opportunity_score || a.rank - b.rank; },
      ev: function (a, b) { return b.farm_ev_per_100 - a.farm_ev_per_100 || a.rank - b.rank; },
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
        '<td class="num"><span class="score">' + r.opportunity_score + '</span></td>' +
        '<td class="num">$' + r.farm_ev_per_100.toFixed(2) + '</td>' +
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

  function factorRow(label, shown, note) {
    return '<div class="factor"><span>' + label + '</span>' +
      '<span class="fnote">' + esc(note) + '</span>' +
      '<span class="fv">' + shown + '</span></div>';
  }

  function renderDetail() {
    var r = rows.find(function (x) { return x.slug === state.detail; }) || rows[0];
    var age = r.age_days === null ? 'tracking date not recorded'
      : 'tracked for ' + r.age_days.toLocaleString('en-US') + ' days (since ' + esc(r.listed_at) + ')';
    var pool = r.implied_value_usd * R.assumptions.airdrop_pool_share;
    $('detail').innerHTML =
      '<div class="kicker">Rank #' + r.rank + (r.watchlist ? ' · watchlist' : ' · early, below the floor') +
        ' · opportunity score ' + r.opportunity_score + '/100</div>' +
      '<h2>' + esc(r.name) + '</h2>' +
      '<div class="meta">' + esc(r.category || 'Uncategorised') + ' · ' + esc(r.chains.join(', ')) +
        '<br>' + age + ' · records no token in the snapshot</div>' +
      '<div class="bigvalue">' + full(r.implied_value_usd) +
        ' <small>implied launch value · ' + r.implied_multiple.toFixed(3) + '× its ' +
        money(r.tvl_usd) + ' TVL</small></div>' +
      '<div class="band"><span>Bear <b>' + money(r.band_usd.bear) + '</b></span>' +
        '<span>Base <b>' + money(r.band_usd.base) + '</b></span>' +
        '<span>Bull <b>' + money(r.band_usd.bull) + '</b></span>' +
        '<span class="bandnote">±½ residual SD of the comps fit</span></div>' +
      (r.flags.length
        ? '<div class="flags">' + r.flags.map(function (f) { return '<p>⚠ ' + esc(f) + '</p>'; }).join('') + '</div>'
        : '') +
      '<div class="factors">' +
        factorRow('Comps curve', money(r.factors.curve_usd), 'curve price at this TVL, category offset included') +
        factorRow('Category offset', (r.factors.category_offset_dex >= 0 ? '+' : '') +
          r.factors.category_offset_dex.toFixed(2) + ' dex', 'median live-comp residual, shrunk') +
        factorRow('TVL quality', '×' + r.factors.tvl_quality.toFixed(2),
          r.factors.tvl_quality < 1 ? 'double-counted TVL haircut' : 'TVL counted once') +
        factorRow('7-day growth', '×' + r.factors.growth.toFixed(3),
          (r.change_7d === null ? 'no 7d change recorded' : r.change_7d.toFixed(1) + '% TVL in 7 days')) +
        factorRow('Age', '×' + r.factors.age.toFixed(3), 'peaks near 18 months tracked') +
        factorRow('Chain breadth', '×' + r.factors.breadth.toFixed(3), r.chains.length + ' chains') +
      '</div>' +
      '<div class="evbox"><h3>Farm maths</h3>' +
        '<p>An ' + Math.round(R.assumptions.airdrop_pool_share * 100) + '% community pool at base value is ' +
        '<b>' + money(pool) + '</b>. Shared pro-rata by TVL at ' +
        Math.round((r.watchlist ? R.assumptions.launch_prob_watchlist : R.assumptions.launch_prob_early) * 100) +
        '% launch probability, this plan\'s expected value is <b>' + full(r.farm_ev_usd) + '</b> ' +
        '($' + r.farm_ev_per_100.toFixed(2) + ' per $100 deployed) — a conservative floor: ' +
        'points and early-user multipliers can pay several times pro-rata, and no launch pays zero.</p>' +
        '<div class="scoreparts">' +
          ['multiple', 'growth', 'breadth', 'age', 'farm_ev'].map(function (k) {
            return '<span class="chip">' + k.replace('_', ' ') + ' <b>' + r.score_parts[k] + '</b></span>';
          }).join('') +
        '</div><p class="note">Score parts are percentiles inside this board (30% multiple, 20% growth, ' +
        '15% breadth, 15% age, 20% farm EV).</p></div>' +
      '<h3>Farm plan — ' + full(r.farm_cost_usd) + ' all-in, ' + r.farm_days + ' days</h3>' +
      '<ol>' + r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<div class="planline">' +
        '<span class="chip">Capital + gas <b>' + full(r.farm_cost_usd) + '</b></span>' +
        '<span class="chip">Window <b>' + r.farm_days + ' days</b></span>' +
        '<span class="chip">TVL 7d <b>' + (r.change_7d === null ? '—' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%') + '</b></span>' +
      '</div>';
  }

  // Exclusion audit funnel.
  (function audit() {
    var a = R.audit;
    var steps = [
      ['Tracked in snapshot', a.total, ''],
      ['Already record a token', a.already_token, a.examples.already_token.join(', ')],
      ['Wrapped / staked / bridged / exchange category', a.excluded_category, a.examples.excluded_category.join(', ')],
      ['Wrapped or versioned name (a live token\'s other pool)', a.wrapped_or_versioned_name, a.examples.wrapped_or_versioned_name.join(', ')],
      ['Exchange front', a.exchange_front, a.examples.exchange_front.join(', ')],
      ['Rankable below the ' + money(R.floor_usd) + ' floor', a.rankable_below_floor, 'largest of these join the board as early rows'],
      ['On this board', a.board, R.watchlist_size + ' watchlist in full + ' + R.early_size + ' early'],
    ];
    $('audit').innerHTML = steps.map(function (s) {
      return '<div class="auditrow"><span class="al">' + esc(s[0]) + '</span>' +
        '<span class="an">' + s[1] + '</span>' +
        '<span class="ae">' + esc(s[2]) + '</span></div>';
    }).join('');
  })();

  $('live').innerHTML = R.live.map(function (p) {
    return '<div class="livecard"><div class="n">' + esc(p.name) + '</div>' +
      '<div class="m">' + esc(p.category || '—') + '<br>TVL ' + money(p.tvl_usd) +
      ' · mcap ' + money(p.mcap_usd) + ' · <span class="mult">' + p.multiple.toFixed(2) + '×</span></div></div>';
  }).join('');

  $('method').textContent =
    'Method: the board covers all ' + R.watchlist_size + ' watchlist protocols plus the ' +
    R.early_size + ' largest rankable pre-token protocols below the ' + money(R.floor_usd) +
    ' floor (wrapped, staked, bridged and exchange products of live tokens are excluded; see the audit). ' +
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
  var view = params.get('view');
  if (view === 'detail' || view === 'board') {
    // Focused view for screenshots and sharing: board (and detail) only.
    document.querySelectorAll('.top, .stats, .model, .charts').forEach(function (el) {
      el.style.display = 'none';
    });
    if (view === 'detail') document.querySelector('.controls').style.display = 'none';
  }
})();
