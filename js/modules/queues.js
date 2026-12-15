window.Modules = window.Modules || {};

/* ============================================================
   QUEUES — Passenger Check-in System
   Simple (FIFO) / Circular (ring buffer) / Priority (by class)
   / Deque (both ends). Passengers join at the REAR and are
   served from the FRONT; "Serve next" runs the check-in desk.
   ============================================================ */
Modules.queues = {
  title: 'Queues',
  subtitle: 'Passenger Check-in System',
  icon: '⇶',

  render: function (root) {
    root.innerHTML = '';

    /* ---------------- local helpers ---------------- */
    function clone(o) { return JSON.parse(JSON.stringify(o)); }
    function nowTime() { return new Date().toLocaleTimeString(); }
    function storeGet(k, fb) {
      return (typeof Store !== 'undefined' && Store.get) ? Store.get(k, fb) : fb;
    }
    function storeSet(k, v) {
      if (typeof Store !== 'undefined' && Store.set) Store.set(k, v);
    }

    var PRIORITIES = ['First', 'Business', 'Economy'];
    function rank(priority) {
      var r = PRIORITIES.indexOf(priority);
      return r === -1 ? 2 : r; /* First=0 (highest) … Economy=2 */
    }
    function priorityLabel(p) { return p.priority + ' (P' + (rank(p.priority) + 1) + ')'; }
    function passengerTitle(p) {
      return p ? (p.name + ' · ' + p.flightId + ' · ' + priorityLabel(p)) : '(none)';
    }

    function sampleFlights() {
      var src = (typeof SampleData !== 'undefined' && SampleData.flights &&
                 SampleData.flights.length) ? SampleData.flights : [
        { id: 'PK-301', airline: 'PIA', from: 'LHE', to: 'KHI', dep: '08:00', seats: 42 },
        { id: 'PK-302', airline: 'PIA', from: 'KHI', to: 'ISB', dep: '11:30', seats: 18 },
        { id: 'ER-501', airline: 'SereneAir', from: 'ISB', to: 'LHE', dep: '14:10', seats: 9 },
        { id: 'PA-204', airline: 'Airblue', from: 'LHE', to: 'DXB', dep: '19:40', seats: 64 }
      ];
      return src.slice(0, 6).map(function (f) {
        return {
          id: String(f.id || 'FL-000'), airline: String(f.airline || ''),
          from: String(f.from || ''), to: String(f.to || ''), dep: String(f.dep || '')
        };
      });
    }
    var flights = sampleFlights();

    function samplePassengerName(i, fallback) {
      var list = (typeof SampleData !== 'undefined' && SampleData.passengers) || [];
      var p = list[i];
      if (typeof p === 'string' && p.trim()) return p;
      if (p && typeof p.name === 'string' && p.name.trim()) return p.name;
      if (p && typeof p.fullName === 'string' && p.fullName.trim()) return p.fullName;
      return fallback;
    }

    /* Five seed passengers with mixed classes, so switching to a
       priority queue visibly re-orders the line. */
    function seedState() {
      var names = ['Ayesha Khan', 'Ali Raza', 'Fatima Noor', 'Usman Tariq', 'Hira Shahid'];
      var classes = ['Economy', 'First', 'Business', 'Economy', 'Business'];
      var items = names.map(function (fallback, i) {
        return {
          name: samplePassengerName(i, fallback),
          flightId: flights[i % flights.length].id,
          priority: classes[i]
        };
      });
      return {
        type: 'simple', capacity: 8, items: items,
        buffer: null, front: 0, rear: items.length - 1,
        served: [], servedCount: 0
      };
    }

    function validState(s) {
      return s && Array.isArray(s.items) && Array.isArray(s.served) &&
             ['simple', 'circular', 'priority', 'deque'].indexOf(s.type) !== -1 &&
             parseInt(s.capacity, 10) >= 1;
    }

    var saved = storeGet('queue.state', null);
    var state = validState(saved) ? saved : seedState();
    state.capacity = Math.min(20, Math.max(1, parseInt(state.capacity, 10) || 8));
    if (typeof state.servedCount !== 'number') state.servedCount = state.served.length;

    /* ---- representation upkeep ----
       state.items is always the logical front→rear order.
       For circular queues state.buffer is the physical ring and
       state.front / state.rear are slot indices into it. */
    function logicalFromBuffer() {
      var out = [];
      if (!state.buffer || state.front === -1) return out;
      /* Count occupied slots directly: during enqueue/dequeue the
         logical items array still holds the pre-operation length. */
      var count = state.buffer.filter(Boolean).length;
      for (var k = 0; k < count; k++) {
        out.push(state.buffer[(state.front + k) % state.capacity]);
      }
      return out.filter(Boolean);
    }
    function buildBuffer() {
      state.buffer = [];
      for (var i = 0; i < state.capacity; i++) state.buffer.push(null);
      state.items.forEach(function (p, i) { state.buffer[i] = p; });
      state.front = state.items.length ? 0 : -1;
      state.rear = state.items.length ? state.items.length - 1 : -1;
    }
    function syncIndices() {
      if (state.type === 'circular') {
        if (!Array.isArray(state.buffer) || state.buffer.length !== state.capacity) buildBuffer();
        state.items = logicalFromBuffer();
      } else {
        state.buffer = null;
        state.front = state.items.length ? 0 : -1;
        state.rear = state.items.length ? state.items.length - 1 : -1;
      }
    }
    syncIndices();

    function save() { storeSet('queue.state', state); }
    function size() { return state.items.length; }
    function isEmpty() { return size() === 0; }
    function isFull() { return size() >= state.capacity; }
    function typeLabel(t) {
      return { simple: 'Simple queue (FIFO)', circular: 'Circular queue (ring buffer)',
               priority: 'Priority queue (by class)', deque: 'Deque (double-ended)' }[t] || t;
    }
    function snapshot(highlight, highlightSlot) {
      return {
        type: state.type, capacity: state.capacity,
        items: clone(state.items),
        buffer: state.buffer ? clone(state.buffer) : null,
        front: state.front, rear: state.rear,
        served: clone(state.served), servedCount: state.servedCount,
        highlight: (typeof highlight === 'number') ? highlight : -1,
        highlightSlot: (typeof highlightSlot === 'number') ? highlightSlot : -1
      };
    }

    /* ---------------- DOM scaffolding ---------------- */
    var hist = historyBox();
    var viz = el('div', 'viz', '');
    var statsWrap = el('div', 'row wrap gap mb', '');
    var capacityBarWrap = el('div', 'mb', '');
    var circularWrap = el('div', 'mt', '');
    var servedWrap = el('div', '', '');
    var playerMount = el('div', 'mt', '');
    var player = null;

    var typeSel = select([
      { v: 'simple', t: 'Simple queue (FIFO)' },
      { v: 'circular', t: 'Circular queue (ring buffer)' },
      { v: 'priority', t: 'Priority queue (First → Business → Economy)' },
      { v: 'deque', t: 'Deque (insert/delete at both ends)' }
    ], state.type);
    var capIn = input('number', state.capacity, { min: 1, max: 20 });
    capIn.min = '1'; capIn.max = '20';
    var nameIn = input('text', '', { placeholder: 'e.g. Bilal Ahmed' });
    var flightSel = select(flights.map(function (f) {
      return { v: f.id, t: f.id + ' · ' + f.from + ' → ' + f.to + (f.dep ? ' · dep ' + f.dep : '') };
    }), flights[0].id);
    var prioritySel = select(PRIORITIES.map(function (p) {
      return { v: p, t: p + ' (P' + (rank(p) + 1) + ')' };
    }), 'Economy');

    /* ---------------- drawing (used by Player steps too) ---------------- */
    function statHtml(label, value) {
      return '<div class="muted">' + esc(label) + '</div><strong>' + esc(value) + '</strong>';
    }
    function priorityBadge(p) {
      var cls = p.priority === 'First' ? 'badge badge-warn'
              : p.priority === 'Business' ? 'badge badge-info' : 'badge';
      return '<span class="' + cls + '">' + esc(priorityLabel(p)) + '</span>';
    }

    function draw(snap) {
      var n = snap.items.length;

      statsWrap.innerHTML = '';
      [
        ['Type', typeLabel(snap.type)],
        ['Size', n + ' / ' + snap.capacity],
        ['Capacity', String(snap.capacity)],
        ['FRONT index', snap.front === -1 ? '— (empty)' : String(snap.front)],
        ['REAR index', snap.rear === -1 ? '— (empty)' : String(snap.rear)],
        ['isEmpty', n === 0 ? 'true' : 'false'],
        ['isFull', n >= snap.capacity ? 'true' : 'false'],
        ['Served', String(snap.servedCount)]
      ].forEach(function (pair) {
        statsWrap.appendChild(el('div', 'stat', statHtml(pair[0], pair[1])));
      });

      var pct = snap.capacity ? Math.round((n / snap.capacity) * 100) : 0;
      capacityBarWrap.innerHTML =
        '<div class="muted">Queue capacity — ' + n + ' of ' + snap.capacity +
        ' places filled (' + pct + '%)</div>' +
        '<div style="height:14px;border-radius:7px;background:rgba(127,127,127,.25);overflow:hidden">' +
        '<div style="height:100%;width:' + pct + '%;border-radius:7px;background:' +
        (n >= snap.capacity ? '#dc2626' : '#3b82f6') + '"></div></div>';

      viz.innerHTML = '';
      var note = {
        simple: 'FIFO — First In, First Out: join at the REAR, leave from the FRONT.',
        circular: 'Ring buffer: FRONT and REAR indices wrap around with modulo capacity, reusing freed slots.',
        priority: 'Highest priority leaves first: First (P1) before Business (P2) before Economy (P3); equal class keeps FIFO order.',
        deque: 'Double-ended: passengers can be inserted and removed at BOTH the front and the rear.'
      }[snap.type];
      viz.appendChild(el('div', 'legend mb',
        '<span class="pill">' + esc(typeLabel(snap.type)) + '</span> ' +
        '<span class="pill">' + esc(note) + '</span>'));
      if (n === 0) {
        viz.appendChild(emptyState('Check-in queue is empty — enqueue a passenger to start the line.'));
      }

      var row = el('div', 'queue-row wrap', '');
      snap.items.forEach(function (p, i) {
        var tags = '';
        if (i === 0) tags += '<span class="tag">FRONT</span> ';
        if (i === n - 1) tags += '<span class="tag">REAR</span> ';
        var item = el('div', 'q-item' + (i === snap.highlight ? ' hl' : ''),
          '<div class="row wrap gap">' + tags + priorityBadge(p) + '</div>' +
          '<div><strong>' + esc(p.name) + '</strong></div>' +
          '<div class="muted">Flight ' + esc(p.flightId) + ' · position ' + (i + 1) + ' in line</div>');
        if (i === snap.highlight) item.style.outline = '3px solid #f59e0b';
        row.appendChild(item);
      });
      for (var s = n; s < snap.capacity; s++) {
        var empty = el('div', 'q-item dim', '<span class="muted">empty place</span>');
        empty.style.opacity = '0.45';
        row.appendChild(empty);
      }
      viz.appendChild(row);
      viz.appendChild(el('div', 'muted mt',
        n ? ('Next to be served (FRONT): ' + passengerTitle(snap.items[0]) +
             ' · Last to join (REAR): ' + passengerTitle(snap.items[n - 1]) + '.')
          : 'Nobody is waiting. The next passenger to enqueue becomes both FRONT and REAR.'));

      /* circular slot map */
      circularWrap.innerHTML = '';
      if (snap.type === 'circular' && snap.buffer) {
        circularWrap.appendChild(el('div', '', '<strong>Circular buffer slots</strong> ' +
          '<span class="muted">(physical ring — indices 0…' + (snap.capacity - 1) + ')</span>'));
        var slotRow = el('div', 'queue-row wrap mt', '');
        snap.buffer.forEach(function (p, idx) {
          var tags = '';
          if (idx === snap.front && n > 0) tags += '<span class="tag">FRONT</span> ';
          if (idx === snap.rear && n > 0) tags += '<span class="tag">REAR</span> ';
          var cell = el('div', 'q-item' + (p ? '' : ' dim'),
            '<div class="row wrap gap"><span class="badge badge-info">slot ' + idx + '</span>' + tags + '</div>' +
            (p ? '<div><strong>' + esc(p.name) + '</strong></div><div class="muted">' +
                   esc(p.flightId) + ' · ' + esc(priorityLabel(p)) + '</div>'
               : '<div class="muted">empty</div>'));
          if (!p) cell.style.opacity = '0.45';
          if (idx === snap.highlightSlot) cell.style.outline = '3px solid #f59e0b';
          slotRow.appendChild(cell);
        });
        circularWrap.appendChild(slotRow);
        circularWrap.appendChild(el('div', 'muted mt',
          'Wrap-around: the next REAR is (rear + 1) % capacity = (' + snap.rear + ' + 1) % ' + snap.capacity +
          ', and after serving, FRONT advances the same way. When an index passes the last slot it wraps back ' +
          'to slot 0, so freed places at the start of the ring are reused instead of shifting everyone forward. ' +
          'The queue is full when size = capacity, even though FRONT may not be at slot 0.'));
      }

      /* served list */
      servedWrap.innerHTML = '';
      servedWrap.appendChild(el('div', 'row wrap gap mb',
        '<span class="stat">' + statHtml('Passengers checked in', String(snap.servedCount)) + '</span>'));
      if (!snap.served.length) {
        servedWrap.appendChild(emptyState('No passenger has been served yet. Use "Serve next passenger".'));
      } else {
        var list = el('div', '', '');
        snap.served.slice().reverse().forEach(function (p, i) {
          list.appendChild(el('div', 'row wrap gap',
            '<span class="badge badge-ok">✓ checked in</span> <strong>' + esc(p.name) + '</strong>' +
            '<span class="muted">' + esc(p.flightId) + ' · ' + esc(priorityLabel(p)) +
            ' · ' + esc(p.time || '') + ' · via ' + esc(p.via || 'dequeue') + '</span>' +
            (i === 0 ? ' <span class="tag">most recent</span>' : '')));
        });
        servedWrap.appendChild(list);
      }

      dequeCard.card.style.display = snap.type === 'deque' ? '' : 'none';
    }

    function animate(steps, label) {
      if (player) player.load(steps, label);
      else draw(steps[steps.length - 1].data);
    }
    function syncControls() {
      typeSel.value = state.type;
      capIn.value = state.capacity;
    }

    /* ---------------- overflow / underflow ---------------- */
    function overflow(what) {
      var msg = 'Queue overflow prevented: cannot ' + what + ' — size ' + size() +
        ' already equals capacity ' + state.capacity + ' (isFull = true). Serve a passenger first or raise the capacity.';
      animate([{ data: snapshot(0, state.front), text: msg }], 'Overflow');
      toast(msg, 'err');
      hist.log(esc(msg));
    }
    function underflow(what) {
      var msg = 'Queue underflow prevented: cannot ' + what + ' — the queue is empty (isEmpty = true). ' +
        'Enqueue a passenger first.';
      animate([{ data: snapshot(-1, -1), text: msg }], 'Underflow');
      toast(msg, 'warn');
      hist.log(esc(msg));
    }

    /* ---------------- enqueue (all four types) ---------------- */
    function readPassengerForm() {
      var name = String(nameIn.value || '').trim();
      if (!name) { toast('Enter the passenger name first.', 'err'); return null; }
      return { name: name, flightId: flightSel.value, priority: prioritySel.value };
    }

    function enqueuePassenger(passenger, viaDequeFront) {
      if (isFull()) { overflow('enqueue ' + passenger.name); return false; }
      var steps = [];
      var before = snapshot(size() - 1, state.rear);
      steps.push({ data: before,
        text: 'Check isFull: size ' + size() + ' < capacity ' + state.capacity + ' — ' +
          passenger.name + ' may join the check-in line.' });

      if (state.type === 'priority' && !viaDequeFront) {
        /* Real insertion scan: walk past everyone whose priority is
           higher or equal (equal class keeps FIFO fairness). */
        var idx = 0;
        while (idx < size() && rank(state.items[idx].priority) <= rank(passenger.priority)) {
          steps.push({ data: snapshot(idx, -1),
            text: 'Compare: ' + state.items[idx].name + ' is ' + priorityLabel(state.items[idx]) +
              ', which is ahead of or equal to ' + passenger.name + ' (' + priorityLabel(passenger) +
              ') — keep scanning towards the rear.' });
          idx++;
        }
        state.items.splice(idx, 0, passenger);
        syncIndices();
        steps.push({ data: snapshot(idx, -1),
          text: 'ENQUEUE by priority: ' + passengerTitle(passenger) + ' inserted at position ' + (idx + 1) +
            (idx < size() - 1
              ? ', ahead of lower-priority passengers. Dequeue will still serve the FRONT (highest priority) first.'
              : ' (the rear — nobody behind has lower priority).') });
      } else if (state.type === 'circular') {
        var wasEmpty = isEmpty();
        var nextRear = wasEmpty ? 0 : (state.rear + 1) % state.capacity;
        var wrapped = !wasEmpty && nextRear === 0;
        state.buffer[nextRear] = passenger;
        if (wasEmpty) state.front = 0;
        state.rear = nextRear;
        state.items = logicalFromBuffer();
        steps.push({ data: snapshot(size() - 1, nextRear),
          text: 'ENQUEUE (circular): rear = (rear + 1) % capacity → slot ' + nextRear + '. ' +
            passengerTitle(passenger) + ' stored there.' +
            (wrapped ? ' The index WRAPPED from the last slot back to slot 0, reusing a freed place — no shifting needed.'
                     : wasEmpty ? ' The queue was empty, so FRONT and REAR both point at slot 0.' : '') });
      } else if (viaDequeFront) {
        state.items.unshift(passenger);
        syncIndices();
        steps.push({ data: snapshot(0, -1),
          text: 'INSERT FRONT (deque): ' + passengerTitle(passenger) +
            ' joins at the FRONT and will be served next, ahead of everyone already waiting.' });
      } else {
        state.items.push(passenger);
        syncIndices();
        steps.push({ data: snapshot(size() - 1, state.rear),
          text: 'ENQUEUE at REAR: ' + passengerTitle(passenger) + ' joins position ' + size() +
            ' in line. The FRONT (' + (state.items[0] ? state.items[0].name : '—') + ') is served first — FIFO.' });
      }

      save();
      animate(steps, viaDequeFront ? 'Insert front (deque)' : 'Enqueue');
      toast('Enqueued: ' + esc(passengerTitle(passenger)), 'ok');
      hist.log((viaDequeFront ? 'INSERT FRONT ' : 'ENQUEUE ') + esc(passengerTitle(passenger)) +
        ' — size ' + size() + '/' + state.capacity);
      return true;
    }

    function enqueueFromForm() {
      var p = readPassengerForm();
      if (!p) return;
      if (enqueuePassenger(p, false)) nameIn.value = '';
    }
    function insertFrontFromForm() {
      if (state.type !== 'deque') { toast('Insert front is a deque operation — switch the queue type to Deque first.', 'warn'); return; }
      var p = readPassengerForm();
      if (!p) return;
      if (enqueuePassenger(p, true)) nameIn.value = '';
    }

    /* ---------------- dequeue / serve next ---------------- */
    function removeFront(via) {
      var passenger = state.items[0];
      var oldFront = state.front;
      var wrapped = false;
      if (state.type === 'circular') {
        state.buffer[state.front] = null;
        if (size() === 1) { state.front = -1; state.rear = -1; state.items = []; }
        else {
          var nextFront = (state.front + 1) % state.capacity;
          wrapped = nextFront === 0;
          state.front = nextFront;
          state.items = logicalFromBuffer();
        }
      } else {
        state.items.shift();
        syncIndices();
      }
      return { passenger: passenger, oldFront: oldFront, wrapped: wrapped, via: via };
    }

    function dequeuePassenger(serveNext) {
      if (isEmpty()) { underflow(serveNext ? 'serve the next passenger' : 'dequeue'); return; }
      var front = state.items[0];
      var steps = [{
        data: snapshot(0, state.front),
        text: (serveNext
          ? 'Calling the FRONT passenger to the check-in counter: ' + passengerTitle(front) + '.'
          : 'DEQUEUE removes the FRONT passenger: ' + passengerTitle(front) +
            (state.type === 'priority' ? ' — the highest priority in line.' : ' — they waited the longest (FIFO).'))
      }];
      if (serveNext) {
        steps.push({ data: snapshot(0, state.front),
          text: 'Checking documents for ' + front.name + ' (' + front.flightId + ', ' +
            priorityLabel(front) + ') and printing the boarding pass…' });
      }
      var result = removeFront(serveNext ? 'serve next' : 'dequeue');
      state.served.push({
        name: result.passenger.name, flightId: result.passenger.flightId,
        priority: result.passenger.priority, time: nowTime(),
        via: serveNext ? 'serve next' : 'dequeue'
      });
      state.servedCount++;
      save();
      var nextText = isEmpty()
        ? 'The queue is now empty (isEmpty = true); FRONT and REAR reset.'
        : 'New FRONT: ' + passengerTitle(state.items[0]) + '.';
      var circularText = state.type === 'circular'
        ? ' FRONT advanced from slot ' + result.oldFront + ' to slot ' + state.front +
          ' via (front + 1) % capacity' + (result.wrapped ? ' — wrapping back to slot 0.' : '.')
        : '';
      steps.push({ data: snapshot(isEmpty() ? -1 : 0, state.front),
        text: '✓ Checked in: ' + passengerTitle(result.passenger) + '. Served so far: ' +
          state.servedCount + '. ' + nextText + circularText });
      animate(steps, serveNext ? 'Serve next passenger' : 'Dequeue');
      toast('✓ Checked in: ' + esc(passengerTitle(result.passenger)), 'ok');
      hist.log((serveNext ? 'SERVE NEXT ' : 'DEQUEUE ') + esc(passengerTitle(result.passenger)) +
        ' — served total ' + state.servedCount + ', size now ' + size() + '/' + state.capacity);
    }

    /* ---------------- deque deletes ---------------- */
    function deleteEnd(atFront) {
      if (state.type !== 'deque') { toast('Delete front/rear are deque operations — switch the queue type to Deque first.', 'warn'); return; }
      if (isEmpty()) { underflow(atFront ? 'delete from the front' : 'delete from the rear'); return; }
      var idx = atFront ? 0 : size() - 1;
      var passenger = state.items[idx];
      var before = snapshot(idx, -1);
      if (atFront) state.items.shift(); else state.items.pop();
      syncIndices();
      save();
      animate([
        { data: before, text: 'DELETE ' + (atFront ? 'FRONT' : 'REAR') + ' (deque): removing ' +
            passengerTitle(passenger) + ' from the ' + (atFront ? 'front' : 'rear') + ' end.' },
        { data: snapshot(isEmpty() ? -1 : (atFront ? 0 : size() - 1), -1),
          text: passenger.name + ' left the queue without checking in (not added to the served list). Size now ' +
            size() + '/' + state.capacity + '.' }
      ], atFront ? 'Delete front (deque)' : 'Delete rear (deque)');
      toast('Removed from ' + (atFront ? 'front' : 'rear') + ': ' + esc(passengerTitle(passenger)), 'warn');
      hist.log('DELETE ' + (atFront ? 'FRONT ' : 'REAR ') + esc(passengerTitle(passenger)) + ' (left queue, not served)');
    }

    /* ---------------- peek / display / status ---------------- */
    function peekEnd(atFront) {
      if (isEmpty()) { underflow(atFront ? 'read the front' : 'read the rear'); return; }
      var idx = atFront ? 0 : size() - 1;
      var p = state.items[idx];
      var slot = state.type === 'circular' ? (atFront ? state.front : state.rear) : idx;
      animate([{ data: snapshot(idx, slot),
        text: (atFront ? 'FRONT' : 'REAR') + ' passenger (peek — nobody leaves the queue): ' +
          passengerTitle(p) + ' at index ' + slot + '.' }],
        atFront ? 'Front' : 'Rear');
      toast((atFront ? 'Front: ' : 'Rear: ') + esc(passengerTitle(p)), 'ok');
      hist.log((atFront ? 'FRONT → ' : 'REAR → ') + esc(passengerTitle(p)));
    }

    function displayQueue() {
      if (isEmpty()) {
        animate([{ data: snapshot(-1, -1), text: 'Display: the queue is empty, there is nobody to show.' }], 'Display');
        toast('Queue is empty — nothing to display.', 'warn');
        hist.log('DISPLAY → (empty)');
        return;
      }
      var steps = state.items.map(function (p, i) {
        var slot = state.type === 'circular' ? (state.front + i) % state.capacity : i;
        return {
          data: snapshot(i, slot),
          text: 'Display ' + (i + 1) + ' of ' + size() + ' (front → rear): ' + passengerTitle(p) +
            (i === 0 ? '  ← FRONT, served next' : '') +
            (i === size() - 1 ? '  ← REAR, joined last' : '') +
            (state.type === 'circular' ? ' · stored in slot ' + slot : '')
        };
      });
      animate(steps, 'Display (front → rear)');
      hist.log('DISPLAY front → rear: ' + state.items.map(function (p) {
        return esc(passengerTitle(p));
      }).join('  |  '));
      toast('Displaying ' + size() + ' passenger(s), front to rear.', 'ok');
    }

    function queueStatus() {
      var msg = 'Status — type: ' + typeLabel(state.type) + ', size ' + size() + ' / capacity ' +
        state.capacity + ', isEmpty = ' + isEmpty() + ', isFull = ' + isFull() +
        ', FRONT index ' + state.front + ', REAR index ' + state.rear +
        (isEmpty() ? ', nobody waiting.' : ', next to serve: ' + passengerTitle(state.items[0]) + '.');
      animate([{ data: snapshot(isEmpty() ? -1 : 0, state.front), text: msg }], 'Status');
      toast(esc(msg), isFull() ? 'warn' : 'ok');
      hist.log(esc(msg));
    }

    /* ---------------- type / capacity / clear / reset ---------------- */
    function changeType() {
      var next = typeSel.value;
      if (next === state.type) return;
      var before = snapshot(isEmpty() ? -1 : 0, state.front);
      var old = state.type;
      var explanation = '';
      if (next === 'priority') {
        /* stable sort by priority rank */
        state.items = state.items.map(function (p, i) { return { p: p, i: i }; })
          .sort(function (a, b) { return (rank(a.p.priority) - rank(b.p.priority)) || (a.i - b.i); })
          .map(function (x) { return x.p; });
        explanation = 'The existing line was re-ordered by class (First → Business → Economy), ' +
          'keeping FIFO order inside each class. New passengers will be inserted at their priority position.';
      } else if (next === 'circular') {
        explanation = 'The same passengers now live in a ring buffer: FRONT starts at slot 0 and REAR at slot ' +
          (size() ? size() - 1 : -1) + '. As people are served and new ones join, both indices wrap around ' +
          'with (index + 1) % capacity instead of shifting the whole line.';
      } else if (next === 'deque') {
        explanation = 'The line is now double-ended: you can insert and delete at BOTH the front and the rear ' +
          '(see the deque operations card).';
      } else {
        explanation = 'Back to a plain FIFO line: join at the REAR, leave from the FRONT, in arrival order.';
      }
      state.type = next;
      if (next === 'circular') buildBuffer(); else syncIndices();
      save();
      animate([
        { data: before, text: 'Switching queue type: ' + typeLabel(old) + ' → ' + typeLabel(next) + '. ' +
            'The same ' + size() + ' passenger(s) stay in line.' },
        { data: snapshot(isEmpty() ? -1 : 0, state.front), text: explanation }
      ], 'Change queue type');
      toast('Queue type: ' + esc(typeLabel(next)), 'ok');
      hist.log('TYPE ' + esc(typeLabel(old)) + ' → ' + esc(typeLabel(next)));
    }

    function applyCapacity() {
      var cap = parseInt(capIn.value, 10);
      if (isNaN(cap) || cap < 1 || cap > 20) {
        toast('Capacity must be a whole number between 1 and 20.', 'err'); return;
      }
      if (cap < size()) {
        var msg = 'Capacity ' + cap + ' is smaller than the current size ' + size() +
          ' — serve or remove passengers first. Capacity unchanged.';
        toast(msg, 'err'); hist.log(esc(msg));
        animate([{ data: snapshot(0, state.front), text: msg }], 'Set capacity');
        capIn.value = state.capacity;
        return;
      }
      var before = snapshot(isEmpty() ? -1 : 0, state.front);
      var old = state.capacity;
      state.capacity = cap;
      if (state.type === 'circular') buildBuffer(); else syncIndices();
      save();
      animate([
        { data: before, text: 'Resizing the queue: capacity ' + old + ' → ' + cap + '.' },
        { data: snapshot(isEmpty() ? -1 : 0, state.front),
          text: 'Capacity is now ' + cap + ' (' + (cap - size()) + ' free place(s)). isFull = ' + isFull() + '.' +
            (state.type === 'circular'
              ? ' The ring was rebuilt in logical order, so FRONT reset to slot ' + state.front +
                ' and REAR to slot ' + state.rear + '.'
              : '') }
      ], 'Set capacity');
      toast('Capacity set to ' + cap + '.', 'ok');
      hist.log('CAPACITY ' + old + ' → ' + cap);
    }

    function clearQueue() {
      if (isEmpty()) { toast('Queue is already empty.', 'warn'); return; }
      confirmDlg('Clear all ' + size() + ' passenger(s) from the check-in queue? ' +
        'They will leave without being served. The served list is kept.').then(function (ok) {
        if (!ok) { hist.log('CLEAR queue cancelled by user.'); return; }
        var before = snapshot(0, state.front);
        var count = size();
        state.items = [];
        if (state.type === 'circular') buildBuffer(); else syncIndices();
        save();
        animate([
          { data: before, text: 'Clearing ' + count + ' passenger(s) from the queue…' },
          { data: snapshot(-1, -1), text: 'Queue cleared. isEmpty = true, FRONT and REAR reset.' }
        ], 'Clear queue');
        toast('Queue cleared (' + count + ' passenger(s) removed).', 'ok');
        hist.log('CLEAR queue removed ' + count + ' passenger(s).');
      });
    }

    function clearServed() {
      if (!state.served.length) { toast('Served list is already empty.', 'warn'); return; }
      confirmDlg('Clear the served list and reset the checked-in counter to 0?').then(function (ok) {
        if (!ok) return;
        state.served = [];
        state.servedCount = 0;
        save();
        animate([{ data: snapshot(isEmpty() ? -1 : 0, state.front),
          text: 'Served list cleared and the checked-in counter reset to 0. The waiting queue was not touched.' }],
          'Clear served list');
        toast('Served list cleared.', 'ok');
        hist.log('CLEAR served list; counter reset to 0.');
      });
    }

    function resetSample() {
      confirmDlg('Reset to the sample data? The queue, type, capacity and served list will be replaced ' +
        'with 5 sample passengers in a simple queue of capacity 8.').then(function (ok) {
        if (!ok) return;
        state = seedState();
        syncIndices();
        syncControls();
        nameIn.value = '';
        save();
        animate([{ data: snapshot(0, state.front),
          text: 'Sample data restored: 5 passengers in a simple FIFO queue (capacity 8), mixed classes — ' +
            'switch to Priority to watch First/Business move ahead, or Circular to see the ring buffer.' }],
          'Reset sample');
        toast('Sample data restored.', 'ok');
        hist.log('RESET to sample data (5 passengers, simple queue, capacity 8).');
      });
    }

    /* ---------------- layout ---------------- */
    var intro = card('Passenger Check-in System', 'Queues · FIFO at the check-in desk');
    intro.body.innerHTML =
      '<p>Passengers join the check-in line at the <strong>REAR</strong> and are served from the ' +
      '<strong>FRONT</strong> — a queue is <strong>FIFO (First In, First Out)</strong>, the fair way to run a desk. ' +
      'Switch the queue type to see how real airports bend the rule: a <strong>priority queue</strong> lets ' +
      'First and Business class jump ahead, a <strong>circular queue</strong> reuses freed slots in a ring buffer ' +
      'instead of shifting everyone forward, and a <strong>deque</strong> can insert or remove at both ends ' +
      '(handy for staff and urgent cases).</p>' +
      '<p class="muted">Try it: serve a few passengers, enqueue new ones of different classes, then switch types ' +
      'and watch the FRONT / REAR markers, indices and wrap-around.</p>';
    root.appendChild(intro.card);

    var setup = card('Queue setup', 'Type and capacity apply to the live line');
    var setupForm = el('div', 'form-grid', '');
    setupForm.appendChild(field('Queue type', typeSel));
    setupForm.appendChild(field('Capacity (1–20)', capIn));
    setup.body.appendChild(setupForm);
    var setupBtns = el('div', 'row wrap gap mt', '');
    setupBtns.appendChild(btn('Apply capacity', applyCapacity, ''));
    setupBtns.appendChild(btn('Reset sample data', resetSample, 'ghost'));
    setup.body.appendChild(setupBtns);
    setup.body.appendChild(el('div', 'muted mt',
      'Changing the type keeps the same passengers in line and re-organises them under the new rule. ' +
      'Capacity cannot shrink below the current size.'));
    typeSel.addEventListener('change', changeType);

    var addCard = card('Add a passenger', 'Enqueue joins the rear (or the priority position)');
    var addForm = el('div', 'form-grid', '');
    addForm.appendChild(field('Passenger name', nameIn));
    addForm.appendChild(field('Flight', flightSel));
    addForm.appendChild(field('Class / priority', prioritySel));
    addCard.body.appendChild(addForm);
    var addBtns = el('div', 'row wrap gap mt', '');
    addBtns.appendChild(btn('Enqueue passenger', enqueueFromForm, 'primary'));
    addBtns.appendChild(btn('Serve next passenger ✓', function () { dequeuePassenger(true); }, 'primary'));
    addCard.body.appendChild(addBtns);
    addCard.body.appendChild(el('div', 'muted mt',
      'In a priority queue the new passenger is inserted ahead of lower classes (First P1 → Business P2 → ' +
      'Economy P3) but behind everyone of the same class. "Serve next" dequeues the FRONT passenger, ' +
      'checks them in and adds them to the served list.'));

    var setupGrid = el('div', 'grid2', '');
    setupGrid.appendChild(setup.card);
    setupGrid.appendChild(addCard.card);
    root.appendChild(setupGrid);

    var vizCard = card('Queue visualization', 'FRONT is served next · REAR joined last');
    vizCard.body.appendChild(statsWrap);
    vizCard.body.appendChild(capacityBarWrap);
    vizCard.body.appendChild(viz);
    vizCard.body.appendChild(circularWrap);
    vizCard.body.appendChild(playerMount);
    root.appendChild(vizCard.card);

    var ops = card('Queue operations', 'Every operation animates step by step above');
    var opsBtns = el('div', 'row wrap gap', '');
    opsBtns.appendChild(btn('Dequeue (serve front)', function () { dequeuePassenger(false); }, ''));
    opsBtns.appendChild(btn('Front', function () { peekEnd(true); }, ''));
    opsBtns.appendChild(btn('Rear', function () { peekEnd(false); }, ''));
    opsBtns.appendChild(btn('Display', displayQueue, ''));
    opsBtns.appendChild(btn('Status', queueStatus, ''));
    opsBtns.appendChild(btn('Clear queue', clearQueue, 'danger'));
    ops.body.appendChild(opsBtns);
    ops.body.appendChild(el('div', 'muted mt',
      'Front / Rear peek without removing anyone. Enqueueing onto a full queue is overflow and serving an ' +
      'empty queue is underflow — both are explained with a toast, never a crash.'));

    var dequeCard = card('Deque operations', 'Only in Deque mode — both ends are open');
    var dequeBtns = el('div', 'row wrap gap', '');
    dequeBtns.appendChild(btn('Insert front', insertFrontFromForm, 'primary'));
    dequeBtns.appendChild(btn('Insert rear', enqueueFromForm, ''));
    dequeBtns.appendChild(btn('Delete front', function () { deleteEnd(true); }, ''));
    dequeBtns.appendChild(btn('Delete rear', function () { deleteEnd(false); }, ''));
    dequeCard.body.appendChild(dequeBtns);
    dequeCard.body.appendChild(el('div', 'muted mt',
      'Insert uses the passenger form above. Delete removes a passenger without checking them in ' +
      '(they left the line), so they are not added to the served list.'));

    var servedCard = card('Served passengers', 'Checked in at the desk');
    servedCard.body.appendChild(servedWrap);
    var servedBtns = el('div', 'row wrap gap mt', '');
    servedBtns.appendChild(btn('Clear served list', clearServed, 'ghost'));
    servedCard.body.appendChild(servedBtns);

    var opsGrid = el('div', 'grid2', '');
    opsGrid.appendChild(ops.card);
    opsGrid.appendChild(dequeCard.card);
    root.appendChild(opsGrid);
    root.appendChild(servedCard.card);

    hist.el.style.marginTop = '16px';
    root.appendChild(hist.el);

    var complexity = card('Complexity', 'n = number of passengers in the queue');
    complexity.body.appendChild(complexityTable([
      ['Enqueue — simple / circular / deque rear', 'O(1)', 'O(1)', 'O(1)', 'O(1)'],
      ['Enqueue — priority (find position + insert)', 'O(1)', 'O(n)', 'O(n)', 'O(1)'],
      ['Dequeue / serve next — circular', 'O(1)', 'O(1)', 'O(1)', 'O(1)'],
      ['Dequeue / serve next — simple (array shift)', 'O(n)', 'O(n)', 'O(n)', 'O(1)'],
      ['Deque insert/delete front (array shift)', 'O(n)', 'O(n)', 'O(n)', 'O(1)'],
      ['Deque insert/delete rear', 'O(1)', 'O(1)', 'O(1)', 'O(1)'],
      ['Front / Rear / Status', 'O(1)', 'O(1)', 'O(1)', 'O(1)'],
      ['Display (front → rear)', 'O(n)', 'O(n)', 'O(n)', 'O(1)'],
      ['Whole queue storage', '—', '—', '—', 'O(capacity)']
    ]));
    complexity.body.appendChild(el('div', 'muted mt',
      'A circular queue avoids the O(n) shift of a simple array queue: FRONT simply advances with ' +
      '(front + 1) % capacity. A linked-list deque would make front operations O(1) too.'));
    root.appendChild(complexity.card);

    root.appendChild(eduSection({
      definition: 'A queue is a linear data structure that follows FIFO — First In, First Out. ' +
        'Elements are added (enqueue) at the REAR and removed (dequeue) from the FRONT. ' +
        'Variants: a circular queue stores elements in a ring buffer whose indices wrap around; ' +
        'a priority queue serves the highest-priority element first; a deque (double-ended queue) ' +
        'allows insertion and deletion at both ends.',
      example: 'Airport example: five passengers wait for check-in. In a simple queue the first to arrive is ' +
        'served first. Switch to priority and the First-class passenger moves to the front, ahead of Business ' +
        'and Economy, while passengers of the same class keep their arrival order. In circular mode, serving ' +
        'passengers frees slots at the start of the ring and new arrivals wrap around into them.',
      how: 'How it works here: the logical line is kept front → rear. Simple and deque modes use an array ' +
        '(rear push is O(1), front removal shifts the rest). Circular mode keeps a fixed ring buffer with ' +
        'FRONT and REAR slot indices advanced modulo capacity, so enqueue and dequeue are both O(1). ' +
        'Priority mode scans for the correct insertion point by class rank (First=1, Business=2, Economy=3), ' +
        'which is O(n), then always dequeues the front.'
    }));

    /* ---------------- player + first draw ---------------- */
    player = new Player(playerMount, {
      render: function (step) { draw(step.data); }
    });
    syncControls();
    draw(snapshot(isEmpty() ? -1 : 0, state.front));
    hist.log('Queue ready: ' + esc(typeLabel(state.type)) + ', size ' + size() + ' / capacity ' +
      state.capacity + (isEmpty() ? '.' : ' — FRONT is ' + esc(passengerTitle(state.items[0])) + '.'));
  }
};
