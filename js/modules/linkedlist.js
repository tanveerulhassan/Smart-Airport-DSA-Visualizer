/* Linked List module — Flight Schedule Management (Smart Airport DSA) */
window.Modules = window.Modules || {};

Modules.linkedlist = {
  title: 'Linked Lists',
  subtitle: 'Flight Schedule Management',
  icon: '⛓',

  render(root) {
    'use strict';

    /* ---------- data helpers ---------- */
    const FALLBACK_NODES = [
      { id: 'PK-301', to: 'KHI', dep: '08:00' },
      { id: 'PK-302', to: 'ISB', dep: '09:30' },
      { id: 'ER-501', to: 'DXB', dep: '11:15' },
      { id: 'PA-204', to: 'ISB', dep: '12:45' },
      { id: 'FZ-337', to: 'DXB', dep: '14:20' },
      { id: 'PK-789', to: 'LHR', dep: '16:00' }
    ];
    const TYPE_LABEL = { singly: 'Singly', doubly: 'Doubly', circular: 'Circular' };

    function clone(x) { return JSON.parse(JSON.stringify(x)); }

    function normalizeNode(n) {
      n = n || {};
      return {
        id: String(n.id || '').trim(),
        to: String(n.to || '').trim().toUpperCase(),
        dep: String(n.dep || '').trim()
      };
    }

    function sampleNodes() {
      let nodes = [];
      if (typeof SampleData !== 'undefined' && Array.isArray(SampleData.flights)) {
        nodes = SampleData.flights.slice(0, 6).map(function (f) {
          return normalizeNode({ id: f.id, to: f.to, dep: f.dep });
        }).filter(function (n) { return n.id; });
      }
      let i = 0;
      while (nodes.length < 6 && i < FALLBACK_NODES.length) {
        const cand = FALLBACK_NODES[i++];
        if (!nodes.some(function (n) { return n.id.toLowerCase() === cand.id.toLowerCase(); })) {
          nodes.push(clone(cand));
        }
      }
      return nodes.slice(0, 6);
    }

    function loadState() {
      const saved = Store.get('ll.state', null);
      if (saved && Array.isArray(saved.nodes) && TYPE_LABEL[saved.type]) {
        return {
          type: saved.type,
          nodes: saved.nodes.map(normalizeNode).filter(function (n) { return n.id; })
        };
      }
      return { type: 'singly', nodes: sampleNodes() };
    }

    /* ---------- state ---------- */
    let state = loadState();
    let selectedIndex = state.nodes.length ? 0 : -1;
    const hist = historyBox();

    function persist() { Store.set('ll.state', state); }
    function nodes() { return state.nodes; }
    function typeLabel() { return TYPE_LABEL[state.type]; }

    /* ---------- layout ---------- */
    root.innerHTML = '';

    const intro = card('Linked Lists — Flight Schedule Management',
      'Nodes connected by pointers: insert and delete by rewiring links, not by shifting data');
    intro.body.innerHTML =
      '<p>A <strong>linked list</strong> stores each element in a <em>node</em> that also holds a pointer to the ' +
      'next node. Nodes can live anywhere in memory — the chain is followed link by link from the ' +
      '<strong>head</strong>. There is no index arithmetic, so reaching the k-th node costs O(k), but once you are ' +
      'at the right spot, inserting or deleting is just a couple of pointer changes: O(1).</p>' +
      '<p><strong>Airport use case:</strong> a departure schedule changes constantly — flights are added, ' +
      'cancelled and retimed. A linked list lets operations staff splice a new departure between two existing ' +
      'ones without moving every later flight. Switch between <strong>singly</strong> (next only), ' +
      '<strong>doubly</strong> (next + prev, walk both ways) and <strong>circular</strong> (last node points back ' +
      'to the head, ideal for a repeating daily schedule) and watch how the pointers change.</p>';
    const introBar = el('div', 'toolbar wrap');
    const statsEl = el('span', 'muted');
    introBar.appendChild(statsEl);
    introBar.appendChild(btn('Reset to Sample Schedule', resetToSample, 'ghost'));
    intro.body.appendChild(introBar);
    root.appendChild(intro.card);

    /* visualization card */
    const vizCard = card('Schedule List', 'Each block is a node: flight data + pointer labels · click a node to select it');
    const typeSelect = select([
      { v: 'singly', t: 'Singly linked list' },
      { v: 'doubly', t: 'Doubly linked list' },
      { v: 'circular', t: 'Circular linked list' }
    ], state.type);
    const typeGrid = el('div', 'form-grid');
    typeGrid.appendChild(field('List type', typeSelect));
    vizCard.body.appendChild(typeGrid);
    const legendEl = el('p', 'muted mt');
    vizCard.body.appendChild(legendEl);
    const viz = el('div', 'viz mt');
    vizCard.body.appendChild(viz);
    const vizBar = el('div', 'toolbar mt wrap');
    vizBar.appendChild(btn('▶ Traverse List', traverseList, 'primary'));
    vizBar.appendChild(btn('Show Current List', function () { renderCurrent(); toast('Showing the current schedule list.'); }, 'ghost'));
    vizBar.appendChild(el('span', 'muted', 'Traversal follows next pointers from head, one node per step.'));
    vizCard.body.appendChild(vizBar);
    const playerMount = el('div', 'mt');
    vizCard.body.appendChild(playerMount);
    const detailEl = el('div', 'mt');
    vizCard.body.appendChild(detailEl);
    root.appendChild(vizCard.card);

    /* operations card */
    const ops = card('Insert · Delete · Search · Update',
      'Every operation animates step-by-step with the exact pointer changes');
    const inId = input('text', '', { placeholder: 'e.g. PK-905' });
    const inTo = input('text', '', { placeholder: 'e.g. DXB', maxlength: '5' });
    const inDep = input('text', '', { placeholder: 'e.g. 17:45 (HH:MM)' });
    const inPos = input('number', '', { placeholder: '0 = beginning', min: '0', step: '1' });
    const insGrid = el('div', 'form-grid');
    insGrid.appendChild(field('New flight ID', inId));
    insGrid.appendChild(field('Destination (code)', inTo));
    insGrid.appendChild(field('Departure time', inDep));
    insGrid.appendChild(field('Insert position (0-based)', inPos));
    ops.body.appendChild(insGrid);
    const insBar = el('div', 'toolbar mt wrap');
    insBar.appendChild(btn('Insert at Beginning', function () { insertNode('beginning'); }, 'primary'));
    insBar.appendChild(btn('Insert at End', function () { insertNode('end'); }, ''));
    insBar.appendChild(btn('Insert at Position', function () { insertNode('position'); }, ''));
    ops.body.appendChild(insBar);

    const inDeleteId = input('text', '', { placeholder: 'Flight ID to delete, e.g. ER-501' });
    const delGrid = el('div', 'form-grid mt');
    delGrid.appendChild(field('Delete specific flight (by ID)', inDeleteId));
    ops.body.appendChild(delGrid);
    const delBar = el('div', 'toolbar mt wrap');
    delBar.appendChild(btn('Delete Beginning', function () { deleteNode('beginning'); }, 'danger'));
    delBar.appendChild(btn('Delete End', function () { deleteNode('end'); }, 'danger'));
    delBar.appendChild(btn('Delete by ID', function () { deleteNode('specific'); }, 'danger'));
    ops.body.appendChild(delBar);

    const inSearchId = input('text', '', { placeholder: 'Flight ID to search, e.g. FZ-337' });
    const searchGrid = el('div', 'form-grid mt');
    searchGrid.appendChild(field('Search flight (by ID)', inSearchId));
    ops.body.appendChild(searchGrid);
    const searchBar = el('div', 'toolbar mt wrap');
    searchBar.appendChild(btn('Search List', searchNode, 'primary'));
    ops.body.appendChild(searchBar);

    const inUpdateId = input('text', '', { placeholder: 'Flight ID to update' });
    const inUpdateDep = input('text', '', { placeholder: 'New departure, e.g. 18:20' });
    const inUpdateTo = input('text', '', { placeholder: 'New destination (optional)', maxlength: '5' });
    const updGrid = el('div', 'form-grid mt');
    updGrid.appendChild(field('Update flight (by ID)', inUpdateId));
    updGrid.appendChild(field('New departure time', inUpdateDep));
    updGrid.appendChild(field('New destination (optional)', inUpdateTo));
    ops.body.appendChild(updGrid);
    const updBar = el('div', 'toolbar mt wrap');
    updBar.appendChild(btn('Update Node', updateNode, 'primary'));
    updBar.appendChild(el('span', 'muted', 'Tip: click a node above to fill the delete / search / update fields.'));
    ops.body.appendChild(updBar);
    root.appendChild(ops.card);

    /* complexity + history + edu */
    const cx = card('Complexity Analysis', 'Pointer work is O(1); finding the spot is what costs time');
    cx.body.appendChild(complexityTable([
      ['Access k-th node', 'O(1) head', 'O(n)', 'O(n)', 'O(1)'],
      ['Search by flight ID', 'O(1)', 'O(n)', 'O(n)', 'O(1)'],
      ['Traverse all nodes', 'O(n)', 'O(n)', 'O(n)', 'O(1)'],
      ['Insert at beginning', 'O(1)', 'O(1)', 'O(1)', 'O(1)'],
      ['Insert at end (tail pointer kept)', 'O(1)', 'O(1)', 'O(1)', 'O(1)'],
      ['Insert at position', 'O(1)', 'O(n)', 'O(n)', 'O(1)'],
      ['Delete at beginning', 'O(1)', 'O(1)', 'O(1)', 'O(1)'],
      ['Delete at end — singly (find predecessor)', 'O(1)', 'O(n)', 'O(n)', 'O(1)'],
      ['Delete at end — doubly (prev pointer)', 'O(1)', 'O(1)', 'O(1)', 'O(1)'],
      ['Delete / update specific node', 'O(1)', 'O(n)', 'O(n)', 'O(1)'],
      ['Extra space per node', '1 pointer (singly/circular)', '2 pointers (doubly)', '—', 'O(n) total']
    ]));
    root.appendChild(cx.card);

    const histCard = card('Operation History', 'Every operation you run is logged here');
    histCard.body.appendChild(hist.el);
    root.appendChild(histCard.card);

    root.appendChild(eduSection({
      definition: 'A linked list is a chain of nodes; each node stores data plus a reference (pointer) to the next node. A singly list points forward only, a doubly list also points backward, and a circular list links the last node back to the head instead of NULL.',
      example: 'Schedule PK-301 → PK-302 → ER-501 → NULL. Inserting PA-204 after PK-302 needs only two changes: PA-204.next = ER-501 and PK-302.next = PA-204. No other flight moves — unlike an array, where everything after the gap would shift.',
      how: 'Choose a linked list when the schedule changes often and you mainly walk it in order. Choose doubly when you must step backwards (previous departure) or delete the tail quickly, circular when the schedule repeats (daily rotations), and an array when you need instant access by position.'
    }));

    /* ---------- player ---------- */
    const player = new Player(playerMount, {
      render(step) {
        const d = step.data || {};
        drawNodes(d.nodes || nodes(), d.type || state.type, d);
      }
    });

    /* ---------- rendering ---------- */
    function pointerLabels(list, type, i) {
      const n = list[i];
      let nextTxt;
      if (i < list.length - 1) nextTxt = 'next → ' + list[i + 1].id;
      else if (type === 'circular' && list.length) nextTxt = 'next → ' + list[0].id + ' (HEAD ↩)';
      else nextTxt = 'next → NULL';
      let prevTxt = '';
      if (type === 'doubly') {
        prevTxt = i > 0 ? 'prev ← ' + list[i - 1].id : 'prev ← NULL';
      }
      return { nextTxt: nextTxt, prevTxt: prevTxt, node: n };
    }

    function drawNodes(list, type, opts) {
      opts = opts || {};
      viz.innerHTML = '';
      if (!list.length) {
        viz.appendChild(emptyState('The schedule list is empty (head = NULL). Insert a flight below or reset to the sample schedule.'));
        return;
      }
      const row = el('div', 'node-row');
      list.forEach(function (n, i) {
        const isCurrent = opts.hl === i;
        const isFound = opts.found === i;
        const isSelected = opts.selectable && i === selectedIndex;
        const nodeEl = el('div', 'll-node');
        nodeEl.style.cursor = opts.selectable ? 'pointer' : 'default';
        if (isFound) {
          nodeEl.style.outline = '3px solid #2e9e5b';
          nodeEl.style.boxShadow = '0 0 0 4px rgba(46,158,91,.25)';
        } else if (isCurrent) {
          nodeEl.style.outline = '3px solid #e8a13a';
          nodeEl.style.boxShadow = '0 0 0 4px rgba(232,161,58,.25)';
        } else if (isSelected) {
          nodeEl.style.outline = '3px solid #3a7bd5';
        }
        if (opts.dimFrom !== undefined && i >= opts.dimFrom) nodeEl.style.opacity = '0.45';

        const labels = pointerLabels(list, type, i);
        let badges = '';
        if (i === 0) badges += '<span class="badge badge-info">HEAD</span> ';
        if (i === list.length - 1) badges += '<span class="badge badge-warn">TAIL</span> ';
        if (isCurrent) badges += '<span class="badge badge-warn">CURRENT</span> ';
        if (isFound) badges += '<span class="badge badge-ok">FOUND</span> ';
        if (isSelected && !isCurrent && !isFound) badges += '<span class="badge badge-info">SELECTED</span> ';

        nodeEl.innerHTML =
          (badges ? '<div>' + badges + '</div>' : '') +
          '<div class="muted">[' + i + ']</div>' +
          '<strong>' + esc(n.id) + '</strong>' +
          '<div>→ ' + esc(n.to) + ' · ' + esc(n.dep) + '</div>' +
          (labels.prevTxt ? '<div class="muted">' + esc(labels.prevTxt) + '</div>' : '') +
          '<div class="muted">' + esc(labels.nextTxt) + '</div>';
        nodeEl.title = n.id + ' to ' + n.to + ' at ' + n.dep;
        if (opts.selectable) {
          nodeEl.addEventListener('click', function () { selectNode(i); });
        }
        row.appendChild(nodeEl);

        if (i < list.length - 1) {
          row.appendChild(el('div', 'arrow', type === 'doubly' ? '⇄' : '→'));
        } else if (type === 'circular') {
          const back = el('div', 'arrow', '↩');
          back.title = 'Tail points back to the head';
          row.appendChild(back);
          const badge = el('span', 'badge badge-ok', 'back to HEAD (' + list[0].id + ')');
          row.appendChild(badge);
        } else {
          row.appendChild(el('div', 'arrow', '→'));
          row.appendChild(el('span', 'badge', 'NULL'));
        }
      });
      viz.appendChild(row);
    }

    function renderStats() {
      const list = nodes();
      statsEl.textContent = typeLabel() + ' list · ' + list.length + ' node(s) · head = ' +
        (list.length ? list[0].id : 'NULL') + ' · tail = ' + (list.length ? list[list.length - 1].id : 'NULL');
      legendEl.innerHTML = state.type === 'doubly'
        ? 'Doubly: every node has <strong>prev ←</strong> and <strong>next →</strong> pointers, so the schedule can be walked in both directions. Arrows between nodes are ⇄.'
        : state.type === 'circular'
          ? 'Circular: the tail\'s next pointer loops <strong>↩ back to the HEAD</strong> instead of NULL — traversal must stop after one full round.'
          : 'Singly: every node points only <strong>forward (next →)</strong>; the tail points to NULL. To reach a node you must start at the head.';
    }

    function renderDetail() {
      detailEl.innerHTML = '';
      const list = nodes();
      if (selectedIndex < 0 || !list[selectedIndex]) {
        detailEl.appendChild(el('p', 'muted', list.length
          ? 'No node selected — click a node above to inspect it.'
          : 'No nodes to display.'));
        return;
      }
      const i = selectedIndex, n = list[i];
      const labels = pointerLabels(list, state.type, i);
      const head = el('div', 'row wrap gap');
      head.innerHTML = '<strong>Node [' + i + '] — ' + esc(n.id) + '</strong> ' +
        '<span class="badge badge-info">' + esc(typeLabel()) + '</span>' +
        (i === 0 ? ' <span class="badge badge-info">HEAD</span>' : '') +
        (i === list.length - 1 ? ' <span class="badge badge-warn">TAIL</span>' : '');
      detailEl.appendChild(head);
      const table = el('table', 'table mt');
      table.innerHTML =
        '<tr><th>Field</th><th>Value</th><th>Pointer</th><th>Points to</th></tr>' +
        '<tr><td>Flight ID</td><td>' + esc(n.id) + '</td><td>next</td><td>' + esc(labels.nextTxt.replace('next → ', '')) + '</td></tr>' +
        '<tr><td>Destination</td><td>' + esc(n.to) + '</td>' +
        (state.type === 'doubly'
          ? '<td>prev</td><td>' + esc(labels.prevTxt.replace('prev ← ', '')) + '</td>'
          : '<td>prev</td><td>— (not stored in ' + esc(state.type) + ' list)</td>') + '</tr>' +
        '<tr><td>Departure</td><td>' + esc(n.dep) + '</td><td>Reached from head in</td><td>' + i + ' hop(s)</td></tr>';
      detailEl.appendChild(table);
    }

    function renderCurrent() {
      if (selectedIndex >= nodes().length) selectedIndex = nodes().length - 1;
      drawNodes(nodes(), state.type, { selectable: true });
      renderStats();
      renderDetail();
    }

    function selectNode(i) {
      const n = nodes()[i];
      if (!n) return;
      selectedIndex = i;
      inDeleteId.value = n.id;
      inSearchId.value = n.id;
      inUpdateId.value = n.id;
      inUpdateDep.value = n.dep;
      inUpdateTo.value = n.to;
      inPos.value = i;
      renderCurrent();
      hist.log('Selected node [' + i + '] ' + n.id + ' (→ ' + n.to + ' at ' + n.dep + ') — reached by following ' + i + ' next pointer(s) from head.');
    }

    /* ---------- validation ---------- */
    function validTime(t) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(t); }

    function readNewNode() {
      const n = {
        id: inId.value.trim(),
        to: inTo.value.trim().toUpperCase(),
        dep: inDep.value.trim()
      };
      if (!n.id) { toast('Flight ID is required for the new node.', 'err'); return null; }
      if (!/^[A-Z0-9]{2,5}$/.test(n.to)) {
        toast('Destination must be an airport code of 2–5 letters/digits (e.g. DXB).', 'err'); return null;
      }
      if (!validTime(n.dep)) {
        toast('Departure must be a valid 24-hour time in HH:MM format.', 'err'); return null;
      }
      const dup = nodes().some(function (x) { return x.id.toLowerCase() === n.id.toLowerCase(); });
      if (dup) {
        toast('Warning: flight ID "' + n.id + '" already exists in the schedule — duplicate IDs are not allowed.', 'warn');
        hist.log('Insert rejected — duplicate flight ID "' + n.id + '" already in the list.');
        return null;
      }
      return n;
    }

    function findIndexById(id) {
      return nodes().findIndex(function (n) { return n.id.toLowerCase() === String(id).trim().toLowerCase(); });
    }

    /* ---------- pointer-change explanations ---------- */
    function insertPointerText(type, pos, newNode, before) {
      const n = before.length;
      if (n === 0) {
        return type === 'circular'
          ? 'List was empty: head = tail = newNode, and newNode.next = newNode (points to itself, keeping the circle closed).'
          : 'List was empty: head = tail = newNode' + (type === 'doubly' ? ', newNode.prev = NULL, newNode.next = NULL.' : ', newNode.next = NULL.');
      }
      if (pos === 0) {
        if (type === 'singly') return 'newNode.next = head (' + before[0].id + '); then head = newNode. No traversal needed — O(1).';
        if (type === 'doubly') return 'newNode.next = head (' + before[0].id + '); head.prev = newNode; newNode.prev = NULL; then head = newNode — O(1).';
        return 'newNode.next = head (' + before[0].id + '); tail (' + before[n - 1].id + ').next = newNode (circle stays closed); then head = newNode — O(1) with the tail pointer.';
      }
      if (pos === n) {
        if (type === 'singly') return 'tail.next = newNode; newNode.next = NULL; tail = newNode — O(1) because a tail pointer is kept (otherwise walking to the end would cost O(n)).';
        if (type === 'doubly') return 'newNode.prev = tail (' + before[n - 1].id + '); tail.next = newNode; newNode.next = NULL; tail = newNode — O(1).';
        return 'newNode.next = head (' + before[0].id + '); tail (' + before[n - 1].id + ').next = newNode; tail = newNode — the circle now closes through the new tail.';
      }
      const pred = before[pos - 1], succ = before[pos];
      if (type === 'singly') return 'Walk to predecessor ' + pred.id + ' (O(n)), then: newNode.next = ' + succ.id + '; ' + pred.id + '.next = newNode. The splice itself is O(1).';
      if (type === 'doubly') return 'Walk to predecessor ' + pred.id + ' (O(n)), then: newNode.next = ' + succ.id + '; newNode.prev = ' + pred.id + '; ' + succ.id + '.prev = newNode; ' + pred.id + '.next = newNode.';
      return 'Walk to predecessor ' + pred.id + ' (O(n)), then: newNode.next = ' + succ.id + '; ' + pred.id + '.next = newNode. Head/tail links of the circle are unchanged.';
    }

    function deletePointerText(type, idx, before) {
      const target = before[idx], n = before.length;
      if (n === 1) {
        return 'Removing the only node: head = tail = NULL' +
          (type === 'circular' ? ' (its self-loop is broken first)' : '') + '; free ' + target.id + '. The list is now empty.';
      }
      if (idx === 0) {
        if (type === 'singly') return 'head = head.next (' + before[1].id + '); free ' + target.id + '. No traversal — O(1).';
        if (type === 'doubly') return 'head = head.next (' + before[1].id + '); head.prev = NULL; free ' + target.id + ' — O(1).';
        return 'tail (' + before[n - 1].id + ').next = head.next (' + before[1].id + ') so the circle skips ' + target.id + '; head = ' + before[1].id + '; free ' + target.id + '.';
      }
      if (idx === n - 1) {
        const pred = before[n - 2];
        if (type === 'singly') return 'Singly list must first walk to the predecessor ' + pred.id + ' (O(n) — no prev pointer), then: ' + pred.id + '.next = NULL; tail = ' + pred.id + '; free ' + target.id + '.';
        if (type === 'doubly') return 'tail.prev gives the predecessor ' + pred.id + ' directly: ' + pred.id + '.next = NULL; tail = ' + pred.id + '; free ' + target.id + ' — O(1), the doubly advantage.';
        return 'Walk to predecessor ' + pred.id + ', then: ' + pred.id + '.next = head (' + before[0].id + ') to keep the circle closed; tail = ' + pred.id + '; free ' + target.id + '.';
      }
      const pred = before[idx - 1], succ = before[idx + 1];
      if (type === 'singly') return pred.id + '.next = ' + target.id + '.next (' + succ.id + ') — the chain bypasses ' + target.id + '; free ' + target.id + '. Finding the predecessor cost O(n).';
      if (type === 'doubly') return pred.id + '.next = ' + succ.id + '; ' + succ.id + '.prev = ' + pred.id + '; free ' + target.id + '. Both directions stay consistent.';
      return pred.id + '.next = ' + succ.id + ' — the circle bypasses ' + target.id + '; free ' + target.id + '.';
    }

    /* ---------- operations ---------- */
    function insertNode(where) {
      const newNode = readNewNode();
      if (!newNode) return;
      const before = clone(nodes());
      let pos;
      if (where === 'beginning') pos = 0;
      else if (where === 'end') pos = before.length;
      else {
        if (inPos.value.trim() === '' || !Number.isInteger(Number(inPos.value))) {
          toast('Enter a whole-number insert position (0 to ' + before.length + ').', 'err'); return;
        }
        pos = Number(inPos.value);
        if (pos < 0 || pos > before.length) {
          toast('Position must be between 0 and ' + before.length + ' (list length).', 'err'); return;
        }
      }
      const after = clone(before);
      after.splice(pos, 0, clone(newNode));
      const type = state.type;
      const steps = [
        {
          data: { nodes: before, type: type, hl: before.length ? Math.min(pos, before.length - 1) : -1 },
          text: 'Create newNode { id: "' + newNode.id + '", to: "' + newNode.to + '", dep: "' + newNode.dep + '" }. ' +
            (before.length
              ? 'Current ' + type + ' list has ' + before.length + ' node(s); inserting at position ' + pos + '.'
              : 'The list is currently empty.'),
          comparisons: pos, swaps: 0
        },
        {
          data: { nodes: after, type: type, hl: pos },
          text: 'Rewire pointers: ' + insertPointerText(type, pos, newNode, before),
          comparisons: pos, swaps: 1
        },
        {
          data: { nodes: after, type: type, found: pos },
          text: newNode.id + ' is now node [' + pos + '] of ' + after.length + '. Order: ' +
            after.map(function (x) { return x.id; }).join(' → ') +
            (type === 'circular' ? ' → back to ' + after[0].id + '.' : ' → NULL.'),
          comparisons: pos, swaps: 1
        }
      ];
      state.nodes = after;
      selectedIndex = pos;
      persist();
      renderStats(); renderDetail();
      player.load(steps, 'Insert ' + newNode.id + ' (' + typeLabel() + ')');
      hist.log('Inserted ' + newNode.id + ' (→ ' + newNode.to + ' ' + newNode.dep + ') at position ' + pos +
        ' in the ' + type + ' list. ' + insertPointerText(type, pos, newNode, before));
      toast('Flight ' + newNode.id + ' inserted at position ' + pos + '.', 'ok');
      inId.value = ''; inTo.value = ''; inDep.value = '';
      syncFieldsToSelection();
    }

    async function deleteNode(where) {
      const before = clone(nodes());
      if (!before.length) { toast('The list is empty — nothing to delete.', 'err'); return; }
      let idx;
      if (where === 'beginning') idx = 0;
      else if (where === 'end') idx = before.length - 1;
      else {
        const id = inDeleteId.value.trim();
        if (!id) { toast('Enter the flight ID to delete.', 'err'); return; }
        idx = findIndexById(id);
        if (idx === -1) { toast('No flight with ID "' + id + '" exists in the schedule.', 'err'); return; }
      }
      const target = before[idx];
      const ok = await confirmDlg('Delete flight ' + target.id + ' (→ ' + target.to + ' at ' + target.dep + ') from position ' + idx + ' of the ' + state.type + ' list?');
      if (!ok) { toast('Delete cancelled.', 'warn'); return; }
      const after = clone(before);
      after.splice(idx, 1);
      const type = state.type;
      const steps = [
        {
          data: { nodes: before, type: type, hl: idx },
          text: 'Locate ' + target.id + ' at position ' + idx + ' by following next pointers from the head (' + idx + ' hop(s)).',
          comparisons: idx + 1, swaps: 0
        },
        {
          data: { nodes: before, type: type, hl: idx, dimFrom: idx },
          text: 'Rewire pointers: ' + deletePointerText(type, idx, before),
          comparisons: idx + 1, swaps: 1
        },
        {
          data: { nodes: after, type: type, hl: after.length ? Math.min(idx, after.length - 1) : -1 },
          text: after.length
            ? target.id + ' removed. Remaining order: ' + after.map(function (x) { return x.id; }).join(' → ') +
              (type === 'circular' ? ' → back to ' + after[0].id + '.' : ' → NULL.')
            : target.id + ' removed. The list is now empty (head = NULL).',
          comparisons: idx + 1, swaps: 1
        }
      ];
      state.nodes = after;
      selectedIndex = after.length ? Math.min(idx, after.length - 1) : -1;
      persist();
      renderStats(); renderDetail();
      player.load(steps, 'Delete ' + target.id + ' (' + typeLabel() + ')');
      hist.log('Deleted ' + target.id + ' from position ' + idx + ' of the ' + type + ' list. ' +
        deletePointerText(type, idx, before));
      toast('Flight ' + target.id + ' deleted.', 'ok');
      syncFieldsToSelection();
    }

    function searchNode() {
      const id = inSearchId.value.trim();
      if (!id) { toast('Enter a flight ID to search for.', 'err'); return; }
      const list = clone(nodes());
      if (!list.length) { toast('The list is empty — nothing to search.', 'err'); return; }
      const type = state.type;
      const steps = [];
      let found = -1;
      for (let i = 0; i < list.length; i++) {
        const match = list[i].id.toLowerCase() === id.toLowerCase();
        steps.push({
          data: { nodes: list, type: type, hl: match ? -1 : i, found: match ? i : -1 },
          text: (i === 0 ? 'Start at head. ' : 'Follow next pointer. ') +
            'Compare node [' + i + '].id = "' + list[i].id + '" with "' + id + '"' +
            (match ? ' — match! ' + list[i].id + ' flies to ' + list[i].to + ' at ' + list[i].dep + '.'
                   : ' — no match, move on.'),
          comparisons: i + 1, swaps: 0
        });
        if (match) { found = i; break; }
      }
      if (found === -1) {
        steps.push({
          data: { nodes: list, type: type, dimFrom: 0 },
          text: type === 'circular'
            ? 'Completed a full circle back to the head without a match — "' + id + '" is not scheduled. (Circular search must count nodes to avoid looping forever.) O(n).'
            : 'Reached NULL at the end of the list — "' + id + '" is not scheduled. Worst case O(n).',
          comparisons: list.length, swaps: 0
        });
      }
      player.load(steps, 'Search ' + id + ' (' + typeLabel() + ')');
      if (found !== -1) {
        selectedIndex = found;
        renderStats(); renderDetail();
        syncFieldsToSelection();
      }
      hist.log('Searched ' + type + ' list for "' + id + '" — ' +
        (found !== -1 ? 'found at position ' + found + ' after ' + (found + 1) + ' comparison(s).'
                      : 'not found after ' + list.length + ' comparison(s).'));
    }

    function traverseList() {
      const list = clone(nodes());
      if (!list.length) { toast('Nothing to traverse — the list is empty.', 'err'); return; }
      const type = state.type;
      const steps = list.map(function (n, i) {
        const nextTxt = i < list.length - 1
          ? 'next points to ' + list[i + 1].id + '.'
          : type === 'circular'
            ? 'next points back to the head (' + list[0].id + ') — stop here to avoid an infinite loop.'
            : 'next is NULL — end of the list.';
        return {
          data: { nodes: list, type: type, hl: i },
          text: 'Visit node [' + i + ']: ' + n.id + ' → ' + n.to + ' at ' + n.dep + '; ' + nextTxt +
            (type === 'doubly' ? ' prev points to ' + (i > 0 ? list[i - 1].id : 'NULL') + '.' : ''),
          comparisons: i + 1, swaps: 0
        };
      });
      steps.push({
        data: { nodes: list, type: type, hl: -1 },
        text: 'Traversal complete — ' + list.length + ' node(s) visited in order: ' +
          list.map(function (x) { return x.id; }).join(' → ') +
          (type === 'circular' ? ' → (back to ' + list[0].id + ')' : ' → NULL') + '. Total work O(n).',
        comparisons: list.length, swaps: 0
      });
      player.load(steps, 'Traverse ' + typeLabel() + ' list');
      hist.log('Traversed ' + type + ' list — ' + list.length + ' node(s) visited from head' +
        (type === 'circular' ? ' around the circle exactly once.' : ' to NULL.'));
    }

    function updateNode() {
      const id = inUpdateId.value.trim();
      if (!id) { toast('Enter the flight ID to update (or click a node first).', 'err'); return; }
      if (!nodes().length) { toast('The list is empty — nothing to update.', 'err'); return; }
      const idx = findIndexById(id);
      if (idx === -1) { toast('No flight with ID "' + id + '" exists in the schedule.', 'err'); return; }
      const newDep = inUpdateDep.value.trim();
      const newTo = inUpdateTo.value.trim().toUpperCase();
      if (!validTime(newDep)) {
        toast('New departure must be a valid 24-hour time in HH:MM format.', 'err'); return;
      }
      if (newTo && !/^[A-Z0-9]{2,5}$/.test(newTo)) {
        toast('New destination must be an airport code of 2–5 letters/digits.', 'err'); return;
      }
      const before = clone(nodes());
      const old = before[idx];
      const finalTo = newTo || old.to;
      if (newDep === old.dep && finalTo === old.to) {
        toast('Nothing changed — ' + old.id + ' already departs ' + old.dep + ' to ' + old.to + '.', 'warn');
        return;
      }
      const after = clone(before);
      after[idx] = { id: old.id, to: finalTo, dep: newDep };
      const type = state.type;
      const steps = [
        {
          data: { nodes: before, type: type, hl: idx },
          text: 'Walk from the head to ' + old.id + ' at position ' + idx + ' (' + idx + ' hop(s), O(n) search). Current: → ' + old.to + ' at ' + old.dep + '.',
          comparisons: idx + 1, swaps: 0
        },
        {
          data: { nodes: after, type: type, found: idx },
          text: 'Update the node data in place: ' + old.id + ' now flies to ' + finalTo + ' at ' + newDep +
            '. Pointers are untouched — neighbours still link to the same node, so the splice cost is O(1) once found.',
          comparisons: idx + 1, swaps: 1
        }
      ];
      state.nodes = after;
      selectedIndex = idx;
      persist();
      renderStats(); renderDetail();
      player.load(steps, 'Update ' + old.id + ' (' + typeLabel() + ')');
      hist.log('Updated node [' + idx + '] ' + old.id + ': → ' + old.to + ' ' + old.dep + ' became → ' + finalTo + ' ' + newDep + ' (pointers unchanged).');
      toast('Flight ' + old.id + ' updated to ' + finalTo + ' at ' + newDep + '.', 'ok');
      syncFieldsToSelection();
    }

    async function resetToSample() {
      const ok = await confirmDlg('Reset the schedule to the 6 sample flights? Your current nodes will be replaced (list type stays ' + state.type + ').');
      if (!ok) { toast('Reset cancelled.', 'warn'); return; }
      state.nodes = sampleNodes();
      selectedIndex = state.nodes.length ? 0 : -1;
      persist();
      renderCurrent();
      syncFieldsToSelection();
      hist.log('Reset to sample schedule — ' + state.nodes.length + ' node(s): ' +
        state.nodes.map(function (n) { return n.id; }).join(' → ') + '.');
      toast('Sample schedule restored.', 'ok');
    }

    function syncFieldsToSelection() {
      const n = nodes()[selectedIndex];
      if (!n) return;
      inDeleteId.value = n.id;
      inSearchId.value = n.id;
      inUpdateId.value = n.id;
      inUpdateDep.value = n.dep;
      inUpdateTo.value = n.to;
    }

    /* ---------- type switching ---------- */
    typeSelect.addEventListener('change', function () {
      const newType = typeSelect.value;
      if (!TYPE_LABEL[newType] || newType === state.type) return;
      const oldType = state.type;
      const list = clone(nodes());
      state.type = newType;
      persist();
      renderStats(); renderDetail();
      const explain = {
        singly: 'Singly: keep only next pointers; the tail now points to NULL. Backward walking is no longer possible.',
        doubly: 'Doubly: every node gains a prev pointer (head.prev = NULL), so the schedule can be walked backwards and the tail deleted in O(1).',
        circular: 'Circular: the tail\'s next pointer is redirected from NULL back to the head, closing the loop for a repeating schedule.'
      };
      player.load([
        {
          data: { nodes: list, type: oldType, hl: list.length ? 0 : -1 },
          text: 'Same ' + list.length + ' flight node(s), currently linked as a ' + oldType + ' list. The data does not move — only the pointers change.',
          comparisons: 0, swaps: 0
        },
        {
          data: { nodes: list, type: newType, hl: list.length ? list.length - 1 : -1 },
          text: 'Converted to a ' + newType + ' list. ' + explain[newType],
          comparisons: 0, swaps: 1
        }
      ], 'Convert to ' + TYPE_LABEL[newType] + ' list');
      hist.log('Switched list type ' + oldType + ' → ' + newType + ' (' + list.length + ' node(s) kept). ' + explain[newType]);
      toast('Now showing a ' + newType + ' linked list.', 'ok');
    });

    /* ---------- initial render ---------- */
    renderCurrent();
    syncFieldsToSelection();
    hist.log('Linked list module loaded — ' + state.type + ' list with ' + nodes().length + ' node(s): ' +
      (nodes().length ? nodes().map(function (n) { return n.id; }).join(' → ') : '(empty)') + '.');
  }
};
