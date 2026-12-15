window.Modules = window.Modules || {};

/* ============================================================
   STACKS — Booking Undo System
   A bounded stack of booking actions. Booking / cancelling a
   ticket PUSHES an action; Undo POPS the top action and truly
   reverses its effect on the flight's available seats (LIFO).
   ============================================================ */
Modules.stacks = {
  title: 'Stacks',
  subtitle: 'Booking Undo System',
  icon: '▤',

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

    function sampleFlights() {
      var src = (typeof SampleData !== 'undefined' && SampleData.flights &&
                 SampleData.flights.length) ? SampleData.flights : [
        { id: 'PK-301', airline: 'PIA', from: 'LHE', to: 'KHI', dep: '08:00', arr: '09:45', status: 'On time', seats: 42 },
        { id: 'PK-302', airline: 'PIA', from: 'KHI', to: 'ISB', dep: '11:30', arr: '13:25', status: 'On time', seats: 18 },
        { id: 'ER-501', airline: 'SereneAir', from: 'ISB', to: 'LHE', dep: '14:10', arr: '15:05', status: 'Boarding', seats: 9 },
        { id: 'PA-204', airline: 'Airblue', from: 'LHE', to: 'DXB', dep: '19:40', arr: '22:15', status: 'On time', seats: 64 }
      ];
      return src.slice(0, 6).map(function (f) {
        var seats = parseInt(f.seats, 10);
        if (isNaN(seats) || seats < 0) seats = 50;
        return {
          id: String(f.id || 'FL-000'), airline: String(f.airline || ''),
          from: String(f.from || ''), to: String(f.to || ''),
          dep: String(f.dep || ''), arr: String(f.arr || ''),
          status: String(f.status || ''), seats: seats, totalSeats: seats
        };
      });
    }

    function samplePassengerName(i, fallback) {
      var list = (typeof SampleData !== 'undefined' && SampleData.passengers) || [];
      var p = list[i];
      if (typeof p === 'string' && p.trim()) return p;
      if (p && typeof p.name === 'string' && p.name.trim()) return p.name;
      if (p && typeof p.fullName === 'string' && p.fullName.trim()) return p.fullName;
      return fallback;
    }

    /* Fresh state: local copy of flights + two seed bookings whose
       seats are really deducted, so Undo has something real to undo. */
    function seedState() {
      var flights = sampleFlights();
      var stack = [];
      var seeds = [
        { passenger: samplePassengerName(0, 'Ayesha Khan'), flightIdx: 0, seats: 2 },
        { passenger: samplePassengerName(1, 'Ali Raza'), flightIdx: Math.min(1, flights.length - 1), seats: 1 }
      ];
      seeds.forEach(function (s) {
        var f = flights[s.flightIdx];
        if (f && f.seats >= s.seats) {
          f.seats -= s.seats;
          stack.push({ type: 'BOOK', passenger: s.passenger, flightId: f.id, seats: s.seats, time: nowTime() });
        }
      });
      return { capacity: 8, stack: stack, flights: flights, lastUndo: '' };
    }

    function validState(s) {
      return s && Array.isArray(s.stack) && Array.isArray(s.flights) &&
             s.flights.length > 0 && parseInt(s.capacity, 10) >= 1;
    }

    var saved = storeGet('stack.state', null);
    var state = validState(saved) ? saved : seedState();
    state.capacity = Math.min(20, Math.max(1, parseInt(state.capacity, 10) || 8));
    if (!state.lastUndo) state.lastUndo = '';

    function save() { storeSet('stack.state', state); }
    function isEmpty() { return state.stack.length === 0; }
    function isFull() { return state.stack.length >= state.capacity; }
    function topIndex() { return state.stack.length - 1; }
    function flightById(id, arr) {
      var list = arr || state.flights;
      for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
      return null;
    }
    function actionTitle(a) {
      if (!a) return '(none)';
      if (a.type === 'BOOK') return 'BOOK — ' + a.passenger + ' · ' + a.flightId + ' · ' + a.seats + ' seat(s)';
      if (a.type === 'CANCEL') return 'CANCEL — ' + a.passenger + ' · ' + a.flightId + ' · ' + a.seats + ' seat(s)';
      return 'NOTE — ' + (a.text || '');
    }
    function snapshot(highlight, affectedFlightId) {
      return {
        capacity: state.capacity,
        stack: clone(state.stack),
        flights: clone(state.flights),
        lastUndo: state.lastUndo,
        highlight: (typeof highlight === 'number') ? highlight : -1,
        affectedFlightId: affectedFlightId || null
      };
    }

    /* ---------------- DOM scaffolding ---------------- */
    var hist = historyBox();
    var viz = el('div', 'viz', '');
    var statsWrap = el('div', 'row wrap gap mb', '');
    var seatsWrap = el('div', '', '');
    var playerMount = el('div', 'mt', '');
    var lastUndoEl = el('div', 'muted mt', '');
    var player = null;

    var nameIn = input('text', '', { placeholder: 'e.g. Ayesha Khan' });
    var seatsIn = input('number', 1, { min: 1, max: 20 });
    seatsIn.min = '1'; seatsIn.max = '20';
    var flightSel = select([], '');
    var customIn = input('text', '', { placeholder: 'e.g. Hold seats for group tour' });
    var capIn = input('number', state.capacity, { min: 1, max: 20 });
    capIn.min = '1'; capIn.max = '20';

    function refreshFlightOptions(flights) {
      var current = flightSel.value;
      flightSel.innerHTML = flights.map(function (f) {
        return '<option value="' + esc(f.id) + '">' + esc(f.id) + ' · ' +
          esc(f.from) + ' → ' + esc(f.to) + ' · ' + f.seats + ' seat(s) left</option>';
      }).join('');
      if (current && flightById(current, flights)) flightSel.value = current;
    }

    /* ---------------- drawing (used by Player steps too) ---------------- */
    function statHtml(label, value) {
      return '<div class="muted">' + esc(label) + '</div><strong>' + esc(value) + '</strong>';
    }

    function draw(snap) {
      var size = snap.stack.length;
      var top = size ? snap.stack[size - 1] : null;

      statsWrap.innerHTML = '';
      [
        ['Size', size + ' / ' + snap.capacity],
        ['Capacity', String(snap.capacity)],
        ['Top', top ? actionTitle(top) : '(empty)'],
        ['isEmpty', size === 0 ? 'true' : 'false'],
        ['isFull', size >= snap.capacity ? 'true' : 'false']
      ].forEach(function (pair) {
        statsWrap.appendChild(el('div', 'stat', statHtml(pair[0], pair[1])));
      });

      viz.innerHTML = '';
      viz.appendChild(el('div', 'legend mb',
        '<span class="pill">LIFO — Last In, First Out</span> ' +
        '<span class="pill">push / pop only at the TOP</span> ' +
        '<span class="pill">' + size + ' of ' + snap.capacity + ' slots used</span>'));
      if (size === 0) {
        viz.appendChild(emptyState('Stack is empty — book a ticket or push a custom action to begin.'));
      }

      var col = el('div', 'stack-col', '');
      for (var i = snap.capacity - 1; i >= 0; i--) {
        if (i < size) {
          var a = snap.stack[i];
          var badgeCls = a.type === 'BOOK' ? 'badge badge-ok'
                       : a.type === 'CANCEL' ? 'badge badge-warn' : 'badge badge-info';
          var tags = '';
          if (i === size - 1) tags += '<span class="tag">TOP</span> ';
          if (i === 0) tags += '<span class="tag">BOTTOM</span> ';
          var item = el('div', 'stack-item' + (i === snap.highlight ? ' hl' : ''),
            '<div class="row wrap gap">' + tags +
              '<span class="' + badgeCls + '">' + esc(a.type) + '</span>' +
              '<span class="muted">index ' + i + '</span></div>' +
            '<div><strong>' + esc(actionTitle(a)) + '</strong></div>' +
            '<div class="muted">' + esc(a.time || '') + '</div>');
          if (i === snap.highlight) item.style.outline = '3px solid #f59e0b';
          if (i === size - 1) item.style.fontWeight = '600';
          col.appendChild(item);
        } else {
          var empty = el('div', 'stack-item dim',
            '<span class="muted">empty slot ' + i + '</span>');
          empty.style.opacity = '0.45';
          col.appendChild(empty);
        }
      }
      viz.appendChild(col);
      viz.appendChild(el('div', 'muted mt',
        'The newest action sits on TOP and is undone first — exactly like a stack of boarding passes. ' +
        'Older actions underneath cannot be touched until everything above them is popped.'));

      /* seats table (flights affected by stack actions are highlighted) */
      var held = {};
      snap.stack.forEach(function (a) {
        if (a.type === 'BOOK') held[a.flightId] = (held[a.flightId] || 0) + a.seats;
        if (a.type === 'CANCEL') held[a.flightId] = (held[a.flightId] || 0) - a.seats;
      });
      var rows = snap.flights.map(function (f) {
        var badge = f.seats === 0 ? 'badge badge-err' : (f.seats <= 10 ? 'badge badge-warn' : 'badge badge-ok');
        var mark = (snap.affectedFlightId === f.id) ? ' style="outline:2px solid #f59e0b"' : '';
        return '<tr' + mark + '><td><strong>' + esc(f.id) + '</strong></td>' +
          '<td>' + esc(f.airline) + '</td>' +
          '<td>' + esc(f.from) + ' → ' + esc(f.to) + '</td>' +
          '<td>' + esc(f.dep) + '</td>' +
          '<td><span class="' + badge + '">' + f.seats + ' available</span></td>' +
          '<td>' + f.totalSeats + '</td>' +
          '<td>' + (held[f.id] || 0) + '</td>' +
          '<td>' + esc(f.status) + '</td></tr>';
      }).join('');
      seatsWrap.innerHTML =
        '<table class="table"><thead><tr><th>Flight</th><th>Airline</th><th>Route</th>' +
        '<th>Dep</th><th>Available seats</th><th>Total</th><th>Net held by stack</th><th>Status</th>' +
        '</tr></thead><tbody>' + rows + '</tbody></table>' +
        '<div class="muted mt">Seat counts live in a local copy of the flight data. Booking deducts seats, ' +
        'cancelling restores them, and Undo reverses the top action\'s real effect on this table.</div>';

      refreshFlightOptions(snap.flights);
      lastUndoEl.textContent = snap.lastUndo ? ('Last undone: ' + snap.lastUndo) : 'Nothing undone yet.';
    }

    function animate(steps, label) {
      if (player) player.load(steps, label);
      else draw(steps[steps.length - 1].data);
    }

    /* ---------------- overflow / underflow (explained, not errors) ---------------- */
    function overflow(what) {
      var msg = 'Stack overflow prevented: cannot ' + what + ' — size ' + state.stack.length +
        ' already equals capacity ' + state.capacity + '. Pop, undo or clear an action first, or raise the capacity.';
      animate([{ data: snapshot(topIndex(), null), text: msg }], 'Overflow');
      toast(msg, 'err');
      hist.log(esc(msg));
    }
    function underflow(what) {
      var msg = 'Stack underflow prevented: cannot ' + what + ' — the stack is empty (isEmpty = true). ' +
        'Book a ticket or push an action first.';
      animate([{ data: snapshot(-1, null), text: msg }], 'Underflow');
      toast(msg, 'warn');
      hist.log(esc(msg));
    }

    /* ---------------- booking operations ---------------- */
    function readBookingForm() {
      var name = String(nameIn.value || '').trim();
      var seats = parseInt(seatsIn.value, 10);
      var flight = flightById(flightSel.value);
      if (!name) { toast('Enter the passenger name first.', 'err'); return null; }
      if (isNaN(seats) || seats < 1 || seats > 20) {
        toast('Seats must be a whole number between 1 and 20.', 'err'); return null;
      }
      if (!flight) { toast('Choose a flight first.', 'err'); return null; }
      return { name: name, seats: seats, flight: flight };
    }

    function bookTicket() {
      var form = readBookingForm();
      if (!form) return;
      if (isFull()) { overflow('push a BOOK action'); return; }
      if (form.seats > form.flight.seats) {
        var msg = 'Only ' + form.flight.seats + ' seat(s) left on ' + form.flight.id +
          ' — cannot book ' + form.seats + '. Nothing was pushed.';
        toast(msg, 'err'); hist.log(esc(msg));
        animate([{ data: snapshot(topIndex(), form.flight.id), text: msg }], 'Book ticket');
        return;
      }
      var before = snapshot(topIndex(), form.flight.id);
      var seatsBefore = form.flight.seats;
      var action = { type: 'BOOK', passenger: form.name, flightId: form.flight.id, seats: form.seats, time: nowTime() };
      form.flight.seats -= form.seats;
      state.stack.push(action);
      save();
      animate([
        { data: before, text: 'Check isFull: size ' + before.stack.length + ' < capacity ' + state.capacity +
            ', and ' + form.flight.id + ' has ' + seatsBefore + ' seat(s) — booking is allowed.' },
        { data: snapshot(topIndex(), form.flight.id),
          text: 'PUSH ' + actionTitle(action) + '. Available seats on ' + form.flight.id + ': ' +
            seatsBefore + ' → ' + form.flight.seats + '. This action is now the TOP, so it will be undone first.' }
      ], 'Book ticket (push)');
      toast('Booked: ' + esc(actionTitle(action)), 'ok');
      hist.log('PUSH ' + esc(actionTitle(action)) + ' — seats ' + seatsBefore + ' → ' + form.flight.seats);
    }

    function cancelBooking() {
      var form = readBookingForm();
      if (!form) return;
      if (isFull()) { overflow('push a CANCEL action'); return; }
      var booked = form.flight.totalSeats - form.flight.seats;
      if (form.seats > booked) {
        var msg = 'Cannot cancel ' + form.seats + ' seat(s) on ' + form.flight.id + ': only ' + booked +
          ' seat(s) are currently booked, so available seats can never exceed the total of ' +
          form.flight.totalSeats + '. Nothing was pushed.';
        toast(msg, 'err'); hist.log(esc(msg));
        animate([{ data: snapshot(topIndex(), form.flight.id), text: msg }], 'Cancel booking');
        return;
      }
      var before = snapshot(topIndex(), form.flight.id);
      var seatsBefore = form.flight.seats;
      var action = { type: 'CANCEL', passenger: form.name, flightId: form.flight.id, seats: form.seats, time: nowTime() };
      form.flight.seats += form.seats;
      state.stack.push(action);
      save();
      animate([
        { data: before, text: 'Cancelling is also an action, so it is PUSHED onto the stack — that is what makes it undoable.' },
        { data: snapshot(topIndex(), form.flight.id),
          text: 'PUSH ' + actionTitle(action) + '. Available seats on ' + form.flight.id + ': ' +
            seatsBefore + ' → ' + form.flight.seats + ' (seats restored). Undoing this would take them away again.' }
      ], 'Cancel booking (push)');
      toast('Cancelled: ' + esc(actionTitle(action)), 'ok');
      hist.log('PUSH ' + esc(actionTitle(action)) + ' — seats ' + seatsBefore + ' → ' + form.flight.seats);
    }

    function undoLast() {
      if (isEmpty()) { underflow('undo'); return; }
      var action = state.stack[topIndex()];
      var before = snapshot(topIndex(), action.flightId || null);
      state.stack.pop();
      var effect = 'It was a note, so no seat counts changed.';
      var flight = action.flightId ? flightById(action.flightId) : null;
      if (flight && action.type === 'BOOK') {
        var b1 = flight.seats;
        flight.seats = Math.min(flight.totalSeats, flight.seats + action.seats);
        effect = 'Seats on ' + flight.id + ' restored: ' + b1 + ' → ' + flight.seats + '.';
      } else if (flight && action.type === 'CANCEL') {
        var b2 = flight.seats;
        flight.seats = Math.max(0, flight.seats - action.seats);
        effect = 'The cancellation was reversed — seats on ' + flight.id + ' taken again: ' + b2 + ' → ' + flight.seats + '.';
      }
      state.lastUndo = actionTitle(action) + ' — ' + effect;
      save();
      var nextTop = isEmpty() ? 'The stack is now empty.' :
        'New TOP: ' + actionTitle(state.stack[topIndex()]) + '.';
      animate([
        { data: before, text: 'Undo always pops the TOP (LIFO): ' + actionTitle(action) + '.' },
        { data: snapshot(topIndex(), action.flightId || null),
          text: 'Undone: ' + actionTitle(action) + '. ' + effect + ' ' + nextTop }
      ], 'Undo last action (pop)');
      toast('Undone: ' + esc(actionTitle(action)) + '. ' + esc(effect), 'ok');
      hist.log('UNDO (pop) ' + esc(actionTitle(action)) + ' — ' + esc(effect));
    }

    /* ---------------- generic stack operations ---------------- */
    function pushCustom() {
      var text = String(customIn.value || '').trim();
      if (!text) { toast('Type a custom action to push first.', 'err'); return; }
      if (isFull()) { overflow('push "' + text + '"'); return; }
      var before = snapshot(topIndex(), null);
      var action = { type: 'CUSTOM', text: text, time: nowTime() };
      state.stack.push(action);
      save();
      customIn.value = '';
      animate([
        { data: before, text: 'Check isFull: size ' + before.stack.length + ' < capacity ' + state.capacity + ' — push is allowed.' },
        { data: snapshot(topIndex(), null),
          text: 'PUSH at index ' + topIndex() + ': ' + actionTitle(action) + '. It becomes the new TOP.' }
      ], 'Push');
      toast('Pushed: ' + esc(text), 'ok');
      hist.log('PUSH ' + esc(actionTitle(action)));
    }

    function popTop() {
      if (isEmpty()) { underflow('pop'); return; }
      var action = state.stack[topIndex()];
      var before = snapshot(topIndex(), action.flightId || null);
      state.stack.pop();
      save();
      animate([
        { data: before, text: 'POP removes the TOP only: ' + actionTitle(action) + '.' },
        { data: snapshot(topIndex(), null),
          text: 'Popped and discarded: ' + actionTitle(action) + '. Seat counts were NOT changed — ' +
            'plain pop forgets the action; use "Undo last action" when you want its effect reversed too.' }
      ], 'Pop');
      toast('Popped: ' + esc(actionTitle(action)), 'ok');
      hist.log('POP ' + esc(actionTitle(action)) + ' (discarded, seats unchanged)');
    }

    function peekTop() {
      if (isEmpty()) { underflow('peek'); return; }
      var action = state.stack[topIndex()];
      animate([
        { data: snapshot(topIndex(), action.flightId || null),
          text: 'PEEK reads the TOP without removing it: ' + actionTitle(action) +
            ' (index ' + topIndex() + '). Size stays ' + state.stack.length + '.' }
      ], 'Peek');
      toast('Top: ' + esc(actionTitle(action)), 'ok');
      hist.log('PEEK → ' + esc(actionTitle(action)));
    }

    function checkEmpty() {
      var msg = 'isEmpty = ' + isEmpty() + ' (size ' + state.stack.length + ').';
      animate([{ data: snapshot(topIndex(), null), text: msg + ' A stack is empty exactly when its size is 0.' }], 'isEmpty');
      toast(msg, isEmpty() ? 'warn' : 'ok');
      hist.log(esc(msg));
    }

    function checkFull() {
      var msg = 'isFull = ' + isFull() + ' (size ' + state.stack.length + ' of capacity ' + state.capacity + ').';
      animate([{ data: snapshot(topIndex(), null),
        text: msg + ' A bounded stack is full when size equals capacity; pushing then would overflow.' }], 'isFull');
      toast(msg, isFull() ? 'warn' : 'ok');
      hist.log(esc(msg));
    }

    function displayStack() {
      if (isEmpty()) {
        animate([{ data: snapshot(-1, null), text: 'Display: the stack is empty, there is nothing to show.' }], 'Display');
        toast('Stack is empty — nothing to display.', 'warn');
        hist.log('DISPLAY → (empty)');
        return;
      }
      var steps = [];
      for (var i = topIndex(); i >= 0; i--) {
        steps.push({
          data: snapshot(i, state.stack[i].flightId || null),
          text: 'Display ' + (topIndex() - i + 1) + ' of ' + state.stack.length + ' (top → bottom): index ' +
            i + ' — ' + actionTitle(state.stack[i]) + (i === topIndex() ? '  ← TOP' : '')
        });
      }
      animate(steps, 'Display (top → bottom)');
      hist.log('DISPLAY top → bottom: ' + state.stack.slice().reverse().map(function (a) {
        return esc(actionTitle(a));
      }).join('  |  '));
      toast('Displaying ' + state.stack.length + ' action(s), top to bottom.', 'ok');
    }

    function clearStack() {
      if (isEmpty()) { toast('Stack is already empty.', 'warn'); return; }
      confirmDlg('Clear all ' + state.stack.length + ' action(s) from the stack? ' +
        'Seat counts stay exactly as they are, but the undo history will be lost.').then(function (ok) {
        if (!ok) { hist.log('CLEAR cancelled by user.'); return; }
        var before = snapshot(topIndex(), null);
        var count = state.stack.length;
        state.stack = [];
        save();
        animate([
          { data: before, text: 'Clearing ' + count + ' action(s)…' },
          { data: snapshot(-1, null), text: 'Stack cleared. isEmpty = true. Seat counts were left untouched.' }
        ], 'Clear');
        toast('Stack cleared (' + count + ' action(s) removed).', 'ok');
        hist.log('CLEAR removed ' + count + ' action(s); seats unchanged.');
      });
    }

    function applyCapacity() {
      var cap = parseInt(capIn.value, 10);
      if (isNaN(cap) || cap < 1 || cap > 20) {
        toast('Capacity must be a whole number between 1 and 20.', 'err'); return;
      }
      if (cap < state.stack.length) {
        var msg = 'Capacity ' + cap + ' is smaller than the current size ' + state.stack.length +
          ' — pop, undo or clear actions first. Capacity unchanged.';
        toast(msg, 'err'); hist.log(esc(msg));
        animate([{ data: snapshot(topIndex(), null), text: msg }], 'Set capacity');
        capIn.value = state.capacity;
        return;
      }
      var before = snapshot(topIndex(), null);
      var old = state.capacity;
      state.capacity = cap;
      save();
      animate([
        { data: before, text: 'Resizing the bounded stack: capacity ' + old + ' → ' + cap + '.' },
        { data: snapshot(topIndex(), null),
          text: 'Capacity is now ' + cap + ' (' + (cap - state.stack.length) + ' empty slot(s)). ' +
            'isFull = ' + isFull() + '.' }
      ], 'Set capacity');
      toast('Capacity set to ' + cap + '.', 'ok');
      hist.log('CAPACITY ' + old + ' → ' + cap);
    }

    function resetSample() {
      confirmDlg('Reset to the sample data? Current stack, seat counts and undo history will be replaced.').then(function (ok) {
        if (!ok) return;
        state = seedState();
        capIn.value = state.capacity;
        nameIn.value = ''; seatsIn.value = 1; customIn.value = '';
        save();
        animate([{ data: snapshot(topIndex(), null),
          text: 'Sample data restored: capacity ' + state.capacity + ', ' + state.stack.length +
            ' seed booking(s) on the stack with their seats already deducted. Try Undo to reverse the top one.' }],
          'Reset sample');
        toast('Sample data restored.', 'ok');
        hist.log('RESET to sample data.');
      });
    }

    /* ---------------- layout ---------------- */
    var intro = card('Booking Undo System', 'Stacks · LIFO at the ticket counter');
    intro.body.innerHTML =
      '<p>Every booking and cancellation at the airport ticket counter is <strong>pushed</strong> onto a ' +
      'bounded stack of actions. Because a stack is <strong>LIFO (Last In, First Out)</strong>, pressing ' +
      '<strong>Undo</strong> pops the most recent action and truly reverses it — booked seats go back to the ' +
      'flight, cancelled seats are taken again. Older actions stay buried until everything above them is undone, ' +
      'which is exactly how real undo systems (editors, browsers, booking desks) behave.</p>' +
      '<p class="muted">Try it: book a ticket, cancel a booking, push a custom note — then undo step by step ' +
      'and watch the seat table. Fill the stack to see overflow handled, and empty it to see underflow.</p>';
    root.appendChild(intro.card);

    var booking = card('Book / cancel a ticket', 'Each action is pushed onto the stack');
    var bookingForm = el('div', 'form-grid', '');
    bookingForm.appendChild(field('Passenger name', nameIn));
    bookingForm.appendChild(field('Flight', flightSel));
    bookingForm.appendChild(field('Seats', seatsIn));
    booking.body.appendChild(bookingForm);
    var bookingBtns = el('div', 'row wrap gap mt', '');
    bookingBtns.appendChild(btn('Book ticket (push BOOK)', bookTicket, 'primary'));
    bookingBtns.appendChild(btn('Cancel booking (push CANCEL)', cancelBooking, ''));
    bookingBtns.appendChild(btn('Undo last action (pop + reverse)', undoLast, 'primary'));
    booking.body.appendChild(bookingBtns);
    booking.body.appendChild(lastUndoEl);
    booking.body.appendChild(el('div', 'muted mt',
      'Cancel uses the same passenger / flight / seats fields and restores those seats. ' +
      'Undo pops the TOP action and reverses its real effect on the seat table below.'));

    var vizCard = card('Stack visualization', 'TOP is highlighted · dim slots are free capacity');
    vizCard.body.appendChild(statsWrap);
    vizCard.body.appendChild(viz);
    vizCard.body.appendChild(playerMount);

    var topGrid = el('div', 'grid2', '');
    topGrid.appendChild(booking.card);
    topGrid.appendChild(vizCard.card);
    root.appendChild(topGrid);

    var ops = card('Stack operations', 'Bounded stack · capacity ' + state.capacity + ' by default');
    var capRow = el('div', 'row wrap gap', '');
    capRow.appendChild(field('Capacity (1–20)', capIn));
    capRow.appendChild(btn('Apply capacity', applyCapacity, ''));
    capRow.appendChild(btn('Reset sample data', resetSample, 'ghost'));
    ops.body.appendChild(capRow);
    var customRow = el('div', 'form-grid mt', '');
    customRow.appendChild(field('Custom action text', customIn));
    ops.body.appendChild(customRow);
    var opsBtns = el('div', 'row wrap gap mt', '');
    opsBtns.appendChild(btn('Push custom action', pushCustom, 'primary'));
    opsBtns.appendChild(btn('Pop (discard top)', popTop, ''));
    opsBtns.appendChild(btn('Peek', peekTop, ''));
    opsBtns.appendChild(btn('isEmpty', checkEmpty, ''));
    opsBtns.appendChild(btn('isFull', checkFull, ''));
    opsBtns.appendChild(btn('Display', displayStack, ''));
    opsBtns.appendChild(btn('Clear stack', clearStack, 'danger'));
    ops.body.appendChild(opsBtns);
    ops.body.appendChild(el('div', 'muted mt',
      'Pop discards the top action without touching seats; Undo (above) pops AND reverses it. ' +
      'Pushing onto a full stack is overflow, popping an empty one is underflow — both are explained, never crashes.'));

    var seatsCard = card('Flight seats', 'Local copy — booking, cancelling and undo change these numbers');
    seatsCard.body.appendChild(seatsWrap);

    var midGrid = el('div', 'grid2', '');
    midGrid.appendChild(ops.card);
    midGrid.appendChild(seatsCard.card);
    root.appendChild(midGrid);

    hist.el.style.marginTop = '16px';
    root.appendChild(hist.el);

    var complexity = card('Complexity', 'n = number of actions on the stack');
    complexity.body.appendChild(complexityTable([
      ['Push (book / cancel / custom)', 'O(1)', 'O(1)', 'O(1)', 'O(1)'],
      ['Pop', 'O(1)', 'O(1)', 'O(1)', 'O(1)'],
      ['Undo (pop + reverse seats)', 'O(1)', 'O(1)', 'O(1)', 'O(1)'],
      ['Peek', 'O(1)', 'O(1)', 'O(1)', 'O(1)'],
      ['isEmpty / isFull', 'O(1)', 'O(1)', 'O(1)', 'O(1)'],
      ['Display (top → bottom)', 'O(n)', 'O(n)', 'O(n)', 'O(1)'],
      ['Clear', 'O(1)', 'O(n)', 'O(n)', 'O(1)'],
      ['Whole stack storage', '—', '—', '—', 'O(capacity)']
    ]));
    root.appendChild(complexity.card);

    root.appendChild(eduSection({
      definition: 'A stack is a linear data structure that follows LIFO — Last In, First Out. ' +
        'Elements are added (push) and removed (pop) only at one end, called the TOP. ' +
        'A bounded stack also has a fixed capacity: pushing when full is overflow, popping when empty is underflow.',
      example: 'Airport example: Ayesha books 2 seats on PK-301 (push BOOK), then Ali books 1 seat (push BOOK). ' +
        'Undo pops Ali\'s booking first and returns his seat; undoing again pops Ayesha\'s. ' +
        'You can never undo Ayesha\'s older booking before Ali\'s newer one — that is LIFO.',
      how: 'How it works here: the stack is an array whose last element is the TOP. Push appends, pop removes ' +
        'the last element, peek reads it, and isEmpty / isFull compare the size with 0 and the capacity. ' +
        'Each booking action also stores the flight and seat count, so Undo can reverse the exact seat change. ' +
        'All core operations touch only the top, so they run in O(1) time.'
    }));

    /* ---------------- player + first draw ---------------- */
    player = new Player(playerMount, {
      render: function (step) { draw(step.data); }
    });
    draw(snapshot(topIndex(), null));
    hist.log('Stack ready: size ' + state.stack.length + ' / capacity ' + state.capacity +
      (isEmpty() ? '.' : ' — TOP is ' + esc(actionTitle(state.stack[topIndex()])) + '.'));
  }
};
