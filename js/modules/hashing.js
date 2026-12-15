/* Hashing module — Ticket ID Management.
   Plain browser JS, no imports. Uses the global helpers from engine.js/data.js
   (el, esc, card, btn, field, input, select, toast, confirmDlg, historyBox,
   complexityTable, eduSection, emptyState, Player, Store, SampleData).

   Hash function (shown explicitly in the UI):
     h(id) = (sum of the character codes of id) mod tableSize
     e.g. h(TKT-1042) = 487 mod 11 = 3

   Collision strategies: separate chaining, linear probing, quadratic probing.
   Probing deletion uses tombstones so later probe chains stay searchable. */
(function () {
  'use strict';

  var STATUSES = ['Confirmed', 'Checked-in', 'Boarding', 'Waitlisted', 'Cancelled'];
  var STRATEGIES = [
    { v: 'chaining', t: 'Separate chaining (linked list per bucket)' },
    { v: 'linear', t: 'Linear probing (h, h+1, h+2, …)' },
    { v: 'quadratic', t: 'Quadratic probing (h, h+1², h+2², …)' }
  ];

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function isPrime(n) {
    if (n < 2) return false;
    for (var i = 2; i * i <= n; i++) if (n % i === 0) return false;
    return true;
  }
  function charCodeSum(id) {
    var sum = 0;
    for (var i = 0; i < id.length; i++) sum += id.charCodeAt(i);
    return sum;
  }

  function sampleTickets() {
    // TKT-1042, TKT-1024 and TKT-1204 all hash to bucket 3 at size 11
    // (same digit sum ⇒ same character-code sum 487 ⇒ 487 mod 11 = 3),
    // so collisions are visible immediately in every strategy.
    return [
      { id: 'TKT-1042', passenger: 'Tanveer Ul Hassan', flightId: 'PK-301', destination: 'KHI', status: 'Confirmed' },
      { id: 'TKT-1024', passenger: 'Summaia Khan', flightId: 'PK-301', destination: 'KHI', status: 'Checked-in' },
      { id: 'TKT-1204', passenger: 'Abid Ali', flightId: 'PK-305', destination: 'LHE', status: 'Confirmed' },
      { id: 'TKT-2001', passenger: 'Hina Mehak', flightId: 'PK-310', destination: 'ISB', status: 'Boarding' },
      { id: 'TKT-3050', passenger: 'Muhammad Zeeshan', flightId: 'PK-320', destination: 'PEW', status: 'Waitlisted' },
      { id: 'TKT-4510', passenger: 'Noor Fatima', flightId: 'PK-330', destination: 'MUX', status: 'Confirmed' }
    ];
  }

  function emptyTable(size, strategy) {
    var table = [];
    for (var i = 0; i < size; i++) table.push(strategy === 'chaining' ? [] : null);
    return table;
  }
  function isTombstone(slot) { return !!slot && slot.tombstone === true; }

  function hashOf(id, size) {
    var sum = charCodeSum(id);
    return { sum: sum, home: sum % size };
  }
  function hashExpr(id, size) {
    var h = hashOf(id, size);
    return 'h(' + id + ') = ' + h.sum + ' mod ' + size + ' = ' + h.home;
  }
  function probeIndex(home, i, size, strategy) {
    if (strategy === 'linear') return (home + i) % size;
    return (home + i * i) % size; // quadratic
  }
  function probeFormula(home, i, size, strategy) {
    if (i === 0) return 'h = ' + home;
    if (strategy === 'linear') return '(' + home + ' + ' + i + ') mod ' + size + ' = ' + probeIndex(home, i, size, strategy);
    return '(' + home + ' + ' + i + '²) mod ' + size + ' = ' + probeIndex(home, i, size, strategy);
  }

  // Insert into a table (mutates it). Returns {ok, home, slot, probes, duplicate, reason}.
  function insertInto(table, size, strategy, ticket) {
    var home = hashOf(ticket.id, size).home;
    if (strategy === 'chaining') {
      var chain = table[home];
      for (var j = 0; j < chain.length; j++) {
        if (chain[j].id === ticket.id) return { ok: false, duplicate: true, home: home, probes: [home] };
      }
      chain.push(clone(ticket));
      return { ok: true, home: home, slot: home, probes: [home], chainIndex: chain.length - 1 };
    }
    var probes = [], firstTombstone = -1;
    for (var i = 0; i < size; i++) {
      var idx = probeIndex(home, i, size, strategy);
      if (probes.indexOf(idx) !== -1 && strategy === 'quadratic') {
        // Quadratic probing can revisit slots; a repeated slot means the
        // remaining cycle will not reach new slots.
        if (firstTombstone === -1) break;
        else break;
      }
      probes.push(idx);
      var slot = table[idx];
      if (slot === null) {
        var target = firstTombstone !== -1 ? firstTombstone : idx;
        table[target] = clone(ticket);
        return { ok: true, home: home, slot: target, probes: probes, reusedTombstone: firstTombstone !== -1 };
      }
      if (isTombstone(slot)) {
        if (firstTombstone === -1) firstTombstone = idx;
        continue; // keep probing: the id might still exist further along
      }
      if (slot.id === ticket.id) return { ok: false, duplicate: true, home: home, probes: probes };
    }
    if (firstTombstone !== -1) {
      table[firstTombstone] = clone(ticket);
      return { ok: true, home: home, slot: firstTombstone, probes: probes, reusedTombstone: true };
    }
    return { ok: false, home: home, probes: probes, reason: 'full' };
  }

  // Build a fresh table from tickets. Returns {table, placements} or null if
  // some ticket cannot be placed (e.g. quadratic probing cannot reach a slot).
  function buildTable(size, strategy, tickets) {
    var table = emptyTable(size, strategy);
    var placements = [];
    for (var i = 0; i < tickets.length; i++) {
      var res = insertInto(table, size, strategy, tickets[i]);
      if (!res.ok) return null;
      placements.push({ ticket: tickets[i], home: res.home, slot: res.slot, probes: res.probes });
    }
    return { table: table, placements: placements };
  }

  function collectTickets(table, strategy) {
    var out = [];
    table.forEach(function (slot) {
      if (strategy === 'chaining') {
        (slot || []).forEach(function (t) { out.push(clone(t)); });
      } else if (slot && !isTombstone(slot)) {
        out.push(clone(slot));
      }
    });
    return out;
  }

  function sampleState() {
    var built = buildTable(11, 'chaining', sampleTickets());
    return { size: 11, strategy: 'chaining', table: built.table };
  }
  function validState(s) {
    return s && Number.isInteger(s.size) && s.size >= 3 && s.size <= 101 &&
      ['chaining', 'linear', 'quadratic'].indexOf(s.strategy) !== -1 &&
      Array.isArray(s.table) && s.table.length === s.size;
  }

  window.Modules = window.Modules || {};
  Modules.hashing = {
    title: 'Hashing',
    subtitle: 'Ticket ID Management',
    icon: '#',
    render: function (root) {
      var stored = null;
      try { stored = Store.get('hash.state', null); } catch (e) { stored = null; }
      var state = validState(stored) ? stored : sampleState();
      // Normalise stored slots defensively.
      state.table = state.table.map(function (slot) {
        if (state.strategy === 'chaining') return Array.isArray(slot) ? slot : [];
        return (slot === null || isTombstone(slot) || (slot && slot.id)) ? slot : null;
      });

      var hist = historyBox();
      var player = null;

      /* ---------- DOM skeleton ---------- */
      var intro = card('Ticket ID Management with Hashing',
        'Find any passenger ticket in (almost) one step instead of scanning every booking.');
      intro.body.appendChild(el('p', 'muted',
        'Each ticket ID is turned into a bucket number by a hash function. When two tickets land in the same bucket ' +
        'that is a collision — switch between separate chaining, linear probing and quadratic probing to see three ways of resolving it.'));
      var formulaBox = el('div', 'mt');
      formulaBox.style.padding = '10px 12px';
      formulaBox.style.borderRadius = '8px';
      formulaBox.style.background = '#e0e7ff';
      formulaBox.style.color = '#1e1b4b';
      formulaBox.style.fontFamily = 'monospace';
      formulaBox.style.fontWeight = '600';
      intro.body.appendChild(formulaBox);
      var previewBox = el('div', 'muted mt');
      intro.body.appendChild(previewBox);
      root.appendChild(intro.card);

      var controls = card('Hash Table Settings', 'Changing size or strategy rehashes every ticket into a brand-new table (watch the animation).');
      var sizeSel = select([
        { v: '7', t: '7 buckets' }, { v: '11', t: '11 buckets' }, { v: '13', t: '13 buckets' },
        { v: '17', t: '17 buckets' }, { v: '19', t: '19 buckets' }, { v: '23', t: '23 buckets' }
      ], String(state.size));
      var customSizeIn = input('number', ''); customSizeIn.placeholder = 'e.g. 29 (prime works best)';
      customSizeIn.min = '3'; customSizeIn.max = '101';
      var strategySel = select(STRATEGIES, state.strategy);
      var ctrlGrid = el('div', 'form-grid');
      ctrlGrid.appendChild(field('Table size', sizeSel));
      var customWrap = el('div', '');
      customWrap.appendChild(field('Custom size (3–101)', customSizeIn));
      customWrap.appendChild(btn('Apply custom size & rehash', function () { applyCustomSize(); }, 'small'));
      ctrlGrid.appendChild(customWrap);
      ctrlGrid.appendChild(field('Collision strategy', strategySel));
      controls.body.appendChild(ctrlGrid);
      var ctrlBar = el('div', 'toolbar mt');
      ctrlBar.appendChild(btn('↺ Reset to sample tickets', function () { resetSample(); }, 'ghost'));
      controls.body.appendChild(ctrlBar);
      root.appendChild(controls.card);

      var vizCard = card('Hash Table', 'Click any ticket chip to load it into the Find / Manage form.');
      var statsRow = el('div', 'row wrap gap mb');
      var tableWrap = el('div', 'viz');
      var legend = el('div', 'legend mt');
      legend.innerHTML =
        '<span class="pill">h(id) = home bucket</span> <span class="pill">⚠ collision</span> ' +
        '<span class="pill">∅ empty</span> <span class="pill">† tombstone (deleted slot, probing only)</span> ' +
        '<span class="pill">highlighted row = current probe</span>';
      var playerMount = el('div', 'mt');
      vizCard.body.appendChild(statsRow);
      vizCard.body.appendChild(tableWrap);
      vizCard.body.appendChild(legend);
      vizCard.body.appendChild(playerMount);
      root.appendChild(vizCard.card);

      var opsCard = card('Ticket Operations', 'Insert, search, update status and delete — probe steps animate above.');
      var opsGrid = el('div', 'grid2');
      // Insert form
      var insertBox = el('div', '');
      insertBox.appendChild(el('h4', '', 'Insert ticket'));
      var insId = input('text', ''); insId.placeholder = 'e.g. TKT-1042';
      var insPassenger = input('text', ''); insPassenger.placeholder = 'Passenger name';
      var insFlight = input('text', ''); insFlight.placeholder = 'e.g. PK-301';
      var insDest = input('text', ''); insDest.placeholder = 'e.g. KHI'; insDest.maxLength = 5;
      var insStatus = select(STATUSES, 'Confirmed');
      insertBox.appendChild(field('Ticket ID', insId));
      insertBox.appendChild(field('Passenger', insPassenger));
      insertBox.appendChild(field('Flight ID', insFlight));
      insertBox.appendChild(field('Destination (airport code)', insDest));
      insertBox.appendChild(field('Status', insStatus));
      insertBox.appendChild(btn('＋ Insert ticket', function () { insertTicket(); }, 'primary'));
      // Find / manage form
      var manageBox = el('div', '');
      manageBox.appendChild(el('h4', '', 'Find / manage ticket'));
      var manageId = input('text', ''); manageId.placeholder = 'e.g. TKT-1024';
      var manageStatus = select(STATUSES, 'Confirmed');
      manageBox.appendChild(field('Ticket ID', manageId));
      var manageBar = el('div', 'toolbar');
      manageBar.appendChild(btn('🔍 Search', function () { searchTicket(manageId.value); }, 'primary'));
      manageBar.appendChild(btn('✕ Delete', function () { deleteTicket(manageId.value); }, 'danger'));
      manageBox.appendChild(manageBar);
      manageBox.appendChild(field('New status (for update)', manageStatus));
      manageBox.appendChild(btn('Update status', function () { updateStatus(manageId.value, manageStatus.value); }, ''));
      manageBox.appendChild(el('p', 'muted mt',
        'Search shows the exact probe sequence. Deleting in a probing table leaves a tombstone (†) so searches ' +
        'for tickets stored further along the probe chain still work.'));
      opsGrid.appendChild(insertBox);
      opsGrid.appendChild(manageBox);
      opsCard.body.appendChild(opsGrid);
      root.appendChild(opsCard.card);

      var listCard = card('All Tickets (current table contents)', 'In bucket order, with each ticket’s home bucket and actual location.');
      var listWrap = el('div', '');
      listCard.body.appendChild(listWrap);
      root.appendChild(listCard.card);

      var cxCard = card('Complexity', 'n = number of tickets, m = table size, load factor α = n / m.');
      cxCard.body.appendChild(complexityTable([
        ['Search (chaining)', 'O(1)', 'O(1 + α)', 'O(n)', 'O(n + m)'],
        ['Insert (chaining)', 'O(1)', 'O(1)', 'O(n)', 'O(n + m)'],
        ['Delete (chaining)', 'O(1)', 'O(1 + α)', 'O(n)', 'O(n + m)'],
        ['Search (open addressing)', 'O(1)', 'O(1 / (1 − α))', 'O(n)', 'O(m)'],
        ['Insert (open addressing)', 'O(1)', 'O(1 / (1 − α))', 'O(n)', 'O(m)'],
        ['Delete (open addressing, tombstone)', 'O(1)', 'O(1 / (1 − α))', 'O(n)', 'O(m)'],
        ['Rehash (resize / switch strategy)', 'O(n + m)', 'O(n + m)', 'O(n + m)', 'O(n + m)']
      ]));
      root.appendChild(cxCard.card);

      root.appendChild(eduSection({
        definition: 'A hash table stores items in an array of buckets. A hash function converts a key (here the ticket ID) ' +
          'into a bucket index: h(id) = (sum of character codes) mod tableSize. A good table size is a prime number, which spreads ' +
          'keys more evenly. The load factor α = tickets / buckets tells how full the table is; as α grows, collisions multiply.',
        example: 'h(TKT-1042): character codes 84+75+84+45+49+48+52+50 = 487, and 487 mod 11 = 3, so the ticket lives in bucket 3. ' +
          'TKT-1024 and TKT-1204 have the same digit sum, so they also hash to 3 — a collision. Chaining keeps all three in a linked list at bucket 3; ' +
          'linear probing puts them in slots 3, 4, 5; quadratic probing in slots 3, 4, 7 (jumps of 1², 2²), which reduces clustering.',
        how: 'Insert a ticket and watch the probe animation compute h(id) and walk the probe sequence. Search for a colliding ID and count the probes. ' +
          'Delete a ticket in linear/quadratic mode and see the tombstone (†) it leaves, then search past it. Finally change the table size or strategy: ' +
          'every ticket is rehashed into the new table, which is exactly what a real hash table does when it resizes.'
      }));

      var histCard = card('Operation History', '');
      histCard.body.appendChild(hist.el);
      root.appendChild(histCard.card);

      player = new Player(playerMount, {
        render: function (step) {
          if (step && step.data && step.data.table) {
            renderStats(step.data.table);
            renderTable(step.data.table, step.data);
          }
        }
      });

      /* ---------- Helpers ---------- */
      function persist() { try { Store.set('hash.state', state); } catch (e) { /* storage unavailable */ } }
      function strategyLabel(s) {
        for (var i = 0; i < STRATEGIES.length; i++) if (STRATEGIES[i].v === s) return STRATEGIES[i].t;
        return s;
      }
      function statusBadge(status) {
        var cls = status === 'Confirmed' ? 'badge-ok'
          : status === 'Checked-in' ? 'badge-info'
          : status === 'Boarding' ? 'badge-warn'
          : status === 'Waitlisted' ? 'badge-warn' : 'badge-err';
        return '<span class="badge ' + cls + '">' + esc(status) + '</span>';
      }
      function ticketCount(table) { return collectTickets(table, state.strategy).length; }
      function collisionCount(table) {
        var n = 0;
        if (state.strategy === 'chaining') {
          table.forEach(function (chain) { if (chain.length > 1) n += chain.length - 1; });
        } else {
          table.forEach(function (slot, idx) {
            if (slot && !isTombstone(slot) && hashOf(slot.id, state.size).home !== idx) n++;
          });
        }
        return n;
      }
      function tombstoneCount(table) {
        var n = 0;
        table.forEach(function (slot) { if (isTombstone(slot)) n++; });
        return n;
      }
      function findTicket(id) {
        // Returns {ticket, home, slot, chainIndex, probes} or {found:false,...}
        var home = hashOf(id, state.size).home;
        if (state.strategy === 'chaining') {
          var chain = state.table[home] || [];
          for (var j = 0; j < chain.length; j++) {
            if (chain[j].id === id) return { found: true, ticket: chain[j], home: home, slot: home, chainIndex: j, probes: [home] };
          }
          return { found: false, home: home, probes: [home] };
        }
        var probes = [];
        for (var i = 0; i < state.size; i++) {
          var idx = probeIndex(home, i, state.size, state.strategy);
          if (probes.indexOf(idx) !== -1) break;
          probes.push(idx);
          var slot = state.table[idx];
          if (slot === null) return { found: false, home: home, probes: probes, stoppedAt: idx };
          if (isTombstone(slot)) continue;
          if (slot.id === id) return { found: true, ticket: slot, home: home, slot: idx, probes: probes };
        }
        return { found: false, home: home, probes: probes };
      }
      function updateFormula() {
        formulaBox.textContent = 'h(id) = (sum of character codes of id) mod ' + state.size +
          '      e.g.  ' + hashExpr('TKT-1042', state.size);
      }
      function updatePreview(id) {
        id = (id || '').trim().toUpperCase();
        if (!id) {
          previewBox.textContent = 'Type a ticket ID in Insert or Find to preview its hash calculation here.';
          return;
        }
        var codes = [];
        for (var i = 0; i < id.length; i++) codes.push(id.charCodeAt(i));
        previewBox.textContent = 'Preview: ' + hashExpr(id, state.size) +
          '   (character codes ' + codes.join(' + ') + ' = ' + charCodeSum(id) + ')';
      }
      insId.addEventListener('input', function () { updatePreview(insId.value); });
      manageId.addEventListener('input', function () { updatePreview(manageId.value); });

      /* ---------- Rendering ---------- */
      function renderStats(table) {
        table = table || state.table;
        var n = ticketCount(table);
        var alpha = (n / state.size).toFixed(2);
        statsRow.innerHTML = '';
        [
          '🎫 ' + n + ' tickets',
          '🪣 ' + state.size + ' buckets',
          'Load factor α = ' + n + '/' + state.size + ' = ' + alpha,
          strategyLabel(state.strategy).split(' (')[0],
          '⚠ ' + collisionCount(table) + ' collision(s)'
        ].concat(state.strategy !== 'chaining' ? ['† ' + tombstoneCount(table) + ' tombstone(s)'] : [])
         .forEach(function (t) { statsRow.appendChild(el('span', 'pill', esc(t))); });
      }

      function ticketChip(t, home, slot) {
        var chip = el('span', 'tag');
        chip.style.cursor = 'pointer';
        chip.title = t.id + ' • ' + t.passenger + ' • flight ' + t.flightId + ' → ' + t.destination +
          ' • ' + t.status + ' (home bucket ' + home + (slot !== home ? ', stored in slot ' + slot : '') +
          ') — click to manage';
        chip.innerHTML = '<strong>' + esc(t.id) + '</strong> ' + esc(t.passenger) + ' · ' +
          esc(t.flightId) + ' → ' + esc(t.destination) + ' ' + statusBadge(t.status);
        chip.addEventListener('click', function () {
          manageId.value = t.id;
          manageStatus.value = t.status;
          updatePreview(t.id);
          toast(t.id + ' loaded into Find / Manage', 'ok');
        });
        return chip;
      }

      // hl: {probePath:[], current, found, inserted, home}
      function renderTable(table, hl) {
        table = table || state.table;
        hl = hl || {};
        var probeSet = {};
        (hl.probePath || []).forEach(function (i) { probeSet[i] = true; });
        // How many tickets call each bucket "home" (for collision badges).
        var homeCounts = {};
        collectTickets(table, state.strategy).forEach(function (t) {
          var h = hashOf(t.id, state.size).home;
          homeCounts[h] = (homeCounts[h] || 0) + 1;
        });

        tableWrap.innerHTML = '';
        if (ticketCount(table) === 0) {
          tableWrap.appendChild(emptyState('No tickets in the table — every bucket is empty. Insert a ticket below or reset to the sample tickets.'));
        }
        var tbl = el('table', 'table');
        var thead = el('thead', '');
        var htr = el('tr', '');
        ['Bucket', state.strategy === 'chaining' ? 'Chain (linked list)' : 'Slot contents', 'Notes']
          .forEach(function (h) { htr.appendChild(el('th', '', esc(h))); });
        thead.appendChild(htr); tbl.appendChild(thead);
        var tbody = el('tbody', '');

        table.forEach(function (slot, idx) {
          var tr = el('tr', '');
          if (idx === hl.found || idx === hl.inserted) tr.style.background = '#dcfce7';
          else if (idx === hl.current) tr.style.background = '#fef3c7';
          else if (probeSet[idx]) tr.style.background = '#dbeafe';

          var bucketTd = el('td', '');
          bucketTd.appendChild(el('span', 'badge badge-info', String(idx)));
          if (hl.home === idx) bucketTd.appendChild(el('span', 'pill', ' h(id)'));
          tr.appendChild(bucketTd);

          var contentTd = el('td', '');
          var notes = [];
          if (state.strategy === 'chaining') {
            var chain = slot || [];
            if (!chain.length) {
              contentTd.appendChild(el('span', 'muted', '∅ empty'));
            } else {
              var row = el('div', 'row wrap gap');
              chain.forEach(function (t, j) {
                if (j > 0) row.appendChild(el('span', 'arrow', '→'));
                row.appendChild(ticketChip(t, idx, idx));
              });
              row.appendChild(el('span', 'arrow', '→ ∅'));
              contentTd.appendChild(row);
              if (chain.length > 1) notes.push('<span class="badge badge-warn">⚠ collision: chain of ' + chain.length + '</span>');
            }
          } else if (slot === null) {
            contentTd.appendChild(el('span', 'muted', '∅ EMPTY'));
          } else if (isTombstone(slot)) {
            contentTd.appendChild(el('span', 'badge badge-err', '† TOMBSTONE (deleted)'));
            notes.push('<span class="muted">searches probe past this slot; inserts may reuse it</span>');
          } else {
            contentTd.appendChild(ticketChip(slot, hashOf(slot.id, state.size).home, idx));
            var home = hashOf(slot.id, state.size).home;
            if (home !== idx) {
              notes.push('<span class="badge badge-warn">⚠ displaced: home bucket ' + home + ', stored in slot ' + idx + '</span>');
            }
          }
          if ((homeCounts[idx] || 0) > 1 && state.strategy !== 'chaining') {
            notes.push('<span class="badge badge-warn">⚠ home of ' + homeCounts[idx] + ' tickets</span>');
          }
          tr.appendChild(contentTd);
          tr.appendChild(el('td', '', notes.join(' ')));
          tbody.appendChild(tr);
        });
        tbl.appendChild(tbody);
        tableWrap.appendChild(tbl);
      }

      function renderList() {
        listWrap.innerHTML = '';
        var rows = [];
        state.table.forEach(function (slot, idx) {
          if (state.strategy === 'chaining') {
            (slot || []).forEach(function (t, j) {
              rows.push({ t: t, home: idx, location: 'Bucket ' + idx + ', chain position ' + (j + 1) });
            });
          } else if (slot && !isTombstone(slot)) {
            rows.push({ t: slot, home: hashOf(slot.id, state.size).home, location: 'Slot ' + idx });
          }
        });
        if (!rows.length) {
          listWrap.appendChild(emptyState('No tickets stored. Insert one above or reset to the sample tickets.'));
          return;
        }
        var tbl = el('table', 'table');
        var thead = el('thead', '');
        var htr = el('tr', '');
        ['Ticket ID', 'Passenger', 'Flight', 'Dest.', 'Status', 'h(id)', 'Location', 'Actions']
          .forEach(function (h) { htr.appendChild(el('th', '', esc(h))); });
        thead.appendChild(htr); tbl.appendChild(thead);
        var tbody = el('tbody', '');
        rows.forEach(function (r) {
          var tr = el('tr', '');
          tr.appendChild(el('td', '', '<strong>' + esc(r.t.id) + '</strong>'));
          tr.appendChild(el('td', '', esc(r.t.passenger)));
          tr.appendChild(el('td', '', esc(r.t.flightId)));
          tr.appendChild(el('td', '', esc(r.t.destination)));
          tr.appendChild(el('td', '', statusBadge(r.t.status)));
          tr.appendChild(el('td', '', esc(hashExpr(r.t.id, state.size))));
          tr.appendChild(el('td', '', esc(r.location)));
          var td = el('td', '');
          var bar = el('span', 'row gap');
          bar.appendChild(btn('Manage', function () {
            manageId.value = r.t.id; manageStatus.value = r.t.status; updatePreview(r.t.id);
            toast(r.t.id + ' loaded into Find / Manage', 'ok');
          }, 'ghost'));
          bar.appendChild(btn('✕ Delete', function () { deleteTicket(r.t.id); }, 'danger'));
          td.appendChild(bar);
          tr.appendChild(td);
          tbody.appendChild(tr);
        });
        tbl.appendChild(tbody);
        listWrap.appendChild(tbl);
      }

      function syncControls() {
        // Make sure the current size is selectable even if it is custom.
        var has = false;
        for (var i = 0; i < sizeSel.options.length; i++) {
          if (sizeSel.options[i].value === String(state.size)) has = true;
        }
        if (!has) {
          var opt = document.createElement('option');
          opt.value = String(state.size);
          opt.textContent = state.size + ' buckets (custom)';
          sizeSel.appendChild(opt);
        }
        sizeSel.value = String(state.size);
        strategySel.value = state.strategy;
        updateFormula();
      }

      function renderAll() {
        syncControls();
        renderStats(state.table);
        renderTable(state.table, null);
        renderList();
        persist();
      }

      /* ---------- Probe-step generation (real execution snapshots) ---------- */
      // Steps for searching id in the CURRENT table. Returns {steps, result}.
      function searchSteps(id, purpose) {
        var home = hashOf(id, state.size).home;
        var steps = [], probes = [];
        function snap(text, extra) {
          var data = { table: clone(state.table), probePath: probes.slice(), home: home };
          if (extra) for (var k in extra) data[k] = extra[k];
          steps.push({ text: text, data: data, comparisons: probes.length });
        }
        snap((purpose || 'Search') + ' ' + id + ': ' + hashExpr(id, state.size) +
             '. Start at home bucket ' + home + '.', { current: home });
        if (state.strategy === 'chaining') {
          probes = [home];
          var chain = state.table[home] || [];
          if (!chain.length) {
            snap('Bucket ' + home + ' is empty (∅) — ' + id + ' is NOT in the table. Only 1 bucket checked!', { current: home });
            return { steps: steps, result: { found: false, home: home, probes: probes } };
          }
          for (var j = 0; j < chain.length; j++) {
            if (chain[j].id === id) {
              snap('Walk the chain at bucket ' + home + ': position ' + (j + 1) + ' is ' + id +
                   ' — FOUND (' + esc(chain[j].passenger) + ', ' + chain[j].flightId + ' → ' + chain[j].destination +
                   ', ' + chain[j].status + ').', { current: home, found: home });
              return { steps: steps, result: { found: true, ticket: chain[j], home: home, slot: home, chainIndex: j, probes: probes } };
            }
            snap('Walk the chain at bucket ' + home + ': position ' + (j + 1) + ' is ' + chain[j].id +
                 ' ≠ ' + id + ' — follow the link to the next node.', { current: home });
          }
          snap('Reached the end of the chain at bucket ' + home + ' without finding ' + id + ' — NOT in the table.',
               { current: home });
          return { steps: steps, result: { found: false, home: home, probes: probes } };
        }
        // Open addressing.
        for (var i = 0; i < state.size; i++) {
          var idx = probeIndex(home, i, state.size, state.strategy);
          if (probes.indexOf(idx) !== -1) {
            snap('Probe sequence cycles back to slot ' + idx + ' — no new slots are reachable, so ' + id + ' is NOT in the table.',
                 { current: idx });
            return { steps: steps, result: { found: false, home: home, probes: probes } };
          }
          probes.push(idx);
          var slot = state.table[idx];
          var formula = probeFormula(home, i, state.size, state.strategy);
          if (slot === null) {
            snap('Probe ' + (i + 1) + ': ' + formula + '. Slot ' + idx + ' is EMPTY — if ' + id +
                 ' had ever been inserted it would be at or before here, so it is NOT in the table. ' +
                 'Probe sequence: ' + probes.join(' → ') + '.', { current: idx });
            return { steps: steps, result: { found: false, home: home, probes: probes, stoppedAt: idx } };
          }
          if (isTombstone(slot)) {
            snap('Probe ' + (i + 1) + ': ' + formula + '. Slot ' + idx + ' is a tombstone (†, a deleted ticket) — ' +
                 'do NOT stop; the ticket we want may have probed past here. Keep going.', { current: idx });
            continue;
          }
          if (slot.id === id) {
            snap('Probe ' + (i + 1) + ': ' + formula + '. Slot ' + idx + ' holds ' + id + ' — FOUND (' +
                 esc(slot.passenger) + ', ' + slot.flightId + ' → ' + slot.destination + ', ' + slot.status + ') after ' +
                 probes.length + ' probe(s): ' + probes.join(' → ') + '.', { current: idx, found: idx });
            return { steps: steps, result: { found: true, ticket: slot, home: home, slot: idx, probes: probes } };
          }
          snap('Probe ' + (i + 1) + ': ' + formula + '. Slot ' + idx + ' holds ' + slot.id + ' ≠ ' + id +
               ' — collision, keep probing.', { current: idx });
        }
        snap('Probed every reachable slot without finding ' + id + ' — NOT in the table. Probe sequence: ' +
             probes.join(' → ') + '.', {});
        return { steps: steps, result: { found: false, home: home, probes: probes } };
      }

      /* ---------- Operations ---------- */
      function normaliseId(raw) { return (raw || '').trim().toUpperCase(); }
      function validId(id) { return /^[A-Z0-9][A-Z0-9-]{2,19}$/.test(id); }

      function insertTicket() {
        var ticket = {
          id: normaliseId(insId.value),
          passenger: (insPassenger.value || '').trim(),
          flightId: (insFlight.value || '').trim().toUpperCase(),
          destination: (insDest.value || '').trim().toUpperCase(),
          status: insStatus.value
        };
        if (!validId(ticket.id)) { toast('Ticket ID must be 3–20 characters: letters, digits and hyphens, e.g. TKT-1042', 'err'); return; }
        if (!ticket.passenger) { toast('Please enter the passenger name', 'err'); return; }
        if (!ticket.flightId) { toast('Please enter the flight ID, e.g. PK-301', 'err'); return; }
        if (!/^[A-Z]{2,5}$/.test(ticket.destination)) { toast('Destination must be a 2–5 letter airport code, e.g. KHI', 'err'); return; }
        if (findTicket(ticket.id).found) { toast('Ticket ' + ticket.id + ' already exists — IDs must be unique', 'err'); return; }

        var home = hashOf(ticket.id, state.size).home;
        var steps = [], probes = [];
        function snap(text, table, extra) {
          var data = { table: clone(table), probePath: probes.slice(), home: home };
          if (extra) for (var k in extra) data[k] = extra[k];
          steps.push({ text: text, data: data, comparisons: probes.length });
        }
        snap('Insert ' + ticket.id + ': ' + hashExpr(ticket.id, state.size) + '. Home bucket is ' + home + '.',
             state.table, { current: home });

        if (state.strategy === 'chaining') {
          probes = [home];
          var chain = state.table[home] || [];
          if (chain.length) {
            snap('Bucket ' + home + ' already holds ' + chain.map(function (t) { return t.id; }).join(' → ') +
                 ' — collision! With chaining the new ticket is appended to the linked list.',
                 state.table, { current: home });
          } else {
            snap('Bucket ' + home + ' is empty — no collision.', state.table, { current: home });
          }
          var resC = insertInto(state.table, state.size, state.strategy, ticket);
          snap('Inserted ' + ticket.id + ' at bucket ' + home + ', chain position ' + (resC.chainIndex + 1) +
               '. Load factor is now ' + ticketCount(state.table) + '/' + state.size + '.',
               state.table, { current: home, inserted: home });
          finishInsert(ticket, steps, 'bucket ' + home + ' (chain position ' + (resC.chainIndex + 1) + ')');
          return;
        }

        // Open addressing: walk the probe sequence on the pre-insert table.
        var firstTombstone = -1, target = -1;
        for (var i = 0; i < state.size; i++) {
          var idx = probeIndex(home, i, state.size, state.strategy);
          if (probes.indexOf(idx) !== -1) {
            snap('Probe sequence cycles back to slot ' + idx + ' — quadratic probing cannot reach the remaining slots.',
                 state.table, { current: idx });
            break;
          }
          probes.push(idx);
          var slot = state.table[idx];
          var formula = probeFormula(home, i, state.size, state.strategy);
          if (slot === null) {
            target = firstTombstone !== -1 ? firstTombstone : idx;
            snap('Probe ' + (i + 1) + ': ' + formula + '. Slot ' + idx + ' is EMPTY' +
                 (firstTombstone !== -1
                   ? ' — and no duplicate of ' + ticket.id + ' was found, so we may safely reuse the earlier tombstone at slot ' + firstTombstone + '.'
                   : ' — this is where ' + ticket.id + ' goes.'),
                 state.table, { current: idx });
            break;
          }
          if (isTombstone(slot)) {
            if (firstTombstone === -1) firstTombstone = idx;
            snap('Probe ' + (i + 1) + ': ' + formula + '. Slot ' + idx + ' is a tombstone (†) — remember it as a ' +
                 'possible home, but keep probing to make sure ' + ticket.id + ' is not already stored further along.',
                 state.table, { current: idx });
            continue;
          }
          snap('Probe ' + (i + 1) + ': ' + formula + '. Slot ' + idx + ' is occupied by ' + slot.id +
               ' — collision, probe on.', state.table, { current: idx });
        }
        if (target === -1 && firstTombstone !== -1) target = firstTombstone;
        if (target === -1) {
          player.load(steps, 'Insert ' + ticket.id + ' (failed)');
          hist.log('Insert ' + ticket.id + ' FAILED: no reachable empty slot (' + strategyLabel(state.strategy) +
                   ', size ' + state.size + '). Probe sequence: ' + probes.join(' → ') + '.');
          toast('No reachable empty slot for ' + ticket.id + ' — increase the table size or switch strategy', 'err');
          return;
        }
        var reused = isTombstone(state.table[target]);
        state.table[target] = clone(ticket);
        snap('Inserted ' + ticket.id + ' into slot ' + target +
             (target !== home ? ' (displaced from home bucket ' + home + ' by collisions)' : ' (its home bucket)') +
             (reused ? ', reusing a tombstone slot' : '') +
             ' after ' + probes.length + ' probe(s): ' + probes.join(' → ') + '.',
             state.table, { current: target, inserted: target });
        finishInsert(ticket, steps, 'slot ' + target + ' (probes: ' + probes.join(' → ') + ')');
      }

      function finishInsert(ticket, steps, where) {
        insId.value = ''; insPassenger.value = ''; insFlight.value = ''; insDest.value = '';
        manageId.value = ticket.id; manageStatus.value = ticket.status;
        updatePreview(ticket.id);
        hist.log('Inserted ' + ticket.id + ' (' + esc(ticket.passenger) + ', ' + ticket.flightId + ' → ' + ticket.destination +
                 '): ' + hashExpr(ticket.id, state.size) + ', stored at ' + where + '.');
        toast('Ticket ' + ticket.id + ' inserted at ' + where, 'ok');
        renderAll();
        player.load(steps, 'Insert ' + ticket.id);
      }

      function searchTicket(rawId) {
        var id = normaliseId(rawId);
        if (!validId(id)) { toast('Enter a valid ticket ID to search, e.g. TKT-1024', 'err'); return null; }
        manageId.value = id;
        updatePreview(id);
        var outcome = searchSteps(id, 'Search');
        if (outcome.result.found) {
          manageStatus.value = outcome.result.ticket.status;
          hist.log('Search ' + id + ': FOUND at ' +
                   (state.strategy === 'chaining'
                     ? 'bucket ' + outcome.result.home + ', chain position ' + (outcome.result.chainIndex + 1)
                     : 'slot ' + outcome.result.slot) +
                   ' (' + hashExpr(id, state.size) + ', probes: ' + outcome.result.probes.join(' → ') + ').');
          toast(id + ' found — ' + outcome.result.ticket.passenger + ', ' + outcome.result.ticket.status, 'ok');
        } else {
          hist.log('Search ' + id + ': NOT FOUND (' + hashExpr(id, state.size) +
                   ', probes: ' + outcome.result.probes.join(' → ') + ').');
          toast(id + ' not found in the table', 'warn');
        }
        player.load(outcome.steps, 'Search ' + id);
        return outcome.result;
      }

      function deleteTicket(rawId) {
        var id = normaliseId(rawId);
        if (!validId(id)) { toast('Enter a valid ticket ID to delete, e.g. TKT-1024', 'err'); return; }
        var found = findTicket(id);
        if (!found.found) {
          searchTicket(id);
          toast(id + ' not found — nothing to delete', 'err');
          return;
        }
        confirmDlg('Delete ticket ' + id + ' (' + found.ticket.passenger + ', ' + found.ticket.flightId +
                   ' → ' + found.ticket.destination + ')?').then(function (ok) {
          if (!ok) return;
          var outcome = searchSteps(id, 'Delete');
          var steps = outcome.steps;
          var explanation;
          if (state.strategy === 'chaining') {
            state.table[found.home].splice(found.chainIndex, 1);
            explanation = 'Removed ' + id + ' from the chain at bucket ' + found.home +
              '. The remaining chain links simply close over the gap — no tombstone needed with chaining.';
          } else {
            state.table[found.slot] = { tombstone: true };
            explanation = 'Deleted ' + id + ' from slot ' + found.slot + ' and left a TOMBSTONE (†) instead of EMPTY. ' +
              'Why? Other tickets may have probed past slot ' + found.slot + ' when they were inserted; if this slot became EMPTY, ' +
              'searches for them would stop early and wrongly report "not found". A tombstone tells searches to keep probing, ' +
              'and a future insert may reuse the slot. Tombstones are cleaned up on the next rehash.';
          }
          steps.push({
            text: explanation,
            data: {
              table: clone(state.table), probePath: found.probes.slice(), home: found.home,
              current: found.slot
            },
            comparisons: found.probes.length
          });
          hist.log('Deleted ' + id + ' (' + hashExpr(id, state.size) + ', probes: ' + found.probes.join(' → ') + '). ' +
                   (state.strategy === 'chaining' ? 'Removed from its chain.' : 'Left a tombstone at slot ' + found.slot + '.'));
          toast('Ticket ' + id + ' deleted', 'ok');
          renderAll();
          player.load(steps, 'Delete ' + id);
        });
      }

      function updateStatus(rawId, newStatus) {
        var id = normaliseId(rawId);
        if (!validId(id)) { toast('Enter a valid ticket ID to update, e.g. TKT-1024', 'err'); return; }
        var found = findTicket(id);
        if (!found.found) {
          searchTicket(id);
          toast(id + ' not found — cannot update its status', 'err');
          return;
        }
        var oldStatus = found.ticket.status;
        if (oldStatus === newStatus) { toast(id + ' is already "' + newStatus + '"', 'warn'); return; }
        var outcome = searchSteps(id, 'Update status of');
        found.ticket.status = newStatus; // same object reference inside state.table
        outcome.steps.push({
          text: 'Updated ' + id + ': status "' + oldStatus + '" → "' + newStatus +
                '". The ticket stays in the same bucket — status is data, not part of the key, so no rehash is needed.',
          data: {
            table: clone(state.table), probePath: found.probes.slice(), home: found.home,
            current: found.slot, found: found.slot
          },
          comparisons: found.probes.length
        });
        hist.log('Updated ' + id + ' status: ' + oldStatus + ' → ' + newStatus + '.');
        toast(id + ' status updated to ' + newStatus, 'ok');
        renderAll();
        player.load(outcome.steps, 'Update ' + id);
      }

      /* ---------- Rehash / settings ---------- */
      function rehash(newSize, newStrategy, reason) {
        var tickets = collectTickets(state.table, state.strategy);
        var table = emptyTable(newSize, newStrategy);
        var steps = [];
        steps.push({
          text: reason + ' Rehashing ' + tickets.length + ' ticket(s) into a new table of size ' + newSize +
                ' using ' + strategyLabel(newStrategy) + '. Every ticket gets a fresh home bucket from ' +
                'h(id) = (character-code sum) mod ' + newSize + ', and any tombstones disappear.',
          data: { table: clone(table), probePath: [], home: null },
          comparisons: 0
        });
        // Temporarily point rendering at the new size/strategy for snapshots.
        var oldSize = state.size, oldStrategy = state.strategy;
        for (var i = 0; i < tickets.length; i++) {
          var res = insertInto(table, newSize, newStrategy, tickets[i]);
          if (!res.ok) {
            toast('Rehash failed: ' + tickets[i].id + ' cannot be placed with ' + strategyLabel(newStrategy) +
                  ' at size ' + newSize + ' (quadratic probing cannot reach a free slot). Keeping the old table.', 'err');
            hist.log('Rehash to size ' + newSize + ' / ' + newStrategy + ' FAILED at ' + tickets[i].id + ' — old table kept.');
            syncControls();
            return false;
          }
          steps.push({
            text: 'Rehash ' + tickets[i].id + ': ' + hashExpr(tickets[i].id, newSize) + ' → stored at ' +
                  (newStrategy === 'chaining' ? 'bucket ' + res.slot : 'slot ' + res.slot) +
                  (res.probes.length > 1 ? ' after probing ' + res.probes.join(' → ') : '') + '.',
            data: { table: clone(table), probePath: res.probes.slice(), home: res.home, current: res.slot, inserted: res.slot },
            comparisons: res.probes.length
          });
        }
        state = { size: newSize, strategy: newStrategy, table: table };
        var alpha = (tickets.length / newSize).toFixed(2);
        steps.push({
          text: 'Rehash complete: ' + tickets.length + ' tickets in ' + newSize + ' buckets, load factor α = ' +
                tickets.length + '/' + newSize + ' = ' + alpha + ', ' + collisionCount(table) + ' collision(s). ' +
                (newStrategy === 'chaining'
                  ? 'Colliding tickets share a bucket as a linked list.'
                  : 'Colliding tickets were displaced to nearby slots by probing.'),
          data: { table: clone(table), probePath: [], home: null },
          comparisons: tickets.length
        });
        hist.log(reason + ' Rehashed ' + tickets.length + ' ticket(s): size ' + oldSize + ' → ' + newSize +
                 ', strategy ' + oldStrategy + ' → ' + newStrategy + ', load factor α = ' + alpha + '.');
        toast('Rehashed into ' + newSize + ' buckets (' + strategyLabel(newStrategy).split(' (')[0] + '), α = ' + alpha, 'ok');
        renderAll();
        player.load(steps, 'Rehash');
        return true;
      }

      sizeSel.addEventListener('change', function () {
        var newSize = parseInt(sizeSel.value, 10);
        if (newSize === state.size) return;
        rehash(newSize, state.strategy, 'Table size changed to ' + newSize + '.');
      });
      strategySel.addEventListener('change', function () {
        if (strategySel.value === state.strategy) return;
        rehash(state.size, strategySel.value, 'Collision strategy changed.');
      });
      function applyCustomSize() {
        var n = Number(customSizeIn.value);
        if (!Number.isInteger(n) || n < 3 || n > 101) {
          toast('Custom size must be a whole number between 3 and 101', 'err');
          return;
        }
        if (n === state.size) { toast('Table size is already ' + n, 'warn'); return; }
        if (!isPrime(n)) {
          toast(n + ' is not prime — prime sizes spread keys more evenly, but rehashing anyway', 'warn');
        }
        if (rehash(n, state.strategy, 'Custom table size ' + n + (isPrime(n) ? ' (prime).' : ' (not prime).'))) {
          customSizeIn.value = '';
        }
      }

      function resetSample() {
        confirmDlg('Reset to the 6 sample tickets (size 11, separate chaining)? Your changes will be lost.').then(function (ok) {
          if (!ok) return;
          state = sampleState();
          manageId.value = ''; insId.value = '';
          updatePreview('');
          hist.log('Reset to sample tickets: 6 tickets, size 11, separate chaining. ' +
                   'TKT-1042, TKT-1024 and TKT-1204 collide at bucket 3 (487 mod 11 = 3).');
          toast('Sample tickets restored', 'ok');
          renderAll();
        });
      }

      renderAll();
      updatePreview('');
      hist.log('Hash table loaded: ' + ticketCount(state.table) + ' tickets, size ' + state.size + ', ' +
               strategyLabel(state.strategy) + ', load factor α = ' +
               (ticketCount(state.table) / state.size).toFixed(2) + '.');
    }
  };
})();
