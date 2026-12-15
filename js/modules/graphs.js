/* Graphs module — Airport Route Navigation.
   Plain browser JS, no imports. Uses the global helpers from engine.js/data.js
   (el, esc, card, btn, field, input, select, toast, confirmDlg, historyBox,
   complexityTable, eduSection, emptyState, Player, Store, SampleData). */
(function () {
  'use strict';

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function sampleState() {
    var airports, routes;
    if (typeof SampleData !== 'undefined' && SampleData && SampleData.airports && SampleData.airports.length) {
      airports = clone(SampleData.airports);
      routes = clone(SampleData.routes || []);
    } else {
      airports = [
        { code: 'KHI', city: 'Karachi', x: 18, y: 78 },
        { code: 'LHE', city: 'Lahore', x: 62, y: 30 },
        { code: 'ISB', city: 'Islamabad', x: 58, y: 14 },
        { code: 'PEW', city: 'Peshawar', x: 42, y: 12 },
        { code: 'UET', city: 'Quetta', x: 22, y: 42 },
        { code: 'MUX', city: 'Multan', x: 48, y: 52 },
        { code: 'SKT', city: 'Sialkot', x: 74, y: 20 },
        { code: 'GWD', city: 'Gwadar', x: 6, y: 88 }
      ];
      routes = [
        { from: 'KHI', to: 'LHE', km: 1030 }, { from: 'KHI', to: 'ISB', km: 1140 },
        { from: 'KHI', to: 'UET', km: 590 }, { from: 'KHI', to: 'MUX', km: 750 },
        { from: 'KHI', to: 'GWD', km: 520 }, { from: 'LHE', to: 'ISB', km: 270 },
        { from: 'LHE', to: 'SKT', km: 110 }, { from: 'LHE', to: 'MUX', km: 320 },
        { from: 'ISB', to: 'PEW', km: 150 }, { from: 'ISB', to: 'SKT', km: 200 },
        { from: 'UET', to: 'MUX', km: 480 }, { from: 'PEW', to: 'UET', km: 700 }
      ];
    }
    return {
      airports: airports,
      routes: routes,
      directed: false,
      weighted: true,
      source: airports.length ? airports[0].code : '',
      dest: airports.length > 1 ? airports[1].code : (airports.length ? airports[0].code : '')
    };
  }

  function validState(s) {
    return s && Array.isArray(s.airports) && Array.isArray(s.routes) &&
      s.airports.every(function (a) { return a && a.code && a.city !== undefined; }) &&
      s.routes.every(function (r) { return r && r.from && r.to && isFinite(r.km); });
  }

  window.Modules = window.Modules || {};
  Modules.graphs = {
    title: 'Graphs',
    subtitle: 'Airport Route Navigation',
    icon: '◉',
    render: function (root) {
      var stored = null;
      try { stored = Store.get('graph.state', null); } catch (e) { stored = null; }
      var state = validState(stored) ? stored : sampleState();
      state.directed = !!state.directed;
      state.weighted = state.weighted !== false;
      // Drop routes pointing at unknown airports (defensive vs stale storage).
      var known = {};
      state.airports.forEach(function (a) { known[a.code] = true; });
      state.routes = state.routes.filter(function (r) { return known[r.from] && known[r.to] && r.from !== r.to; });
      if (!known[state.source]) state.source = state.airports.length ? state.airports[0].code : '';
      if (!known[state.dest]) state.dest = state.airports.length > 1 ? state.airports[1].code : state.source;

      var hist = historyBox();
      var player = null;
      var clickSetsDestNext = false;

      /* ---------- DOM skeleton ---------- */
      var intro = card('Airport Route Navigation',
        'Airports are vertices, flight routes are edges. Find how to travel between cities with BFS, DFS and Dijkstra.');
      intro.body.appendChild(el('p', 'muted',
        'Click an airport on the map to set it as the source, then click another airport (or Shift/Alt-click any airport) ' +
        'to set the destination. You can also use the Source / Destination dropdowns — map and dropdowns stay in sync. ' +
        'Toggle directed/undirected and weighted/unweighted to see how the graph, adjacency views and Dijkstra change.'));
      root.appendChild(intro.card);

      var controls = card('Controls & Algorithms', 'Choose source and destination, graph type, then run a traversal or shortest-path search.');
      var srcSel = select([], state.source);
      var dstSel = select([], state.dest);
      var directedChk = document.createElement('input'); directedChk.type = 'checkbox'; directedChk.checked = state.directed;
      var weightedChk = document.createElement('input'); weightedChk.type = 'checkbox'; weightedChk.checked = state.weighted;
      function toggleField(label, chk) {
        var wrap = el('label', 'field');
        var row = el('span', 'row gap');
        row.appendChild(chk);
        row.appendChild(el('span', '', esc(label)));
        wrap.appendChild(row);
        return wrap;
      }
      var ctrlGrid = el('div', 'form-grid');
      ctrlGrid.appendChild(field('Source airport', srcSel));
      ctrlGrid.appendChild(field('Destination airport', dstSel));
      ctrlGrid.appendChild(toggleField('Directed routes (one-way)', directedChk));
      ctrlGrid.appendChild(toggleField('Weighted (use km; off = 1 hop per route)', weightedChk));
      controls.body.appendChild(ctrlGrid);
      var algoBar = el('div', 'toolbar mt');
      algoBar.appendChild(btn('▶ BFS (breadth-first)', function () { runBFS(); }, 'primary'));
      algoBar.appendChild(btn('▶ DFS (depth-first)', function () { runDFS(); }, 'primary'));
      algoBar.appendChild(btn('▶ Dijkstra (shortest path)', function () { runDijkstra(); }, 'primary'));
      algoBar.appendChild(btn('↺ Reset to sample network', function () { resetSample(); }, 'ghost'));
      controls.body.appendChild(algoBar);
      root.appendChild(controls.card);

      var vizCard = card('Route Network Map', 'Node = airport (code + city). Edge label = distance in km (or 1 hop when unweighted).');
      var statsRow = el('div', 'row wrap gap mb');
      var svgWrap = el('div', 'svgwrap viz');
      var legend = el('div', 'legend mt');
      legend.innerHTML =
        '<span class="pill">● source</span> <span class="pill">● destination</span> ' +
        '<span class="pill">● current</span> <span class="pill">● visited / on path</span> ' +
        '<span class="pill">● in frontier (queue / stack / priority queue)</span>';
      var statusBox = el('div', 'mt');
      var distBox = el('div', 'mt');
      var resultBox = el('div', 'mt');
      resultBox.style.display = 'none';
      resultBox.style.padding = '10px 12px';
      resultBox.style.borderRadius = '8px';
      resultBox.style.background = '#dcfce7';
      resultBox.style.color = '#14532d';
      resultBox.style.fontWeight = '600';
      var playerMount = el('div', 'mt');
      vizCard.body.appendChild(statsRow);
      vizCard.body.appendChild(svgWrap);
      vizCard.body.appendChild(legend);
      vizCard.body.appendChild(statusBox);
      vizCard.body.appendChild(distBox);
      vizCard.body.appendChild(resultBox);
      vizCard.body.appendChild(playerMount);
      root.appendChild(vizCard.card);

      var editCard = card('Edit the Network', 'Add or remove airports and routes. Every view below updates immediately.');
      var editGrid = el('div', 'grid3');
      // Add airport
      var addAirportBox = el('div', '');
      addAirportBox.appendChild(el('h4', '', 'Add airport'));
      var newCodeIn = input('text', ''); newCodeIn.placeholder = 'e.g. FSD'; newCodeIn.maxLength = 5;
      var newCityIn = input('text', ''); newCityIn.placeholder = 'e.g. Faisalabad';
      addAirportBox.appendChild(field('Airport code (2–5 letters)', newCodeIn));
      addAirportBox.appendChild(field('City', newCityIn));
      addAirportBox.appendChild(btn('＋ Add airport', function () { addAirport(); }, 'primary'));
      // Add route
      var addRouteBox = el('div', '');
      addRouteBox.appendChild(el('h4', '', 'Add route'));
      var routeFromSel = select([], '');
      var routeToSel = select([], '');
      var routeKmIn = input('number', ''); routeKmIn.placeholder = 'e.g. 450'; routeKmIn.min = '1';
      addRouteBox.appendChild(field('From', routeFromSel));
      addRouteBox.appendChild(field('To', routeToSel));
      addRouteBox.appendChild(field('Distance (km)', routeKmIn));
      addRouteBox.appendChild(btn('＋ Add route', function () { addRoute(); }, 'primary'));
      // Remove airport
      var removeBox = el('div', '');
      removeBox.appendChild(el('h4', '', 'Remove airport'));
      var removeSel = select([], '');
      removeBox.appendChild(field('Airport to remove (its routes go too)', removeSel));
      removeBox.appendChild(btn('✕ Remove airport', function () { removeAirport(removeSel.value); }, 'danger'));
      removeBox.appendChild(el('p', 'muted mt', 'Remove individual routes from the route list below.'));
      editGrid.appendChild(addAirportBox);
      editGrid.appendChild(addRouteBox);
      editGrid.appendChild(removeBox);
      editCard.body.appendChild(editGrid);
      var routesBox = el('div', 'mt');
      editCard.body.appendChild(routesBox);
      root.appendChild(editCard.card);

      var adjCard = card('Adjacency Matrix & Adjacency List', 'Two classic ways to store the same graph — both respect the directed / weighted toggles.');
      var adjGrid = el('div', 'grid2');
      var matrixBox = el('div', '');
      matrixBox.appendChild(el('h4', '', 'Adjacency matrix'));
      var matrixWrap = el('div', ''); matrixWrap.style.overflowX = 'auto';
      matrixBox.appendChild(matrixWrap);
      var listBox = el('div', '');
      listBox.appendChild(el('h4', '', 'Adjacency list'));
      var listWrap = el('div', '');
      listBox.appendChild(listWrap);
      adjGrid.appendChild(matrixBox);
      adjGrid.appendChild(listBox);
      adjCard.body.appendChild(adjGrid);
      root.appendChild(adjCard.card);

      var cxCard = card('Complexity', 'V = number of airports, E = number of routes.');
      cxCard.body.appendChild(complexityTable([
        ['BFS traversal', 'O(V + E)', 'O(V + E)', 'O(V + E)', 'O(V)'],
        ['DFS traversal', 'O(V + E)', 'O(V + E)', 'O(V + E)', 'O(V)'],
        ['Dijkstra (binary heap)', 'O((V + E) log V)', 'O((V + E) log V)', 'O((V + E) log V)', 'O(V)'],
        ['Add airport', 'O(1)', 'O(1)', 'O(1)', 'O(1)'],
        ['Add route', 'O(1)', 'O(1)', 'O(1)', 'O(1)'],
        ['Remove airport (+ its routes)', 'O(V + E)', 'O(V + E)', 'O(V + E)', 'O(1)'],
        ['Check if route A→B exists (matrix)', 'O(1)', 'O(1)', 'O(1)', '—'],
        ['Check if route A→B exists (list)', 'O(1)', 'O(degree)', 'O(V)', '—']
      ]));
      root.appendChild(cxCard.card);

      root.appendChild(eduSection({
        definition: 'A graph is a set of vertices (here: airports) connected by edges (here: flight routes). ' +
          'Edges may be directed (one-way flights) or undirected (flyable both ways), and weighted (each route has a distance in km) or unweighted (each route counts as 1 hop).',
        example: 'BFS from Karachi explores level by level, so it finds the route with the fewest stops. ' +
          'Dijkstra instead always expands the airport with the smallest total distance so far, so it finds the route with the fewest kilometres — ' +
          'which may use more stops if each leg is short. DFS dives down one chain of flights as far as it can before backtracking.',
        how: 'Pick a source and destination, then run BFS, DFS or Dijkstra and step through the animation: watch the visited set grow, ' +
          'the frontier (queue for BFS, stack for DFS, priority queue for Dijkstra) change, and — for Dijkstra — the distance table relax step by step. ' +
          'Try switching weighted off: Dijkstra then minimises hops instead of kilometres. Try directed on: routes become one-way and some cities may become unreachable.'
      }));

      var histCard = card('Operation History', '');
      histCard.body.appendChild(hist.el);
      root.appendChild(histCard.card);

      player = new Player(playerMount, {
        render: function (step) { if (step && step.data) renderViz(step.data); }
      });

      /* ---------- Graph helpers ---------- */
      function codes() { return state.airports.map(function (a) { return a.code; }); }
      function airport(code) {
        for (var i = 0; i < state.airports.length; i++) if (state.airports[i].code === code) return state.airports[i];
        return null;
      }
      function weightOf(route) { return state.weighted ? route.km : 1; }
      // Adjacency: { code: [{to, km, w}, ...] } sorted by destination code.
      function adjacency() {
        var adj = {};
        codes().forEach(function (c) { adj[c] = []; });
        state.routes.forEach(function (r) {
          if (!adj[r.from] || !adj[r.to]) return;
          addAdj(adj, r.from, r.to, r.km);
          if (!state.directed) addAdj(adj, r.to, r.from, r.km);
        });
        codes().forEach(function (c) {
          adj[c].sort(function (a, b) { return a.to < b.to ? -1 : (a.to > b.to ? 1 : 0); });
        });
        return adj;
      }
      function addAdj(adj, from, to, km) {
        for (var i = 0; i < adj[from].length; i++) {
          if (adj[from][i].to === to) { // duplicate direction: keep shortest
            if (km < adj[from][i].km) { adj[from][i].km = km; adj[from][i].w = state.weighted ? km : 1; }
            return;
          }
        }
        adj[from].push({ to: to, km: km, w: state.weighted ? km : 1 });
      }
      function persist() { try { Store.set('graph.state', state); } catch (e) { /* storage unavailable */ } }
      function unit() { return state.weighted ? 'km' : 'hop(s)'; }
      function fmtDist(d) { return state.weighted ? (d + ' km') : (d + (d === 1 ? ' hop' : ' hops')); }

      /* ---------- Rendering ---------- */
      function syncSelect(sel, options, value) {
        sel.innerHTML = '';
        options.forEach(function (o) {
          var opt = document.createElement('option');
          opt.value = o.v; opt.textContent = o.t;
          sel.appendChild(opt);
        });
        sel.value = value;
      }
      function airportOptions() {
        if (!state.airports.length) return [{ v: '', t: '— no airports —' }];
        return state.airports.map(function (a) { return { v: a.code, t: a.code + ' — ' + a.city }; });
      }
      function renderStats() {
        statsRow.innerHTML = '';
        [
          '✈ ' + state.airports.length + ' airports',
          '🛣 ' + state.routes.length + ' routes',
          state.directed ? 'Directed (one-way)' : 'Undirected (both ways)',
          state.weighted ? 'Weighted (km)' : 'Unweighted (1 hop/route)',
          'Source: ' + (state.source || '—'),
          'Destination: ' + (state.dest || '—')
        ].forEach(function (t) { statsRow.appendChild(el('span', 'pill', esc(t))); });
      }

      var SVGNS = 'http://www.w3.org/2000/svg';
      function svgEl(tag, attrs) {
        var n = document.createElementNS(SVGNS, tag);
        for (var k in attrs) n.setAttribute(k, attrs[k]);
        return n;
      }

      // hl (optional animation snapshot): {visited:[], current, frontier:[],
      //   frontierLabel, order:[], edge:[from,to], pathNodes:[], pathEdges:[[f,t]],
      //   distRows:[{code,dist,prev,done}], resultText, resultBad}
      function renderViz(hl) {
        hl = hl || {};
        svgWrap.innerHTML = '';
        if (!state.airports.length) {
          svgWrap.appendChild(emptyState('No airports in the network yet. Add one below, or reset to the sample network.'));
          statusBox.innerHTML = ''; distBox.innerHTML = '';
          resultBox.style.display = 'none';
          return;
        }
        var visited = {}, frontier = {}, pathNodes = {}, pathEdges = {};
        (hl.visited || []).forEach(function (c) { visited[c] = true; });
        (hl.frontierCodes || []).forEach(function (c) { frontier[c] = true; });
        (hl.pathNodes || []).forEach(function (c) { pathNodes[c] = true; });
        (hl.pathEdges || []).forEach(function (e) {
          pathEdges[e[0] + '>' + e[1]] = true;
          if (!state.directed) pathEdges[e[1] + '>' + e[0]] = true;
        });

        var svg = svgEl('svg', { viewBox: '0 0 100 100', role: 'img', 'aria-label': 'Airport route network map' });
        svg.style.width = '100%';
        svg.style.height = 'auto';
        svg.style.maxHeight = '560px';
        svg.style.display = 'block';
        svg.style.background = '#f1f5f9';
        svg.style.borderRadius = '10px';

        var defs = svgEl('defs', {});
        var marker = svgEl('marker', {
          id: 'graph-arrow', viewBox: '0 0 10 10', refX: '9', refY: '5',
          markerWidth: '2.2', markerHeight: '2.2', orient: 'auto-start-reverse'
        });
        marker.appendChild(svgEl('path', { d: 'M 0 0 L 10 5 L 0 10 z', fill: '#475569' }));
        defs.appendChild(marker);
        var markerHot = svgEl('marker', {
          id: 'graph-arrow-hot', viewBox: '0 0 10 10', refX: '9', refY: '5',
          markerWidth: '2.2', markerHeight: '2.2', orient: 'auto-start-reverse'
        });
        markerHot.appendChild(svgEl('path', { d: 'M 0 0 L 10 5 L 0 10 z', fill: '#16a34a' }));
        defs.appendChild(markerHot);
        svg.appendChild(defs);

        function hasReverse(r) {
          return state.routes.some(function (o) { return o.from === r.to && o.to === r.from; });
        }

        // Edges first (under nodes).
        state.routes.forEach(function (r) {
          var a = airport(r.from), b = airport(r.to);
          if (!a || !b) return;
          var isPath = !!pathEdges[r.from + '>' + r.to];
          var isExamined = hl.edge && hl.edge[0] === r.from && hl.edge[1] === r.to;
          var stroke = isPath ? '#16a34a' : (isExamined ? '#f59e0b' : '#94a3b8');
          var width = isPath ? 1.1 : (isExamined ? 0.9 : 0.45);
          var curved = state.directed && hasReverse(r);
          var dx = b.x - a.x, dy = b.y - a.y;
          var len = Math.sqrt(dx * dx + dy * dy) || 1;
          var ux = dx / len, uy = dy / len;
          var nodeR = 4.6;
          var x1 = a.x + ux * nodeR, y1 = a.y + uy * nodeR;
          var x2 = b.x - ux * (nodeR + (state.directed ? 1.6 : 0)), y2 = b.y - uy * (nodeR + (state.directed ? 1.6 : 0));
          var midX = (a.x + b.x) / 2, midY = (a.y + b.y) / 2;
          var shape;
          if (curved) {
            var bend = 4.5;
            var cx = midX - uy * bend, cy = midY + ux * bend;
            shape = svgEl('path', {
              d: 'M ' + x1 + ' ' + y1 + ' Q ' + cx + ' ' + cy + ' ' + x2 + ' ' + y2,
              fill: 'none', stroke: stroke, 'stroke-width': width, 'stroke-linecap': 'round'
            });
            midX = (x1 + 2 * cx + x2) / 4; midY = (y1 + 2 * cy + y2) / 4;
          } else {
            shape = svgEl('line', {
              x1: x1, y1: y1, x2: x2, y2: y2,
              stroke: stroke, 'stroke-width': width, 'stroke-linecap': 'round'
            });
          }
          if (!state.weighted && !isPath) shape.setAttribute('stroke-dasharray', '1.6 1.2');
          if (state.directed) shape.setAttribute('marker-end', 'url(#' + (isPath ? 'graph-arrow-hot' : 'graph-arrow') + ')');
          var title = svgEl('title', {});
          title.textContent = r.from + (state.directed ? ' → ' : ' ↔ ') + r.to + ' : ' + r.km + ' km';
          shape.appendChild(title);
          svg.appendChild(shape);
          var label = svgEl('text', {
            x: midX, y: midY - 0.8, 'text-anchor': 'middle',
            'font-size': '2.5', fill: isPath ? '#15803d' : '#475569',
            'font-weight': isPath ? '700' : '500',
            style: 'paint-order:stroke;stroke:#f1f5f9;stroke-width:0.7px;'
          });
          label.textContent = state.weighted ? String(r.km) : '1';
          svg.appendChild(label);
        });

        // Nodes.
        state.airports.forEach(function (a) {
          var g = svgEl('g', { style: 'cursor:pointer' });
          var fill = '#ffffff';
          if (frontier[a.code]) fill = '#93c5fd';
          if (visited[a.code]) fill = '#86efac';
          if (pathNodes[a.code]) fill = '#22c55e';
          if (hl.current === a.code) fill = '#f59e0b';
          var stroke = '#334155', sw = 0.45;
          if (a.code === state.source) { stroke = '#2563eb'; sw = 0.9; }
          if (a.code === state.dest) { stroke = '#dc2626'; sw = 0.9; }
          var circle = svgEl('circle', { cx: a.x, cy: a.y, r: 4.6, fill: fill, stroke: stroke, 'stroke-width': sw });
          var title = svgEl('title', {});
          title.textContent = a.code + ' — ' + a.city + ' (click: source, Shift/Alt-click: destination)';
          circle.appendChild(title);
          g.appendChild(circle);
          var codeText = svgEl('text', {
            x: a.x, y: a.y + 0.9, 'text-anchor': 'middle',
            'font-size': '2.5', 'font-weight': '700',
            fill: pathNodes[a.code] && hl.current !== a.code ? '#052e16' : '#0f172a'
          });
          codeText.textContent = a.code;
          g.appendChild(codeText);
          var cityText = svgEl('text', {
            x: a.x, y: a.y + 7.6, 'text-anchor': 'middle',
            'font-size': '2.4', fill: '#334155',
            style: 'paint-order:stroke;stroke:#f1f5f9;stroke-width:0.7px;'
          });
          cityText.textContent = a.city;
          g.appendChild(cityText);
          if (a.code === state.source || a.code === state.dest) {
            var isSrc = a.code === state.source;
            var badge = svgEl('circle', {
              cx: a.x + 4.1, cy: a.y - 4.1, r: 1.9,
              fill: isSrc ? '#2563eb' : '#dc2626', stroke: '#ffffff', 'stroke-width': 0.4
            });
            g.appendChild(badge);
            var badgeText = svgEl('text', {
              x: a.x + 4.1, y: a.y - 3.25, 'text-anchor': 'middle',
              'font-size': '2.2', 'font-weight': '700', fill: '#ffffff'
            });
            badgeText.textContent = isSrc ? 'S' : 'D';
            g.appendChild(badgeText);
          }
          g.addEventListener('click', function (ev) { onNodeClick(a.code, ev); });
          svg.appendChild(g);
        });
        svgWrap.appendChild(svg);

        // Status / frontier panel.
        statusBox.innerHTML = '';
        if (hl.visited || hl.frontier || hl.current) {
          var rows = [];
          if (hl.current) rows.push(['Current', hl.current]);
          if (hl.order && hl.order.length) rows.push(['Visit order', hl.order.join(' → ')]);
          else if (hl.visited && hl.visited.length) rows.push(['Visited', hl.visited.join(', ')]);
          if (hl.frontier) rows.push([hl.frontierLabel || 'Frontier', hl.frontier.length ? hl.frontier.join('  ·  ') : '(empty)']);
          rows.forEach(function (r) {
            var line = el('div', 'row wrap gap');
            line.appendChild(el('span', 'badge badge-info', esc(r[0])));
            line.appendChild(el('span', '', esc(r[1])));
            statusBox.appendChild(line);
          });
        } else {
          statusBox.appendChild(el('p', 'muted',
            'Source ' + (state.source || '—') + ' → Destination ' + (state.dest || '—') +
            '. Click airports on the map to change them, then run BFS, DFS or Dijkstra.'));
        }

        // Dijkstra distance table (only during Dijkstra animation).
        distBox.innerHTML = '';
        if (hl.distRows && hl.distRows.length) {
          distBox.appendChild(el('h4', '', 'Distance table — dist[airport] from ' + state.source + ' (' + unit() + ')'));
          var table = el('table', 'table');
          var thead = el('thead', '');
          var htr = el('tr', '');
          ['Airport', 'dist', 'via (prev)', 'Status'].forEach(function (h) { htr.appendChild(el('th', '', esc(h))); });
          thead.appendChild(htr); table.appendChild(thead);
          var tbody = el('tbody', '');
          hl.distRows.forEach(function (r) {
            var tr = el('tr', '');
            if (r.code === hl.current) tr.style.background = '#fef3c7';
            else if (r.done) tr.style.background = '#dcfce7';
            tr.appendChild(el('td', '', '<strong>' + esc(r.code) + '</strong>'));
            tr.appendChild(el('td', '', esc(r.dist)));
            tr.appendChild(el('td', '', esc(r.prev || '—')));
            tr.appendChild(el('td', '', r.done ? '<span class="badge badge-ok">finalised</span>'
              : (r.code === hl.current ? '<span class="badge badge-warn">expanding</span>' : '<span class="muted">tentative</span>')));
            tbody.appendChild(tr);
          });
          table.appendChild(tbody);
          distBox.appendChild(table);
        }

        if (hl.resultText) {
          resultBox.style.display = '';
          resultBox.style.background = hl.resultBad ? '#fee2e2' : '#dcfce7';
          resultBox.style.color = hl.resultBad ? '#7f1d1d' : '#14532d';
          resultBox.textContent = hl.resultText;
        } else {
          resultBox.style.display = 'none';
          resultBox.textContent = '';
        }
      }

      function renderMatrix() {
        matrixWrap.innerHTML = '';
        if (!state.airports.length) { matrixWrap.appendChild(emptyState('No airports — matrix is empty.')); return; }
        var adj = adjacency();
        var table = el('table', 'table');
        var thead = el('thead', '');
        var htr = el('tr', '');
        htr.appendChild(el('th', '', 'from \\ to'));
        codes().forEach(function (c) { htr.appendChild(el('th', '', esc(c))); });
        thead.appendChild(htr); table.appendChild(thead);
        var tbody = el('tbody', '');
        codes().forEach(function (from) {
          var tr = el('tr', '');
          tr.appendChild(el('th', '', esc(from)));
          codes().forEach(function (to) {
            var td;
            if (from === to) {
              td = el('td', 'muted', '0');
            } else {
              var edge = null;
              adj[from].forEach(function (e) { if (e.to === to) edge = e; });
              if (edge) {
                td = el('td', '', '<strong>' + esc(state.weighted ? edge.km : 1) + '</strong>');
                td.style.background = '#dbeafe';
              } else {
                td = el('td', 'muted', '—');
              }
            }
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        matrixWrap.appendChild(table);
        matrixWrap.appendChild(el('p', 'muted mt',
          state.weighted ? 'Cell = distance in km. — means no direct route.'
                         : 'Cell = 1 for every direct route (unweighted). — means no direct route.'));
      }

      function renderList() {
        listWrap.innerHTML = '';
        if (!state.airports.length) { listWrap.appendChild(emptyState('No airports — list is empty.')); return; }
        var adj = adjacency();
        codes().forEach(function (code) {
          var row = el('div', 'row wrap gap');
          row.style.marginBottom = '6px';
          row.appendChild(el('span', 'badge badge-info', esc(code)));
          row.appendChild(el('span', 'arrow', state.directed ? '→' : '↔'));
          if (!adj[code].length) {
            row.appendChild(el('span', 'muted', 'no outgoing routes'));
          } else {
            adj[code].forEach(function (e) {
              row.appendChild(el('span', 'tag', esc(e.to + (state.weighted ? ' (' + e.km + ' km)' : ' (1 hop)'))));
            });
          }
          listWrap.appendChild(row);
        });
      }

      function renderRoutes() {
        routesBox.innerHTML = '';
        routesBox.appendChild(el('h4', '', 'Routes (' + state.routes.length + ')'));
        if (!state.routes.length) {
          routesBox.appendChild(emptyState('No routes yet. Add a route above so planes can fly somewhere.'));
          return;
        }
        var table = el('table', 'table');
        var thead = el('thead', '');
        var htr = el('tr', '');
        ['From', '', 'To', 'Distance', 'Action'].forEach(function (h) { htr.appendChild(el('th', '', esc(h))); });
        thead.appendChild(htr); table.appendChild(thead);
        var tbody = el('tbody', '');
        state.routes.forEach(function (r, idx) {
          var tr = el('tr', '');
          tr.appendChild(el('td', '', '<strong>' + esc(r.from) + '</strong> ' + esc((airport(r.from) || {}).city || '')));
          tr.appendChild(el('td', '', state.directed ? '→' : '↔'));
          tr.appendChild(el('td', '', '<strong>' + esc(r.to) + '</strong> ' + esc((airport(r.to) || {}).city || '')));
          tr.appendChild(el('td', '', esc(r.km + ' km')));
          var td = el('td', '');
          td.appendChild(btn('✕ Remove', function () { removeRoute(idx); }, 'danger'));
          tr.appendChild(td);
          tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        routesBox.appendChild(table);
      }

      function renderAll(hl) {
        renderStats();
        var opts = airportOptions();
        syncSelect(srcSel, opts, state.source);
        syncSelect(dstSel, opts, state.dest);
        syncSelect(removeSel, opts, state.airports.length ? removeSel.value && airport(removeSel.value) ? removeSel.value : state.airports[0].code : '');
        var fromVal = airport(routeFromSel.value) ? routeFromSel.value : state.source;
        var toVal = airport(routeToSel.value) ? routeToSel.value : state.dest;
        syncSelect(routeFromSel, opts, fromVal);
        syncSelect(routeToSel, opts, toVal);
        directedChk.checked = state.directed;
        weightedChk.checked = state.weighted;
        renderViz(hl || null);
        renderMatrix();
        renderList();
        renderRoutes();
        persist();
      }

      /* ---------- Selection & toggles ---------- */
      function onNodeClick(code, ev) {
        if (ev && (ev.shiftKey || ev.altKey)) {
          state.dest = code;
          clickSetsDestNext = false;
          toast('Destination set to ' + code + ' (' + airport(code).city + ')', 'ok');
          hist.log('Destination set to ' + code + ' via Shift/Alt-click on the map.');
        } else if (clickSetsDestNext && code !== state.source) {
          state.dest = code;
          clickSetsDestNext = false;
          toast('Destination set to ' + code + ' (' + airport(code).city + ')', 'ok');
          hist.log('Destination set to ' + code + ' via map click.');
        } else {
          state.source = code;
          clickSetsDestNext = true;
          toast('Source set to ' + code + ' (' + airport(code).city + '). Click another airport for the destination.', 'ok');
          hist.log('Source set to ' + code + ' via map click.');
        }
        renderAll(null);
      }
      srcSel.addEventListener('change', function () {
        state.source = srcSel.value; clickSetsDestNext = false;
        hist.log('Source set to ' + state.source + '.');
        renderAll(null);
      });
      dstSel.addEventListener('change', function () {
        state.dest = dstSel.value; clickSetsDestNext = false;
        hist.log('Destination set to ' + state.dest + '.');
        renderAll(null);
      });
      directedChk.addEventListener('change', function () {
        state.directed = directedChk.checked;
        hist.log(state.directed ? 'Graph switched to DIRECTED: every route is now one-way (from → to).'
                                 : 'Graph switched to UNDIRECTED: every route can be flown both ways.');
        toast(state.directed ? 'Directed mode: routes are one-way' : 'Undirected mode: routes work both ways', 'ok');
        renderAll(null);
      });
      weightedChk.addEventListener('change', function () {
        state.weighted = weightedChk.checked;
        hist.log(state.weighted ? 'Graph switched to WEIGHTED: Dijkstra minimises total kilometres.'
                                 : 'Graph switched to UNWEIGHTED: every route costs 1 hop, Dijkstra minimises stops.');
        toast(state.weighted ? 'Weighted mode: distances in km' : 'Unweighted mode: each route = 1 hop', 'ok');
        renderAll(null);
      });

      /* ---------- Edit operations ---------- */
      function autoPlace() {
        var best = { x: 50, y: 50 }, bestScore = -1;
        for (var x = 8; x <= 92; x += 7) {
          for (var y = 10; y <= 90; y += 8) {
            var minD = Infinity;
            state.airports.forEach(function (a) {
              var d = Math.sqrt((a.x - x) * (a.x - x) + (a.y - y) * (a.y - y));
              if (d < minD) minD = d;
            });
            if (!state.airports.length) minD = 100 - Math.abs(x - 50) - Math.abs(y - 50);
            if (minD > bestScore) { bestScore = minD; best = { x: x, y: y }; }
          }
        }
        return best;
      }

      function addAirport() {
        var code = (newCodeIn.value || '').trim().toUpperCase();
        var city = (newCityIn.value || '').trim();
        if (!/^[A-Z]{2,5}$/.test(code)) { toast('Airport code must be 2–5 letters, e.g. FSD', 'err'); return; }
        if (!city) { toast('Please enter the city name', 'err'); return; }
        if (airport(code)) { toast('Airport ' + code + ' already exists', 'err'); return; }
        var pos = autoPlace();
        state.airports.push({ code: code, city: city, x: pos.x, y: pos.y });
        if (!state.source) state.source = code;
        if (!state.dest) state.dest = code;
        newCodeIn.value = ''; newCityIn.value = '';
        hist.log('Added airport ' + code + ' (' + city + ') at map position (' + pos.x + ', ' + pos.y + ').');
        toast('Airport ' + code + ' added', 'ok');
        renderAll(null);
      }

      function addRoute() {
        var from = routeFromSel.value, to = routeToSel.value;
        var km = Number(routeKmIn.value);
        if (!airport(from) || !airport(to)) { toast('Choose two existing airports for the route', 'err'); return; }
        if (from === to) { toast('Self-loop not allowed: a route needs two different airports', 'err'); return; }
        if (!isFinite(km) || km <= 0) { toast('Distance must be a positive number of km', 'err'); return; }
        if (km > 20000) { toast('Distance looks too large — max 20,000 km', 'err'); return; }
        var dupe = state.routes.some(function (r) {
          return (r.from === from && r.to === to) ||
                 (!state.directed && r.from === to && r.to === from);
        });
        if (dupe) {
          toast('Route ' + from + (state.directed ? ' → ' : ' ↔ ') + to + ' already exists', 'err');
          return;
        }
        state.routes.push({ from: from, to: to, km: Math.round(km) });
        routeKmIn.value = '';
        hist.log('Added route ' + from + (state.directed ? ' → ' : ' ↔ ') + to + ' (' + Math.round(km) + ' km).');
        toast('Route ' + from + ' → ' + to + ' added', 'ok');
        renderAll(null);
      }

      function removeAirport(code) {
        if (!airport(code)) { toast('Choose an airport to remove', 'err'); return; }
        var affected = state.routes.filter(function (r) { return r.from === code || r.to === code; }).length;
        confirmDlg('Remove airport ' + code + ' (' + airport(code).city + ') and its ' + affected + ' route(s)?').then(function (ok) {
          if (!ok) return;
          state.airports = state.airports.filter(function (a) { return a.code !== code; });
          state.routes = state.routes.filter(function (r) { return r.from !== code && r.to !== code; });
          if (state.source === code) state.source = state.airports.length ? state.airports[0].code : '';
          if (state.dest === code) state.dest = state.airports.length > 1 ? state.airports[1].code : state.source;
          clickSetsDestNext = false;
          hist.log('Removed airport ' + code + ' and its ' + affected + ' route(s).');
          toast('Airport ' + code + ' removed', 'ok');
          renderAll(null);
        });
      }

      function removeRoute(idx) {
        var r = state.routes[idx];
        if (!r) return;
        confirmDlg('Remove route ' + r.from + (state.directed ? ' → ' : ' ↔ ') + r.to + ' (' + r.km + ' km)?').then(function (ok) {
          if (!ok) return;
          state.routes.splice(idx, 1);
          hist.log('Removed route ' + r.from + ' → ' + r.to + ' (' + r.km + ' km).');
          toast('Route removed', 'ok');
          renderAll(null);
        });
      }

      function resetSample() {
        confirmDlg('Reset the network to the sample airports and routes? Your edits will be lost.').then(function (ok) {
          if (!ok) return;
          state = sampleState();
          clickSetsDestNext = false;
          hist.log('Network reset to the sample airports and routes.');
          toast('Sample network restored', 'ok');
          renderAll(null);
        });
      }

      /* ---------- Algorithms (real execution → Player steps) ---------- */
      function guardRun() {
        if (!state.airports.length) { toast('No airports in the network — add one or reset to sample', 'err'); return false; }
        if (!airport(state.source)) { toast('Choose a source airport first', 'err'); return false; }
        return true;
      }
      function reconstruct(parent, target) {
        var path = [], cur = target;
        while (cur) { path.unshift(cur); if (cur === state.source) break; cur = parent[cur]; }
        return (path.length && path[0] === state.source) ? path : null;
      }
      function pathEdgesOf(path) {
        var edges = [];
        for (var i = 0; i + 1 < path.length; i++) edges.push([path[i], path[i + 1]]);
        return edges;
      }

      function runBFS() {
        if (!guardRun()) return;
        var adj = adjacency(), src = state.source;
        var visited = {}, parent = {}, level = {}, order = [], queue = [src];
        visited[src] = true; level[src] = 0; parent[src] = null;
        var steps = [];
        function snap(text, current, edge) {
          steps.push({
            text: text,
            data: {
              visited: Object.keys(visited), order: order.slice(), current: current || null,
              frontier: queue.slice(), frontierCodes: queue.slice(), frontierLabel: 'Queue (front → back)',
              edge: edge || null
            }
          });
        }
        snap('Start BFS at ' + src + ' (' + airport(src).city + '). Mark it visited and enqueue it. ' +
             'BFS explores level by level, so the first time we reach an airport is via the fewest stops.', null, null);
        while (queue.length) {
          var cur = queue.shift();
          order.push(cur);
          snap('Dequeue ' + cur + ' (level ' + level[cur] + ' — ' + level[cur] + ' stop(s) from ' + src +
               ') and visit it. Now check its neighbours: ' +
               (adj[cur].length ? adj[cur].map(function (e) { return e.to; }).join(', ') : 'none') + '.', cur, null);
          adj[cur].forEach(function (e) {
            if (!visited[e.to]) {
              visited[e.to] = true; parent[e.to] = cur; level[e.to] = level[cur] + 1;
              queue.push(e.to);
              snap('Discover ' + e.to + ' from ' + cur + ': mark visited, remember parent ' + cur +
                   ', enqueue at level ' + level[e.to] + '.', cur, [cur, e.to]);
            } else {
              snap(e.to + ' is already visited — skip it (BFS never revisits an airport).', cur, [cur, e.to]);
            }
          });
        }
        var reached = !!visited[state.dest];
        var path = reached ? reconstruct(parent, state.dest) : null;
        var resultText = 'BFS visit order: ' + order.join(' → ') + '. ' +
          (path ? ('Fewest-stops route to ' + state.dest + ': ' + path.join(' → ') +
                   ' (' + (path.length - 1) + ' flight(s)).')
                : (state.dest + ' is NOT reachable from ' + src + ' in this network.'));
        steps.push({
          text: 'Queue is empty — BFS finished. ' + resultText,
          data: {
            visited: Object.keys(visited), order: order.slice(), current: null,
            frontier: [], frontierCodes: [], frontierLabel: 'Queue (front → back)',
            pathNodes: path || [], pathEdges: path ? pathEdgesOf(path) : [],
            resultText: resultText, resultBad: !path
          }
        });
        hist.log('BFS from ' + src + ': visited ' + order.join(' → ') +
                 (path ? ('; fewest-stops route to ' + state.dest + ' is ' + path.join(' → ') + '.')
                       : ('; ' + state.dest + ' unreachable.')));
        toast(path ? 'BFS done — ' + state.dest + ' reached in ' + (path.length - 1) + ' flight(s)'
                   : 'BFS done — ' + state.dest + ' is unreachable from ' + src, path ? 'ok' : 'warn');
        player.load(steps, 'BFS from ' + src);
      }

      function runDFS() {
        if (!guardRun()) return;
        var adj = adjacency(), src = state.source;
        var visited = {}, parent = {}, order = [], stack = [src];
        visited[src] = true; parent[src] = null;
        var steps = [];
        function snap(text, current, edge) {
          steps.push({
            text: text,
            data: {
              visited: Object.keys(visited), order: order.slice(), current: current || null,
              frontier: stack.slice().reverse(), frontierCodes: stack.slice(),
              frontierLabel: 'Stack (top → bottom)', edge: edge || null
            }
          });
        }
        snap('Start DFS at ' + src + ' (' + airport(src).city + '). Mark it visited and push it on the stack. ' +
             'DFS dives as deep as possible along one chain of flights before backtracking.', null, null);
        while (stack.length) {
          var cur = stack.pop();
          order.push(cur);
          snap('Pop ' + cur + ' from the stack and visit it. Push its unvisited neighbours ' +
               '(in reverse order, so the alphabetically first neighbour is explored first).', cur, null);
          var neighbours = adj[cur].slice().reverse();
          neighbours.forEach(function (e) {
            if (!visited[e.to]) {
              visited[e.to] = true; parent[e.to] = cur;
              stack.push(e.to);
              snap('Push ' + e.to + ' (reached from ' + cur + ') onto the stack — DFS will dive into it before ' +
                   'trying ' + cur + '’s other neighbours.', cur, [cur, e.to]);
            }
          });
        }
        var reached = !!visited[state.dest];
        var path = reached ? reconstruct(parent, state.dest) : null;
        var resultText = 'DFS visit order: ' + order.join(' → ') + '. ' +
          (path ? ('One DFS route to ' + state.dest + ': ' + path.join(' → ') +
                   ' (DFS does not guarantee the shortest route).')
                : (state.dest + ' is NOT reachable from ' + src + ' in this network.'));
        steps.push({
          text: 'Stack is empty — DFS finished. ' + resultText,
          data: {
            visited: Object.keys(visited), order: order.slice(), current: null,
            frontier: [], frontierCodes: [], frontierLabel: 'Stack (top → bottom)',
            pathNodes: path || [], pathEdges: path ? pathEdgesOf(path) : [],
            resultText: resultText, resultBad: !path
          }
        });
        hist.log('DFS from ' + src + ': visited ' + order.join(' → ') +
                 (path ? ('; route found to ' + state.dest + ': ' + path.join(' → ') + '.')
                       : ('; ' + state.dest + ' unreachable.')));
        toast(path ? 'DFS done — ' + state.dest + ' reached' : 'DFS done — ' + state.dest + ' is unreachable from ' + src,
              path ? 'ok' : 'warn');
        player.load(steps, 'DFS from ' + src);
      }

      function runDijkstra() {
        if (!guardRun()) return;
        var adj = adjacency(), src = state.source, dst = state.dest;
        var dist = {}, prev = {}, done = {};
        codes().forEach(function (c) { dist[c] = Infinity; prev[c] = null; });
        dist[src] = 0;
        var pq = [{ code: src, d: 0 }];
        var steps = [], comparisons = 0;
        function distRows(current) {
          return codes().map(function (c) {
            return {
              code: c,
              dist: dist[c] === Infinity ? '∞' : String(dist[c]),
              prev: prev[c], done: !!done[c]
            };
          });
        }
        function pqText() {
          return pq.slice().sort(function (a, b) { return a.d - b.d; })
            .map(function (e) { return e.code + ' (' + e.d + ')'; });
        }
        function snap(text, current, edge, extra) {
          var data = {
            visited: Object.keys(done), order: codes().filter(function (c) { return done[c]; }),
            current: current || null,
            frontier: pqText(), frontierCodes: pq.map(function (e) { return e.code; }),
            frontierLabel: 'Priority queue (smallest dist first)',
            edge: edge || null, distRows: distRows(current)
          };
          if (extra) for (var k in extra) data[k] = extra[k];
          steps.push({ text: text, data: data, comparisons: comparisons });
        }
        snap('Initialise: dist[' + src + '] = 0, every other airport = ∞. Push ' + src + ' into the priority queue. ' +
             (state.weighted ? 'Edge cost = kilometres, so Dijkstra finds the shortest distance.'
                             : 'Unweighted mode: every edge costs 1, so Dijkstra finds the fewest hops.'), null, null);
        while (pq.length) {
          pq.sort(function (a, b) { return a.d - b.d; });
          var entry = pq.shift();
          var cur = entry.code;
          if (done[cur]) {
            snap('Stale priority-queue entry ' + cur + ' (' + entry.d + ') — ' + cur +
                 ' is already finalised with a smaller distance, so discard it.', cur, null);
            continue;
          }
          done[cur] = true;
          snap('Extract the smallest: ' + cur + ' with dist = ' + fmtDist(dist[cur]) +
               '. This is final — no cheaper route to ' + cur + ' can exist. Relax its outgoing routes:', cur, null);
          adj[cur].forEach(function (e) {
            comparisons++;
            var nd = dist[cur] + e.w;
            if (nd < dist[e.to]) {
              var old = dist[e.to] === Infinity ? '∞' : dist[e.to];
              dist[e.to] = nd; prev[e.to] = cur;
              pq.push({ code: e.to, d: nd });
              snap('Relax ' + cur + ' → ' + e.to + ': ' + dist[cur] + ' + ' + e.w + ' = ' + nd +
                   ' < ' + old + ', so update dist[' + e.to + '] = ' + nd + ', prev[' + e.to + '] = ' + cur +
                   ', and push ' + e.to + ' (' + nd + ') into the priority queue.', cur, [cur, e.to]);
            } else {
              snap('Relax ' + cur + ' → ' + e.to + ': ' + dist[cur] + ' + ' + e.w + ' = ' + nd +
                   ' is not better than dist[' + e.to + '] = ' + (dist[e.to] === Infinity ? '∞' : dist[e.to]) +
                   ', so nothing changes.', cur, [cur, e.to]);
            }
          });
        }
        var path = null, resultText, resultBad = false;
        if (dist[dst] === Infinity) {
          resultBad = true;
          resultText = '✈ ' + dst + ' (' + (airport(dst) ? esc(airport(dst).city) : '') + ') is UNREACHABLE from ' + src +
            ' — dist[' + dst + '] stayed ∞. ' +
            (state.directed ? 'Try undirected mode or add a route into ' + dst + '.'
                            : 'Add a route connecting it to the network.');
          snap('Priority queue is empty. ' + resultText, null, null,
               { resultText: resultText, resultBad: true, frontier: [], frontierCodes: [] });
        } else {
          path = reconstruct(prev, dst);
          resultText = 'Shortest path: ' + path.join(' → ') + '  •  Total distance: ' + fmtDist(dist[dst]) +
            (state.weighted ? '' : ' (unweighted mode — switch weighted on for kilometres)') +
            '  •  ' + (path.length - 1) + ' flight(s).';
          // Reveal the path edge by edge.
          for (var i = 1; i < path.length; i++) {
            var partial = path.slice(0, i + 1);
            snap('Reconstruct the path by following prev[] backwards from ' + dst + ': ' +
                 partial.join(' → ') + ' so far…', path[i], [path[i - 1], path[i]],
                 { pathNodes: partial, pathEdges: pathEdgesOf(partial), frontier: [], frontierCodes: [] });
          }
          snap('Done. ' + resultText, dst, null,
               { pathNodes: path, pathEdges: pathEdgesOf(path), frontier: [], frontierCodes: [],
                 resultText: resultText, resultBad: false });
        }
        hist.log('Dijkstra ' + src + ' → ' + dst + ' (' + (state.weighted ? 'weighted, km' : 'unweighted, hops') +
                 (state.directed ? ', directed' : ', undirected') + '): ' +
                 (path ? path.join(' → ') + ' = ' + fmtDist(dist[dst]) : 'unreachable') + '.');
        toast(path ? 'Shortest path ' + path.join(' → ') + ' = ' + fmtDist(dist[dst])
                   : dst + ' is unreachable from ' + src, path ? 'ok' : 'warn');
        player.load(steps, 'Dijkstra ' + src + ' → ' + dst);
      }

      renderAll(null);
      hist.log('Graph loaded: ' + state.airports.length + ' airports, ' + state.routes.length + ' routes (' +
               (state.directed ? 'directed' : 'undirected') + ', ' + (state.weighted ? 'weighted' : 'unweighted') + ').');
    }
  };
})();
