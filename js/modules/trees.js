/* Trees module — Flight Hierarchy System.
   Binary Tree (complete / level-order), BST and AVL over flight IDs.
   Plain browser JS, no imports. Uses engine helpers from MODULE-SPEC.md. */
(function () {
  'use strict';
  window.Modules = window.Modules || {};

  var MAX_NODES = 127;
  var MAX_BULK = 40;
  /* Inserting this sequence into an empty AVL tree triggers RR, LR, RL and
     LL rotations (verified against the implementation below). */
  var ROTATION_DEMO = [200, 350, 800, 400, 500, 300, 950, 850, 750, 700, 600];
  var DEMO_LABELS = ['DXB', 'DOH', 'SIN', 'DEL', 'BOM', 'LHR', 'JFK', 'KHI', 'IST', 'FRA', 'CDG'];

  var MODE_INFO = {
    bt: {
      name: 'Binary Tree',
      desc: 'Complete binary tree: every level is filled left-to-right, so a new flight is inserted at the first free slot found by a level-order (breadth-first) scan. Duplicates are allowed, but searching may have to check every node — O(n).'
    },
    bst: {
      name: 'Binary Search Tree',
      desc: 'Ordered tree: every flight in the left subtree is smaller than the node, every flight in the right subtree is larger. Search, insert and delete follow one path down from the root — O(log n) on average, O(n) if the tree degenerates into a chain. Duplicates are rejected.'
    },
    avl: {
      name: 'AVL Tree',
      desc: 'Self-balancing BST: each node shows its balance factor bf = height(left) − height(right), which must stay in {−1, 0, +1}. When an insert or delete breaks that rule, LL / RR / LR / RL rotations restore balance, keeping search, insert and delete at O(log n) worst case. Duplicates are rejected.'
    }
  };

  /* ---------- pure tree utilities ---------- */
  function heightOf(n) { return n ? 1 + Math.max(heightOf(n.left), heightOf(n.right)) : 0; }
  function bfOf(n) { return n ? heightOf(n.left) - heightOf(n.right) : 0; }
  function updateH(n) { if (n) n.h = heightOf(n); }
  function refreshHeights(n) {
    if (!n) return 0;
    var h = 1 + Math.max(refreshHeights(n.left), refreshHeights(n.right));
    n.h = h;
    return h;
  }
  function clone(n) {
    return n ? { v: n.v, label: n.label, uid: n.uid, h: n.h, left: clone(n.left), right: clone(n.right) } : null;
  }
  function countNodes(n) { return n ? 1 + countNodes(n.left) + countNodes(n.right) : 0; }
  function countLeaves(n) {
    if (!n) return 0;
    if (!n.left && !n.right) return 1;
    return countLeaves(n.left) + countLeaves(n.right);
  }
  function isBalanced(n) {
    return !n || (Math.abs(bfOf(n)) <= 1 && isBalanced(n.left) && isBalanced(n.right));
  }
  function maxUid(n) { return n ? Math.max(n.uid, maxUid(n.left), maxUid(n.right)) : 0; }
  function serialize(n) {
    return n ? { v: n.v, label: n.label, uid: n.uid, l: serialize(n.left), r: serialize(n.right) } : null;
  }
  function deserialize(obj, seen, depth) {
    if (!obj || typeof obj !== 'object' || depth > 200) return null;
    var v = Number(obj.v);
    if (!isFinite(v) || Math.floor(v) !== v || v <= 0) return null;
    var uid = Number(obj.uid);
    if (!isFinite(uid) || uid <= 0 || seen[uid]) uid = 0; /* reassigned by caller pass */
    if (uid) seen[uid] = true;
    var node = {
      v: v,
      label: typeof obj.label === 'string' ? obj.label.slice(0, 24) : '',
      uid: uid, h: 1,
      left: deserialize(obj.l, seen, depth + 1),
      right: deserialize(obj.r, seen, depth + 1)
    };
    updateH(node);
    return node;
  }
  function rotateRight(y) {
    var x = y.left, t = x.right;
    x.right = y; y.left = t;
    updateH(y); updateH(x);
    return x;
  }
  function rotateLeft(x) {
    var y = x.right, t = y.left;
    y.left = x; x.right = t;
    updateH(x); updateH(y);
    return y;
  }
  function fmtBf(b) { return (b > 0 ? '+' : '') + b; }
  function trunc(s, n) { return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function uidList(nodes) { return nodes.map(function (n) { return n.uid; }); }

  Modules.trees = {
    title: 'Trees',
    subtitle: 'Flight Hierarchy System',
    icon: '🌳',

    render: function (root) {
      var nextUid = 1;
      var rotationsLog = [];

      function makeNode(v, label) {
        return { v: v, label: label || '', uid: nextUid++, h: 1, left: null, right: null };
      }
      function sampleTree(mode) {
        if (mode === 'bt') {
          var pairs = [[101, 'DEL'], [205, 'BOM'], [310, 'DXB'], [412, 'DOH'],
                       [518, 'SIN'], [624, 'LHR'], [730, 'JFK']];
          var nodes = pairs.map(function (p) { return makeNode(p[0], p[1]); });
          nodes.forEach(function (n, i) {
            n.left = nodes[2 * i + 1] || null;
            n.right = nodes[2 * i + 2] || null;
          });
          refreshHeights(nodes[0]);
          return nodes[0];
        }
        var order = [[450, 'DXB'], [250, 'DOH'], [650, 'SIN'], [150, 'DEL'],
                     [350, 'BOM'], [550, 'LHR'], [750, 'JFK']];
        var tree = null;
        order.forEach(function (p) { tree = insertPlain(tree, p[0], p[1]); });
        return tree;
      }
      function insertPlain(n, v, label) {
        if (!n) return makeNode(v, label);
        if (v < n.v) n.left = insertPlain(n.left, v, label);
        else if (v > n.v) n.right = insertPlain(n.right, v, label);
        updateH(n);
        return n;
      }

      /* ---------- state (persisted) ---------- */
      var state = { mode: 'bst', trees: { bt: null, bst: null, avl: null } };
      var stored = null;
      try { stored = Store.get('trees.state', null); } catch (e) { stored = null; }
      var hasStoredTrees = !!(stored && stored.trees && typeof stored.trees === 'object');
      if (stored && MODE_INFO[stored.mode]) state.mode = stored.mode;
      var seenUids = {};
      ['bt', 'bst', 'avl'].forEach(function (m) {
        if (hasStoredTrees && Object.prototype.hasOwnProperty.call(stored.trees, m)) {
          state.trees[m] = deserialize(stored.trees[m], seenUids, 0);
        }
      });
      nextUid = Math.max(maxUid(state.trees.bt), maxUid(state.trees.bst), maxUid(state.trees.avl)) + 1;
      /* repair any uid that was missing/duplicated in stored data */
      ['bt', 'bst', 'avl'].forEach(function (m) {
        (function fix(n) {
          if (!n) return;
          if (!n.uid) n.uid = nextUid++;
          fix(n.left); fix(n.right);
        })(state.trees[m]);
      });
      ['bt', 'bst', 'avl'].forEach(function (m) {
        if (!hasStoredTrees || !Object.prototype.hasOwnProperty.call(stored.trees, m)) {
          state.trees[m] = sampleTree(m);
        }
      });

      function rootOf() { return state.trees[state.mode]; }
      function setRoot(n) { state.trees[state.mode] = n; }
      function persist() {
        try {
          Store.set('trees.state', {
            mode: state.mode,
            trees: { bt: serialize(state.trees.bt), bst: serialize(state.trees.bst), avl: serialize(state.trees.avl) }
          });
        } catch (e) { /* storage unavailable — module still works in-memory */ }
      }
      function defaultLabel(v) {
        try {
          if (typeof SampleData !== 'undefined' && SampleData && SampleData.flights) {
            for (var i = 0; i < SampleData.flights.length; i++) {
              var f = SampleData.flights[i];
              if (f && (f.id === v || String(f.id) === String(v))) return f.to || '';
            }
          }
        } catch (e) { /* ignore */ }
        return '';
      }

      /* ---------- DOM ---------- */
      root.innerHTML = '';

      var intro = card('Flight Hierarchy System', 'Hub → regions → routes, organised as a tree of flight IDs');
      intro.body.appendChild(el('p', '',
        'An airline network is naturally hierarchical: the main hub sits at the root, ' +
        'regional hubs branch below it, and individual flights hang underneath. Storing flights in a tree ' +
        'lets the airport look a flight up by its numeric ID by walking one path from the root instead of ' +
        'scanning every record. Switch between a plain <b>Binary Tree</b>, a <b>Binary Search Tree</b> and a ' +
        'self-balancing <b>AVL Tree</b> below — insert, search, delete and traverse, and watch every ' +
        'comparison, balance check and rotation animated step by step.'));
      root.appendChild(intro.card);

      var controls = card('Controls', 'Pick a tree type, then insert / search / delete flights by ID');
      var modeSel = select([
        { v: 'bt', t: 'Binary Tree (complete)' },
        { v: 'bst', t: 'Binary Search Tree' },
        { v: 'avl', t: 'AVL Tree (balanced)' }
      ], state.mode);
      var modeDesc = el('p', 'muted', esc(MODE_INFO[state.mode].desc));
      var topRow = el('div', 'row wrap gap');
      topRow.appendChild(field('Tree type', modeSel));
      topRow.appendChild(btn('▶ Rotation Demo (LL · RR · LR · RL)', onRotationDemo, 'ghost'));
      topRow.appendChild(btn('Reset to Sample', onResetSample, 'ghost'));
      topRow.appendChild(btn('Clear Tree', onClear, 'danger'));
      controls.body.appendChild(topRow);
      controls.body.appendChild(modeDesc);

      var valueInp = input('number', '', { placeholder: 'e.g. 450', min: '1' });
      valueInp.placeholder = 'e.g. 450';
      var labelInp = input('text', '', { placeholder: 'e.g. DXB / Dubai', maxlength: '24' });
      labelInp.placeholder = 'e.g. DXB / Dubai';
      var formGrid = el('div', 'form-grid');
      formGrid.appendChild(field('Flight ID (number)', valueInp));
      formGrid.appendChild(field('Destination label (optional)', labelInp));
      controls.body.appendChild(formGrid);

      var opRow = el('div', 'row wrap gap mt');
      opRow.appendChild(btn('Insert Flight', onInsert, 'primary'));
      opRow.appendChild(btn('Search', onSearch, ''));
      opRow.appendChild(btn('Delete', onDelete, 'danger'));
      controls.body.appendChild(opRow);

      var bulkInp = input('text', '', { placeholder: 'e.g. 450, 250, 650, 150, 350' });
      bulkInp.placeholder = 'e.g. 450, 250, 650, 150, 350';
      controls.body.appendChild(field('Bulk flight IDs (comma-separated)', bulkInp));
      var bulkRow = el('div', 'row wrap gap mt');
      bulkRow.appendChild(btn('Bulk Insert', function () { onBulk(false); }, 'primary'));
      bulkRow.appendChild(btn('Build from List (replace tree)', function () { onBulk(true); }, 'ghost'));
      controls.body.appendChild(bulkRow);

      var travRow = el('div', 'row wrap gap mt');
      travRow.appendChild(el('span', 'muted', '<b>Traversals:</b>'));
      travRow.appendChild(btn('Inorder', function () { onTraversal('inorder'); }, ''));
      travRow.appendChild(btn('Preorder', function () { onTraversal('preorder'); }, ''));
      travRow.appendChild(btn('Postorder', function () { onTraversal('postorder'); }, ''));
      travRow.appendChild(btn('Level-Order', function () { onTraversal('level'); }, ''));
      controls.body.appendChild(travRow);
      root.appendChild(controls.card);

      var viz = card('Tree Visualization', 'Node = flight ID (+ destination); AVL nodes also show balance factor bf');
      var legend = el('div', 'legend',
        '<span><i style="display:inline-block;width:12px;height:12px;border-radius:50%;background:#2563eb;vertical-align:-1px"></i> Flight</span> ' +
        '<span><i style="display:inline-block;width:12px;height:12px;border-radius:50%;background:#f59e0b;vertical-align:-1px"></i> Current</span> ' +
        '<span><i style="display:inline-block;width:12px;height:12px;border-radius:50%;background:#8b5cf6;vertical-align:-1px"></i> Search path</span> ' +
        '<span><i style="display:inline-block;width:12px;height:12px;border-radius:50%;background:#16a34a;vertical-align:-1px"></i> Found</span>');
      viz.body.appendChild(legend);
      var svgWrap = el('div', 'svgwrap');
      viz.body.appendChild(svgWrap);
      var statsEl = el('div', 'row wrap gap mt');
      viz.body.appendChild(statsEl);
      var outputEl = el('div', 'mt');
      viz.body.appendChild(outputEl);
      var playerMount = el('div', 'mt');
      viz.body.appendChild(playerMount);
      root.appendChild(viz.card);

      var hist = historyBox();
      var comp = card('Complexity', 'Binary Tree vs BST vs AVL (n = number of flights)');
      comp.body.appendChild(complexityTable([
        ['Search — Binary Tree', 'O(1)', 'O(n)', 'O(n)', 'O(n)'],
        ['Search — BST', 'O(1)', 'O(log n)', 'O(n)', 'O(n)'],
        ['Search — AVL', 'O(1)', 'O(log n)', 'O(log n)', 'O(n)'],
        ['Insert — Binary Tree', 'O(1)', 'O(n)', 'O(n)', 'O(n)'],
        ['Insert — BST', 'O(1)', 'O(log n)', 'O(n)', 'O(n)'],
        ['Insert — AVL (incl. rotations)', 'O(1)', 'O(log n)', 'O(log n)', 'O(n)'],
        ['Delete — Binary Tree', 'O(1)', 'O(n)', 'O(n)', 'O(n)'],
        ['Delete — BST', 'O(1)', 'O(log n)', 'O(n)', 'O(n)'],
        ['Delete — AVL (incl. rotations)', 'O(1)', 'O(log n)', 'O(log n)', 'O(n)'],
        ['Any traversal (all three)', 'O(n)', 'O(n)', 'O(n)', 'O(n)']
      ]));
      var grid = el('div', 'grid grid2');
      grid.appendChild(hist.el);
      grid.appendChild(comp.card);
      root.appendChild(grid);

      root.appendChild(eduSection({
        definition: 'A binary tree is a hierarchy where each node has at most two children (left and right). ' +
          'A Binary Search Tree adds ordering — left subtree < node < right subtree — so a flight can be found by ' +
          'repeatedly going left or right. An AVL tree additionally keeps every node\'s balance factor ' +
          'bf = height(left) − height(right) within {−1, 0, +1} using rotations, guaranteeing O(log n) operations.',
        example: 'Insert flights 450, 250, 650, 150, 350, 550, 750 into a BST: 450 becomes the hub (root), ' +
          '250 and 650 branch below it, and 150/350/550/750 form the next level. Searching for 350 compares ' +
          '450 → 250 → 350: just 3 comparisons. An inorder traversal visits 150, 250, 350, 450, 550, 650, 750 — ' +
          'flight IDs in sorted order.',
        how: 'Insert (BST/AVL): compare with the root, go left if smaller, right if larger, repeat until a free slot is found; ' +
          'in AVL, walk back up updating heights and rotate wherever |bf| = 2 (LL = right rotation, RR = left rotation, ' +
          'LR / RL = double rotation). Delete: leaf → detach; one child → promote the child; two children → copy the inorder ' +
          'successor (smallest in the right subtree) and delete that node instead, then rebalance in AVL. ' +
          'Binary Tree insert/delete instead keep the tree complete using level-order positions. ' +
          'Try the Rotation Demo button to see all four AVL rotation cases in one run.'
      }));

      /* ---------- drawing ---------- */
      function statHtml(label, val) {
        return '<div class="stat">' + esc(label) + ': <b>' + esc(String(val)) + '</b></div>';
      }
      function draw(data) {
        var tree = data.tree;
        var mode = data.mode || state.mode;
        statsEl.innerHTML =
          statHtml('Type', MODE_INFO[mode].name) +
          statHtml('Height', heightOf(tree)) +
          statHtml('Flights (nodes)', countNodes(tree)) +
          statHtml('Leaves', countLeaves(tree)) +
          statHtml('Balanced?', isBalanced(tree) ? 'Yes' : 'No');

        var output = data.output || [];
        if (output.length) {
          outputEl.innerHTML = '<span class="muted"><b>Traversal output:</b></span> ' +
            output.map(function (v) { return '<span class="pill">' + esc(String(v)) + '</span>'; }).join(' → ');
        } else {
          outputEl.innerHTML = '<span class="muted">Traversal output will appear here — try Inorder, Preorder, Postorder or Level-Order.</span>';
        }

        if (!tree) {
          svgWrap.innerHTML = '';
          svgWrap.appendChild(emptyState('No flights in this ' + MODE_INFO[mode].name +
            ' yet — insert a flight ID above, build from a list, or reset to sample data.'));
          return;
        }

        /* x from inorder index (guarantees no overlap), y from depth */
        var pos = {}, idx = 0, maxDepth = 0;
        (function walk(n, d) {
          if (!n) return;
          walk(n.left, d + 1);
          pos[n.uid] = { node: n, i: idx++, d: d };
          if (d > maxDepth) maxDepth = d;
          walk(n.right, d + 1);
        })(tree, 0);

        var spacingX = 68, spacingY = 88, margin = 46;
        var width = Math.max(600, (idx - 1) * spacingX + margin * 2);
        var height = maxDepth * spacingY + margin * 2 + 8;
        var startX = (width - (idx - 1) * spacingX) / 2;
        function xy(p) { return { x: startX + p.i * spacingX, y: margin + p.d * spacingY }; }

        var edges = '', nodesSvg = '';
        (function drawEdges(n) {
          if (!n) return;
          var a = xy(pos[n.uid]);
          [n.left, n.right].forEach(function (c) {
            if (!c) return;
            var b = xy(pos[c.uid]);
            edges += '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y +
              '" stroke="#94a3b8" stroke-width="2"/>';
          });
          drawEdges(n.left); drawEdges(n.right);
        })(tree);

        var pathSet = {};
        (data.pathUids || []).forEach(function (u) { pathSet[u] = true; });

        Object.keys(pos).forEach(function (key) {
          var p = pos[key], n = p.node, c = xy(p);
          var isFound = data.foundUid === n.uid;
          var isHl = data.hlUid === n.uid;
          var fill = isFound ? '#16a34a' : isHl ? '#f59e0b' : pathSet[n.uid] ? '#8b5cf6' : '#2563eb';
          var textFill = isHl ? '#1c1917' : '#ffffff';
          var bf = bfOf(n);
          nodesSvg += '<g><title>Flight ' + esc(String(n.v)) +
            (n.label ? ' → ' + esc(n.label) : '') +
            (mode === 'avl' ? ' · balance factor ' + fmtBf(bf) : '') + '</title>';
          if (isHl || isFound) {
            nodesSvg += '<circle cx="' + c.x + '" cy="' + c.y + '" r="33" fill="none" stroke="' +
              fill + '" stroke-width="3" stroke-dasharray="5 4"/>';
          }
          nodesSvg += '<circle cx="' + c.x + '" cy="' + c.y + '" r="27" fill="' + fill +
            '" stroke="#0f172a" stroke-opacity="0.25" stroke-width="2"/>';
          if (p.d === 0) {
            nodesSvg += '<text x="' + c.x + '" y="' + (c.y - 40) + '" text-anchor="middle" ' +
              'font-size="9" letter-spacing="2" fill="#64748b">ROOT</text>';
          }
          nodesSvg += '<text x="' + c.x + '" y="' + (c.y + (n.label ? 0 : 5)) + '" text-anchor="middle" ' +
            'font-size="' + (n.v >= 10000 ? 12 : 15) + '" font-weight="700" fill="' + textFill + '">' +
            esc(String(n.v)) + '</text>';
          if (n.label) {
            nodesSvg += '<text x="' + c.x + '" y="' + (c.y + 14) + '" text-anchor="middle" ' +
              'font-size="8.5" fill="' + textFill + '">' + esc(trunc(n.label, 9)) + '</text>';
          }
          if (mode === 'avl') {
            var bx = c.x + 25, by = c.y - 25;
            var bfFill = Math.abs(bf) > 1 ? '#dc2626' : '#0f172a';
            nodesSvg += '<circle cx="' + bx + '" cy="' + by + '" r="11" fill="' + bfFill +
              '" stroke="#ffffff" stroke-width="1.5"/>' +
              '<text x="' + bx + '" y="' + (by + 3.5) + '" text-anchor="middle" font-size="9" ' +
              'font-weight="700" fill="#ffffff">' + fmtBf(bf) + '</text>';
          }
          nodesSvg += '</g>';
        });

        svgWrap.innerHTML = '<svg viewBox="0 0 ' + width + ' ' + height + '" width="100%" role="img" ' +
          'aria-label="' + esc(MODE_INFO[mode].name) + ' diagram with ' + idx + ' flights" ' +
          'style="display:block;height:auto;max-width:100%">' + edges + nodesSvg + '</svg>';
      }

      var player = new Player(playerMount, {
        render: function (step) { draw(step.data); }
      });

      /* ---------- step generation (snapshots of the real tree) ---------- */
      function pushStep(steps, cnt, text, opts) {
        opts = opts || {};
        steps.push({
          data: {
            tree: clone(rootOf()),
            mode: state.mode,
            hlUid: opts.hlUid || null,
            foundUid: opts.foundUid || null,
            pathUids: opts.pathUids || [],
            output: opts.output ? opts.output.slice() : []
          },
          text: text,
          comparisons: cnt ? cnt.n : 0,
          swaps: cnt ? cnt.swaps : 0
        });
      }
      function runAndLoad(label, fn) {
        var steps = [], cnt = { n: 0, swaps: 0 };
        rotationsLog = [];
        var result = fn(steps, cnt);
        if (steps.length) player.load(steps, label);
        persist();
        return result;
      }
      function summaryText() {
        return countNodes(rootOf()) + ' flight(s), height ' + heightOf(rootOf()) +
          ', ' + countLeaves(rootOf()) + ' leaf node(s)';
      }

      /* AVL rebalancing: walk ancestors bottom-up, rotate where |bf| = 2.
         Each rotation is reattached to its parent immediately, so every
         snapshot is the true whole tree at that moment. */
      function rebalanceUp(ancestors, steps, cnt) {
        for (var i = ancestors.length - 1; i >= 0; i--) {
          var node = ancestors[i];
          updateH(node);
          var b = bfOf(node);
          var pathUids = uidList(ancestors.slice(0, i));
          if (Math.abs(b) <= 1) {
            pushStep(steps, cnt,
              'Balance check at flight ' + node.v + ': height(left) = ' + heightOf(node.left) +
              ', height(right) = ' + heightOf(node.right) + ' → bf = ' + fmtBf(b) + ' ✓ balanced.',
              { hlUid: node.uid, pathUids: pathUids });
            continue;
          }
          var type, detail, childBf;
          if (b > 1) {
            childBf = bfOf(node.left);
            if (childBf >= 0) { type = 'LL'; detail = 'left-left heavy → single RIGHT rotation at flight ' + node.v; }
            else { type = 'LR'; detail = 'left-right heavy → LEFT rotation at left child flight ' + node.left.v + ', then RIGHT rotation at flight ' + node.v; }
          } else {
            childBf = bfOf(node.right);
            if (childBf <= 0) { type = 'RR'; detail = 'right-right heavy → single LEFT rotation at flight ' + node.v; }
            else { type = 'RL'; detail = 'right-left heavy → RIGHT rotation at right child flight ' + node.right.v + ', then LEFT rotation at flight ' + node.v; }
          }
          pushStep(steps, cnt,
            '⚖ Imbalance at flight ' + node.v + ': bf = ' + fmtBf(b) + ' (allowed −1..+1), heavy child bf = ' +
            fmtBf(childBf) + ' → ' + type + ' case: ' + detail + '.',
            { hlUid: node.uid, pathUids: pathUids });

          var newSub;
          if (type === 'LL') newSub = rotateRight(node);
          else if (type === 'RR') newSub = rotateLeft(node);
          else if (type === 'LR') { node.left = rotateLeft(node.left); newSub = rotateRight(node); }
          else { node.right = rotateRight(node.right); newSub = rotateLeft(node); }

          if (i === 0) setRoot(newSub);
          else {
            var parent = ancestors[i - 1];
            if (parent.left === node) parent.left = newSub;
            else if (parent.right === node) parent.right = newSub;
          }
          rotationsLog.push(type);
          pushStep(steps, cnt,
            type + ' rotation complete — flight ' + newSub.v + ' is now the root of this subtree (bf ' +
            fmtBf(bfOf(newSub)) + '), flight ' + node.v + ' has bf ' + fmtBf(bfOf(node)) +
            '. Heights updated; continue checking ancestors.',
            { hlUid: newSub.uid, pathUids: pathUids });
        }
      }

      /* ---------- insert ---------- */
      function insertBT(v, label, steps, cnt) {
        var suffix = label ? ' (' + esc(label) + ')' : '';
        if (!rootOf()) {
          var r = makeNode(v, label);
          setRoot(r);
          pushStep(steps, cnt, 'Tree was empty — flight ' + v + suffix + ' becomes the root (main hub).',
            { hlUid: r.uid });
          return r;
        }
        var queue = [rootOf()], visited = [];
        while (queue.length) {
          var node = queue.shift();
          cnt.n++;
          if (!node.left || !node.right) {
            var side = !node.left ? 'left' : 'right';
            pushStep(steps, cnt,
              'Level-order check #' + cnt.n + ': flight ' + node.v + ' has a free ' + side +
              ' slot — the first gap in breadth-first order, so the new flight goes here to keep the tree complete.',
              { hlUid: node.uid, pathUids: visited.slice() });
            var nn = makeNode(v, label);
            node[side] = nn;
            refreshHeights(rootOf());
            pushStep(steps, cnt,
              'Inserted flight ' + v + suffix + ' as the ' + side + ' child of flight ' + node.v + '.',
              { hlUid: nn.uid, pathUids: visited.concat([node.uid]) });
            return nn;
          }
          pushStep(steps, cnt,
            'Level-order check #' + cnt.n + ': flight ' + node.v + ' already has both children (' +
            node.left.v + ' and ' + node.right.v + ') — move to the next node in the queue.',
            { hlUid: node.uid, pathUids: visited.slice() });
          visited.push(node.uid);
          queue.push(node.left, node.right);
        }
        return null; /* unreachable: a finite tree always has a free slot */
      }

      function insertOrdered(v, label, steps, cnt, avl) {
        var suffix = label ? ' (' + esc(label) + ')' : '';
        if (!rootOf()) {
          var r = makeNode(v, label);
          setRoot(r);
          pushStep(steps, cnt, 'Tree was empty — flight ' + v + suffix + ' becomes the root (main hub).',
            { hlUid: r.uid });
          return r;
        }
        var path = [], cur = rootOf(), created = null;
        while (true) {
          path.push(cur);
          cnt.n++;
          if (v === cur.v) {
            pushStep(steps, cnt,
              'Compare ' + v + ' with flight ' + cur.v + ': equal — flight ' + v +
              ' already exists, so the duplicate insert is rejected (' + MODE_INFO[state.mode].name +
              ' keeps flight IDs unique).',
              { foundUid: cur.uid, pathUids: uidList(path.slice(0, -1)) });
            return null;
          }
          var goLeft = v < cur.v;
          var side = goLeft ? 'left' : 'right';
          pushStep(steps, cnt,
            'Compare ' + v + ' with flight ' + cur.v + ': ' + v + (goLeft ? ' < ' : ' > ') + cur.v +
            ' → go ' + side + '.',
            { hlUid: cur.uid, pathUids: uidList(path.slice(0, -1)) });
          if (!cur[side]) {
            created = makeNode(v, label);
            cur[side] = created;
            pushStep(steps, cnt,
              'Free ' + side + ' slot under flight ' + cur.v + ' — insert flight ' + v + suffix + ' here.',
              { hlUid: created.uid, pathUids: uidList(path) });
            break;
          }
          cur = cur[side];
        }
        if (avl) rebalanceUp(path, steps, cnt);
        else refreshHeights(rootOf());
        return created;
      }

      function insertOne(v, label, steps, cnt) {
        if (state.mode === 'bt') return insertBT(v, label, steps, cnt);
        return insertOrdered(v, label, steps, cnt, state.mode === 'avl');
      }

      /* ---------- search ---------- */
      function searchOp(v, steps, cnt) {
        var rootNode = rootOf();
        if (!rootNode) {
          pushStep(steps, cnt, 'The tree is empty — flight ' + v + ' cannot be found.', {});
          return false;
        }
        if (state.mode === 'bt') {
          var queue = [rootNode], visited = [];
          while (queue.length) {
            var node = queue.shift();
            cnt.n++;
            if (node.v === v) {
              pushStep(steps, cnt,
                '✓ Flight ' + v + (node.label ? ' (' + esc(node.label) + ')' : '') +
                ' found after ' + cnt.n + ' level-order check(s). A plain binary tree has no ordering, ' +
                'so in the worst case every flight must be checked — O(n).',
                { foundUid: node.uid, pathUids: visited.slice() });
              return true;
            }
            pushStep(steps, cnt,
              'Level-order check #' + cnt.n + ': flight ' + node.v + ' is not ' + v + ' — keep scanning breadth-first.',
              { hlUid: node.uid, pathUids: visited.slice() });
            visited.push(node.uid);
            if (node.left) queue.push(node.left);
            if (node.right) queue.push(node.right);
          }
          pushStep(steps, cnt,
            '✗ Flight ' + v + ' is not in the tree — all ' + cnt.n + ' flight(s) were checked.',
            { pathUids: visited.slice() });
          return false;
        }
        var path = [], cur = rootNode;
        while (true) {
          path.push(cur);
          cnt.n++;
          if (v === cur.v) {
            pushStep(steps, cnt,
              '✓ Flight ' + v + (cur.label ? ' (' + esc(cur.label) + ')' : '') + ' found after ' +
              cnt.n + ' comparison(s) — each step discarded a whole subtree.',
              { foundUid: cur.uid, pathUids: uidList(path.slice(0, -1)) });
            return true;
          }
          var goLeft = v < cur.v;
          var side = goLeft ? 'left' : 'right';
          if (!cur[side]) {
            pushStep(steps, cnt,
              'Compare ' + v + ' with flight ' + cur.v + ': ' + v + (goLeft ? ' < ' : ' > ') + cur.v +
              ' → go ' + side + ', but that child is missing. ✗ Flight ' + v + ' is not in the tree.',
              { hlUid: cur.uid, pathUids: uidList(path.slice(0, -1)) });
            return false;
          }
          pushStep(steps, cnt,
            'Compare ' + v + ' with flight ' + cur.v + ': ' + v + (goLeft ? ' < ' : ' > ') + cur.v +
            ' → go ' + side + ' (the other subtree cannot contain ' + v + ').',
            { hlUid: cur.uid, pathUids: uidList(path.slice(0, -1)) });
          cur = cur[side];
        }
      }

      /* ---------- delete ---------- */
      function deleteBT(v, steps, cnt) {
        var rootNode = rootOf();
        if (!rootNode) {
          pushStep(steps, cnt, 'The tree is empty — nothing to delete.', {});
          return false;
        }
        var order = [], queue = [{ node: rootNode, parent: null }];
        while (queue.length) {
          var item = queue.shift();
          order.push(item);
          if (item.node.left) queue.push({ node: item.node.left, parent: item.node });
          if (item.node.right) queue.push({ node: item.node.right, parent: item.node });
        }
        var target = null, visited = [];
        for (var i = 0; i < order.length; i++) {
          cnt.n++;
          if (order[i].node.v === v) { target = order[i]; break; }
          pushStep(steps, cnt,
            'Level-order check #' + cnt.n + ': flight ' + order[i].node.v + ' is not ' + v + ' — keep scanning.',
            { hlUid: order[i].node.uid, pathUids: visited.slice() });
          visited.push(order[i].node.uid);
        }
        if (!target) {
          pushStep(steps, cnt,
            '✗ Flight ' + v + ' is not in the tree — nothing was deleted.',
            { pathUids: visited.slice() });
          return false;
        }
        var deepest = order[order.length - 1];
        function detach(it) {
          var repl = it.node.left || it.node.right || null;
          if (!it.parent) setRoot(repl);
          else if (it.parent.left === it.node) it.parent.left = repl;
          else it.parent.right = repl;
          return repl;
        }
        if (target.node === deepest.node) {
          pushStep(steps, cnt,
            'Flight ' + v + ' is itself the deepest node (last in level-order) — simply detach it and the tree stays complete.',
            { hlUid: target.node.uid, pathUids: visited.slice() });
          detach(target);
          refreshHeights(rootOf());
          pushStep(steps, cnt, '✓ Deleted flight ' + v + '. Tree now has ' + summaryText() + '.', {});
          return true;
        }
        pushStep(steps, cnt,
          'Found flight ' + v + '. To keep the tree complete, copy the deepest flight (last in level-order, ' +
          deepest.node.v + ') into this slot, then remove the deepest node.',
          { hlUid: deepest.node.uid, pathUids: [target.node.uid] });
        cnt.swaps++;
        target.node.v = deepest.node.v;
        target.node.label = deepest.node.label;
        pushStep(steps, cnt,
          'Copied flight ' + target.node.v + (target.node.label ? ' (' + esc(target.node.label) + ')' : '') +
          ' into the deleted position (value swap).',
          { hlUid: target.node.uid, pathUids: [deepest.node.uid] });
        detach(deepest);
        refreshHeights(rootOf());
        pushStep(steps, cnt,
          '✓ Removed the deepest node — delete complete and the tree stays complete. Tree now has ' +
          summaryText() + '.',
          { hlUid: target.node.uid });
        return true;
      }

      function deleteOrdered(v, steps, cnt, avl) {
        var rootNode = rootOf();
        if (!rootNode) {
          pushStep(steps, cnt, 'The tree is empty — nothing to delete.', {});
          return false;
        }
        var path = [], cur = rootNode, found = null;
        while (true) {
          path.push(cur);
          cnt.n++;
          if (v === cur.v) { found = cur; break; }
          var goLeft = v < cur.v;
          var side = goLeft ? 'left' : 'right';
          if (!cur[side]) {
            pushStep(steps, cnt,
              'Compare ' + v + ' with flight ' + cur.v + ': go ' + side + ', but that child is missing. ' +
              '✗ Flight ' + v + ' is not in the tree — nothing was deleted.',
              { hlUid: cur.uid, pathUids: uidList(path.slice(0, -1)) });
            return false;
          }
          pushStep(steps, cnt,
            'Compare ' + v + ' with flight ' + cur.v + ': ' + v + (goLeft ? ' < ' : ' > ') + cur.v +
            ' → go ' + side + '.',
            { hlUid: cur.uid, pathUids: uidList(path.slice(0, -1)) });
          cur = cur[side];
        }
        pushStep(steps, cnt,
          'Found flight ' + v + ' after ' + cnt.n + ' comparison(s). Now handle its children.',
          { foundUid: found.uid, pathUids: uidList(path.slice(0, -1)) });

        var physical = found;
        var physAncestors = path.slice(0, -1);
        var replacement = null;

        if (found.left && found.right) {
          pushStep(steps, cnt,
            'Flight ' + v + ' has two children — find its inorder successor: the smallest flight in its ' +
            'right subtree (go right once, then left as far as possible).',
            { hlUid: found.uid, pathUids: uidList(path.slice(0, -1)) });
          var succPath = [], s = found.right;
          while (true) {
            succPath.push(s);
            cnt.n++;
            if (!s.left) break;
            pushStep(steps, cnt,
              'Successor search: flight ' + s.v + ' has a left child (' + s.left.v +
              ') — go left to find a smaller flight.',
              { hlUid: s.uid, pathUids: [found.uid] });
            s = s.left;
          }
          pushStep(steps, cnt,
            'Successor is flight ' + s.v + ' (no left child). Copy it into the deleted slot, then remove ' +
            'the successor node itself (it has at most a right child).',
            { hlUid: s.uid, pathUids: [found.uid] });
          cnt.swaps++;
          found.v = s.v;
          found.label = s.label;
          pushStep(steps, cnt,
            'Copied successor flight ' + found.v + (found.label ? ' (' + esc(found.label) + ')' : '') +
            ' into the deleted position — BST ordering is preserved.',
            { hlUid: found.uid, pathUids: [s.uid] });
          physical = s;
          physAncestors = path.concat(succPath.slice(0, -1));
          replacement = s.right;
        } else {
          replacement = found.left || found.right;
          pushStep(steps, cnt,
            replacement
              ? 'Flight ' + v + ' has one child (flight ' + replacement.v + ') — promote that child into its place.'
              : 'Flight ' + v + ' is a leaf node — simply detach it.',
            { hlUid: found.uid, pathUids: uidList(path.slice(0, -1)) });
        }

        var parent = physAncestors.length ? physAncestors[physAncestors.length - 1] : null;
        if (!parent) setRoot(replacement);
        else if (parent.left === physical) parent.left = replacement;
        else if (parent.right === physical) parent.right = replacement;

        pushStep(steps, cnt,
          'Physically removed the node' +
          (replacement ? '; flight ' + replacement.v + ' now sits in its place.' : '.') +
          (avl ? ' Now walk back up checking balance factors.' : ''),
          { hlUid: replacement ? replacement.uid : null, pathUids: uidList(physAncestors) });

        if (avl) rebalanceUp(physAncestors, steps, cnt);
        else refreshHeights(rootOf());

        pushStep(steps, cnt,
          '✓ Delete complete — flight ' + v + ' removed' +
          (rotationsLog.length ? ' with rotation(s): ' + rotationsLog.join(', ') : '') +
          '. Tree now has ' + summaryText() + '.',
          {});
        return true;
      }

      function deleteOp(v, steps, cnt) {
        if (state.mode === 'bt') return deleteBT(v, steps, cnt);
        return deleteOrdered(v, steps, cnt, state.mode === 'avl');
      }

      /* ---------- traversals ---------- */
      var TRAVERSALS = {
        inorder: { name: 'Inorder', desc: 'Inorder = Left → Root → Right. On a BST/AVL this visits flight IDs in sorted order.' },
        preorder: { name: 'Preorder', desc: 'Preorder = Root → Left → Right. Useful for copying a tree or printing the hierarchy top-down.' },
        postorder: { name: 'Postorder', desc: 'Postorder = Left → Right → Root. Useful for deleting a tree or evaluating bottom-up.' },
        level: { name: 'Level-Order', desc: 'Level-Order = breadth-first using a queue: visit the root, then each level left-to-right.' }
      };
      function traversalOp(kind, steps, cnt) {
        var info = TRAVERSALS[kind];
        var output = [];
        pushStep(steps, cnt, info.desc + ' Starting at root flight ' + rootOf().v + '.',
          { hlUid: rootOf().uid, output: output });
        if (kind === 'level') {
          var queue = [rootOf()];
          while (queue.length) {
            var node = queue.shift();
            cnt.n++;
            output.push(node.v);
            if (node.left) queue.push(node.left);
            if (node.right) queue.push(node.right);
            pushStep(steps, cnt,
              'Dequeue and visit flight ' + node.v + ' → output [' + output.join(', ') + ']. Queue now: [' +
              queue.map(function (n) { return n.v; }).join(', ') + '].',
              { hlUid: node.uid, output: output });
          }
        } else {
          (function walk(n, stack) {
            if (!n) return;
            stack.push(n);
            function visit() {
              cnt.n++;
              output.push(n.v);
              pushStep(steps, cnt,
                'Visit flight ' + n.v + (n.label ? ' (' + esc(n.label) + ')' : '') +
                ' → output [' + output.join(', ') + '].',
                { hlUid: n.uid, pathUids: uidList(stack.slice(0, -1)), output: output });
            }
            if (kind === 'preorder') visit();
            walk(n.left, stack);
            if (kind === 'inorder') visit();
            walk(n.right, stack);
            if (kind === 'postorder') visit();
            stack.pop();
          })(rootOf(), []);
        }
        pushStep(steps, cnt,
          '✓ ' + info.name + ' traversal complete (' + output.length + ' flights): ' + output.join(' → ') + '.',
          { output: output });
        return output;
      }

      /* ---------- input parsing / handlers ---------- */
      function parseValue(str) {
        var t = String(str == null ? '' : str).trim();
        if (!/^\d+$/.test(t)) return null;
        var n = parseInt(t, 10);
        if (n <= 0 || n > 999999) return null;
        return n;
      }
      function readSingle() {
        var v = parseValue(valueInp.value);
        if (v === null) {
          toast('Enter a valid positive flight ID (numbers only, e.g. 450).', 'err');
          valueInp.focus();
          return null;
        }
        return v;
      }
      function rotationNote() {
        return rotationsLog.length ? ' Rotation(s): ' + rotationsLog.join(', ') + '.' : '';
      }

      function onInsert() {
        var v = readSingle();
        if (v === null) return;
        if (countNodes(rootOf()) >= MAX_NODES) {
          toast('Tree is full (' + MAX_NODES + ' flights max for a readable diagram). Delete or clear first.', 'err');
          return;
        }
        var label = String(labelInp.value || '').trim().slice(0, 24) || defaultLabel(v);
        var created = runAndLoad('Insert flight ' + v, function (steps, cnt) {
          var node = insertOne(v, label, steps, cnt);
          if (node) {
            pushStep(steps, cnt,
              '✓ Insert complete.' + rotationNote() + ' Tree now has ' + summaryText() + '.',
              { hlUid: node.uid });
          }
          return node;
        });
        if (created) {
          toast('Inserted flight ' + v + ' into the ' + MODE_INFO[state.mode].name + '.' + rotationNote(), 'ok');
          hist.log('Inserted flight ' + v + (label ? ' → ' + esc(label) : '') + ' into ' +
            MODE_INFO[state.mode].name + '.' + rotationNote());
          valueInp.value = '';
          labelInp.value = '';
          valueInp.focus();
        } else {
          toast('Flight ' + v + ' already exists — duplicates are not allowed in a ' +
            MODE_INFO[state.mode].name + '.', 'err');
          hist.log('Insert rejected: flight ' + v + ' already exists in ' + MODE_INFO[state.mode].name + '.');
        }
      }

      function onSearch() {
        var v = readSingle();
        if (v === null) return;
        var found = runAndLoad('Search flight ' + v, function (steps, cnt) {
          return searchOp(v, steps, cnt);
        });
        toast(found ? 'Flight ' + v + ' found in the ' + MODE_INFO[state.mode].name + '.'
                    : 'Flight ' + v + ' is not in the ' + MODE_INFO[state.mode].name + '.',
              found ? 'ok' : 'warn');
        hist.log('Searched for flight ' + v + ' in ' + MODE_INFO[state.mode].name + ': ' +
          (found ? 'found.' : 'not found.'));
      }

      function onDelete() {
        var v = readSingle();
        if (v === null) return;
        confirmDlg('Delete flight ' + v + ' from the ' + MODE_INFO[state.mode].name +
          '? This cannot be undone.').then(function (ok) {
          if (!ok) return;
          var done = runAndLoad('Delete flight ' + v, function (steps, cnt) {
            return deleteOp(v, steps, cnt);
          });
          if (done) {
            toast('Deleted flight ' + v + '.' + rotationNote(), 'ok');
            hist.log('Deleted flight ' + v + ' from ' + MODE_INFO[state.mode].name + '.' + rotationNote());
            valueInp.value = '';
          } else {
            toast('Flight ' + v + ' was not found — nothing deleted.', 'warn');
            hist.log('Delete failed: flight ' + v + ' not found in ' + MODE_INFO[state.mode].name + '.');
          }
        });
      }

      function onBulk(build) {
        var raw = String(bulkInp.value || '').trim();
        if (!raw) {
          toast('Enter comma-separated flight IDs first, e.g. 450, 250, 650.', 'err');
          bulkInp.focus();
          return;
        }
        var tokens = raw.split(/[\s,;]+/).filter(function (t) { return t.length; });
        if (tokens.length > MAX_BULK) {
          toast('Too many IDs — please enter at most ' + MAX_BULK + ' at a time.', 'err');
          return;
        }
        var values = [];
        for (var i = 0; i < tokens.length; i++) {
          var v = parseValue(tokens[i]);
          if (v === null) {
            toast('Invalid flight ID "' + tokens[i] + '" — numbers only, separated by commas.', 'err');
            bulkInp.focus();
            return;
          }
          values.push(v);
        }
        var projected = (build ? 0 : countNodes(rootOf())) + values.length;
        if (projected > MAX_NODES) {
          toast('That would exceed the ' + MAX_NODES + '-flight diagram limit. Clear the tree or use a shorter list.', 'err');
          return;
        }
        function proceed() {
          var result = runAndLoad((build ? 'Build ' : 'Bulk insert into ') + MODE_INFO[state.mode].name,
            function (steps, cnt) {
              if (build) {
                setRoot(null);
                pushStep(steps, cnt,
                  'Building a new ' + MODE_INFO[state.mode].name + ' from [' + values.join(', ') +
                  '] — inserting in exactly this order' +
                  (state.mode === 'bt' ? ' (level-order positions).' : ' (order decides the shape).'),
                  {});
              }
              var inserted = 0, skipped = [];
              values.forEach(function (val) {
                if (insertOne(val, defaultLabel(val), steps, cnt)) inserted++;
                else skipped.push(val);
              });
              pushStep(steps, cnt,
                '✓ ' + (build ? 'Build' : 'Bulk insert') + ' complete: ' + inserted + ' inserted' +
                (skipped.length ? ', skipped duplicate(s): ' + skipped.join(', ') : '') +
                '.' + rotationNote() + ' Tree now has ' + summaryText() + '.',
                {});
              return { inserted: inserted, skipped: skipped };
            });
          toast((build ? 'Built ' : 'Bulk insert: ') + result.inserted + ' flight(s) inserted' +
            (result.skipped.length ? ', ' + result.skipped.length + ' duplicate(s) skipped' : '') + '.',
            result.inserted ? 'ok' : 'warn');
          hist.log((build ? 'Built ' : 'Bulk-inserted into ') + MODE_INFO[state.mode].name +
            ' from [' + values.join(', ') + ']: ' + result.inserted + ' inserted' +
            (result.skipped.length ? ', skipped ' + result.skipped.join(', ') : '') + '.' + rotationNote());
        }
        if (build && rootOf()) {
          confirmDlg('Replace the current ' + MODE_INFO[state.mode].name +
            ' with a new tree built from this list?').then(function (ok) { if (ok) proceed(); });
        } else {
          proceed();
        }
      }

      function onTraversal(kind) {
        if (!rootOf()) {
          toast('The ' + MODE_INFO[state.mode].name + ' is empty — insert flights before traversing.', 'warn');
          hist.log(TRAVERSALS[kind].name + ' traversal attempted on an empty ' + MODE_INFO[state.mode].name + '.');
          return;
        }
        var output = runAndLoad(TRAVERSALS[kind].name + ' traversal', function (steps, cnt) {
          return traversalOp(kind, steps, cnt);
        });
        toast(TRAVERSALS[kind].name + ' traversal: ' + output.join(' → '), 'ok');
        hist.log(TRAVERSALS[kind].name + ' traversal of ' + MODE_INFO[state.mode].name + ': ' + output.join(' → '));
      }

      function showCurrent(label, text) {
        runAndLoad(label, function (steps, cnt) {
          pushStep(steps, cnt, text, { hlUid: rootOf() ? rootOf().uid : null });
        });
      }

      function onResetSample() {
        confirmDlg('Reset the ' + MODE_INFO[state.mode].name +
          ' to sample flight data? The current tree will be replaced.').then(function (ok) {
          if (!ok) return;
          setRoot(sampleTree(state.mode));
          showCurrent(MODE_INFO[state.mode].name + ' — sample flights',
            'Sample ' + MODE_INFO[state.mode].name + ' restored: ' + summaryText() + '. ' +
            MODE_INFO[state.mode].desc);
          toast(MODE_INFO[state.mode].name + ' reset to sample data.', 'ok');
          hist.log('Reset ' + MODE_INFO[state.mode].name + ' to sample data.');
        });
      }

      function onClear() {
        if (!rootOf()) {
          toast('The ' + MODE_INFO[state.mode].name + ' is already empty.', 'warn');
          return;
        }
        confirmDlg('Clear the entire ' + MODE_INFO[state.mode].name +
          ' (' + countNodes(rootOf()) + ' flight(s))? This cannot be undone.').then(function (ok) {
          if (!ok) return;
          setRoot(null);
          showCurrent(MODE_INFO[state.mode].name + ' cleared',
            'Tree cleared. Insert a flight ID, bulk-insert a list, or reset to sample data to start again.');
          toast(MODE_INFO[state.mode].name + ' cleared.', 'ok');
          hist.log('Cleared the ' + MODE_INFO[state.mode].name + '.');
        });
      }

      function onRotationDemo() {
        function proceed() {
          state.mode = 'avl';
          modeSel.value = 'avl';
          modeDesc.innerHTML = esc(MODE_INFO.avl.desc);
          runAndLoad('AVL rotation demo', function (steps, cnt) {
            setRoot(null);
            pushStep(steps, cnt,
              'Rotation demo: inserting ' + ROTATION_DEMO.join(', ') + ' into an empty AVL tree. ' +
              'Watch each balance factor — whenever |bf| reaches 2, a rotation (LL, RR, LR or RL) fixes it.',
              {});
            ROTATION_DEMO.forEach(function (v, i) {
              insertOrdered(v, DEMO_LABELS[i] || '', steps, cnt, true);
            });
            pushStep(steps, cnt,
              '✓ Rotation demo complete — rotations triggered, in order: ' + rotationsLog.join(' → ') +
              '. Final tree has ' + summaryText() + ' and every bf is within {−1, 0, +1}.',
              {});
          });
          toast('Rotation demo ready — press play. Rotations: ' + rotationsLog.join(', ') + '.', 'ok');
          hist.log('Ran AVL rotation demo (' + ROTATION_DEMO.join(', ') + '): rotations ' +
            rotationsLog.join(' → ') + '.');
        }
        if (state.mode !== 'avl' || rootOf()) {
          confirmDlg('The rotation demo switches to AVL mode and replaces the current AVL tree with a ' +
            'fresh demo tree. Continue?').then(function (ok) { if (ok) proceed(); });
        } else {
          proceed();
        }
      }

      modeSel.addEventListener('change', function () {
        state.mode = modeSel.value;
        modeDesc.innerHTML = esc(MODE_INFO[state.mode].desc);
        showCurrent(MODE_INFO[state.mode].name,
          'Switched to ' + MODE_INFO[state.mode].name + ' (' + summaryText() + '). ' +
          MODE_INFO[state.mode].desc);
        hist.log('Switched to ' + MODE_INFO[state.mode].name + ' (' + summaryText() + ').');
      });

      [valueInp, labelInp].forEach(function (inp) {
        inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') onInsert(); });
      });
      bulkInp.addEventListener('keydown', function (e) { if (e.key === 'Enter') onBulk(false); });

      /* ---------- initial paint ---------- */
      persist();
      showCurrent(MODE_INFO[state.mode].name + ' — flight hierarchy',
        MODE_INFO[state.mode].desc + ' Current tree: ' + summaryText() +
        '. Insert, search, delete or run a traversal — every operation animates step by step.');
      hist.log('Loaded ' + MODE_INFO[state.mode].name + ' with ' + summaryText() + '.');
    }
  };
})();
