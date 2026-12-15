/* Arrays module — Flight Record Management (Smart Airport DSA) */
window.Modules = window.Modules || {};

Modules.arrays = {
  title: 'Arrays',
  subtitle: 'Flight Record Management',
  icon: '▦',

  render(root) {
    'use strict';

    /* ---------- data helpers ---------- */
    const DEFAULT_STATUSES = ['Scheduled', 'Boarding', 'Departed', 'Delayed', 'Arrived', 'Cancelled'];
    const FALLBACK_FLIGHTS = [
      { id: 'PK-301', airline: 'PIA', from: 'LHE', to: 'KHI', dep: '08:00', arr: '10:05', status: 'Scheduled', seats: 142 },
      { id: 'PK-302', airline: 'PIA', from: 'KHI', to: 'ISB', dep: '09:30', arr: '11:25', status: 'Boarding', seats: 98 },
      { id: 'ER-501', airline: 'Serene Air', from: 'ISB', to: 'DXB', dep: '11:15', arr: '13:40', status: 'Scheduled', seats: 176 },
      { id: 'PA-204', airline: 'Airblue', from: 'LHE', to: 'ISB', dep: '12:45', arr: '13:50', status: 'Delayed', seats: 64 },
      { id: 'FZ-337', airline: 'flydubai', from: 'KHI', to: 'DXB', dep: '14:20', arr: '15:35', status: 'Scheduled', seats: 189 },
      { id: 'PK-789', airline: 'PIA', from: 'ISB', to: 'LHR', dep: '16:00', arr: '20:10', status: 'Scheduled', seats: 221 },
      { id: 'ER-882', airline: 'Serene Air', from: 'LHE', to: 'JED', dep: '18:30', arr: '22:05', status: 'Boarding', seats: 154 },
      { id: 'PA-110', airline: 'Airblue', from: 'KHI', to: 'LHE', dep: '20:15', arr: '22:10', status: 'Scheduled', seats: 87 }
    ];

    function clone(x) { return JSON.parse(JSON.stringify(x)); }

    function normalizeFlight(f, i) {
      f = f || {};
      return {
        id: String(f.id || ('FL-' + (101 + i))).trim(),
        airline: String(f.airline || 'Unknown Air').trim(),
        from: String(f.from || 'LHE').trim().toUpperCase(),
        to: String(f.to || 'KHI').trim().toUpperCase(),
        dep: String(f.dep || '08:00').trim(),
        arr: String(f.arr || '10:00').trim(),
        status: String(f.status || 'Scheduled').trim(),
        seats: Number.isFinite(Number(f.seats)) ? Math.round(Number(f.seats)) : 0
      };
    }

    function sampleFlights() {
      const src = (typeof SampleData !== 'undefined' && Array.isArray(SampleData.flights) && SampleData.flights.length)
        ? SampleData.flights : FALLBACK_FLIGHTS;
      return clone(src).map(normalizeFlight);
    }

    function loadFlights() {
      const saved = Store.get('arrays.flights', null);
      if (Array.isArray(saved)) return saved.map(normalizeFlight);
      return sampleFlights();
    }

    /* ---------- state ---------- */
    let flights = loadFlights();
    let selectedIndex = -1;
    let numeric = flights.map(function (f) { return f.seats; });
    let numericSource = 'seats of the flights above';
    let lastSortName = '';

    const hist = historyBox();

    function persist() { Store.set('arrays.flights', flights); }
    function syncNumericFromSeats() {
      numeric = flights.map(function (f) { return f.seats; });
      numericSource = 'seats of the flights above';
    }

    /* ---------- layout ---------- */
    root.innerHTML = '';

    const intro = card('Arrays — Flight Record Management',
      'Contiguous memory, index-based access, and the searches & sorts every airport system relies on');
    intro.body.innerHTML =
      '<p>An <strong>array</strong> stores elements of the same type in one contiguous block of memory. ' +
      'Because every element has the same size, the address of element <code>i</code> is computed directly ' +
      '(<code>base + i × element size</code>), so access by index is <strong>O(1)</strong>. The trade-off: ' +
      'inserting or deleting in the middle forces every following element to shift.</p>' +
      '<p><strong>Airport use case:</strong> the day\'s flight records are kept in an array so staff can jump ' +
      'straight to a record by its slot number, scan for a flight ID, or sort flights by available seats ' +
      'before opening check-in counters. Click any memory cell below to inspect that record.</p>';
    const introBar = el('div', 'toolbar');
    const statsEl = el('span', 'muted');
    introBar.appendChild(statsEl);
    introBar.appendChild(btn('Reset to Sample Flights', resetToSample, 'ghost'));
    intro.body.appendChild(introBar);
    root.appendChild(intro.card);

    /* visualization card */
    const vizCard = card('Flight Array in Memory', 'Each cell = one flight record · index shown on top · click a cell to select it');
    const flightViz = el('div', 'viz');
    vizCard.body.appendChild(flightViz);
    const vizBar = el('div', 'toolbar mt');
    vizBar.appendChild(btn('▶ Traverse Array', traverseFlights, 'primary'));
    vizBar.appendChild(btn('Show Current Array', function () { renderFlightCells(); toast('Showing the current flight array.'); }, 'ghost'));
    vizBar.appendChild(el('span', 'muted', 'Traversal visits index 0 → n−1, one cell per step.'));
    vizCard.body.appendChild(vizBar);
    const flightPlayerMount = el('div', 'mt');
    vizCard.body.appendChild(flightPlayerMount);
    const detailEl = el('div', 'mt');
    vizCard.body.appendChild(detailEl);
    root.appendChild(vizCard.card);

    /* CRUD card */
    const crud = card('Create · Insert · Update · Delete',
      'Add a full flight record, insert at a position, edit the selected record, or rebuild the array from seat numbers');
    const statusOptions = DEFAULT_STATUSES.concat(
      flights.map(function (f) { return f.status; }).filter(function (s) { return DEFAULT_STATUSES.indexOf(s) === -1; })
    ).map(function (s) { return { v: s, t: s }; });

    const inId = input('text', '', { placeholder: 'e.g. PK-301' });
    const inAirline = input('text', '', { placeholder: 'e.g. PIA' });
    const inFrom = input('text', '', { placeholder: 'LHE', maxlength: '5' });
    const inTo = input('text', '', { placeholder: 'KHI', maxlength: '5' });
    const inDep = input('text', '', { placeholder: '08:00 (HH:MM)' });
    const inArr = input('text', '', { placeholder: '10:05 (HH:MM)' });
    const inStatus = select(statusOptions, 'Scheduled');
    const inSeats = input('number', '', { placeholder: 'e.g. 142', min: '0', max: '999', step: '1' });
    const inPos = input('number', '', { placeholder: '0 = beginning', min: '0', step: '1' });

    const formGrid = el('div', 'form-grid');
    formGrid.appendChild(field('Flight ID', inId));
    formGrid.appendChild(field('Airline', inAirline));
    formGrid.appendChild(field('From (code)', inFrom));
    formGrid.appendChild(field('To (code)', inTo));
    formGrid.appendChild(field('Departure', inDep));
    formGrid.appendChild(field('Arrival', inArr));
    formGrid.appendChild(field('Status', inStatus));
    formGrid.appendChild(field('Seats available', inSeats));
    formGrid.appendChild(field('Insert position (0-based)', inPos));
    crud.body.appendChild(formGrid);

    const crudBar = el('div', 'toolbar mt wrap');
    crudBar.appendChild(btn('Add Flight at End', function () { addFlight(false); }, 'primary'));
    crudBar.appendChild(btn('Insert at Position', function () { addFlight(true); }, ''));
    crudBar.appendChild(btn('Clear Form', clearForm, 'ghost'));
    crud.body.appendChild(crudBar);

    const updSeats = input('number', '', { placeholder: 'New seats', min: '0', max: '999', step: '1' });
    const updStatus = select(statusOptions, 'Scheduled');
    const updGrid = el('div', 'form-grid mt');
    updGrid.appendChild(field('Update selected: seats', updSeats));
    updGrid.appendChild(field('Update selected: status', updStatus));
    crud.body.appendChild(updGrid);
    const updBar = el('div', 'toolbar mt wrap');
    updBar.appendChild(btn('Update Selected Flight', updateSelected, 'primary'));
    updBar.appendChild(btn('Delete Selected', deleteSelected, 'danger'));
    crud.body.appendChild(updBar);

    const inDelete = input('text', '', { placeholder: 'Index (0-based) or flight ID, e.g. 2 or PK-301' });
    const delGrid = el('div', 'form-grid mt');
    delGrid.appendChild(field('Delete by index / flight ID', inDelete));
    crud.body.appendChild(delGrid);
    const delBar = el('div', 'toolbar mt');
    delBar.appendChild(btn('Delete by Index / ID', deleteByTarget, 'danger'));
    crud.body.appendChild(delBar);

    const inCustomSeats = input('text', '', { placeholder: 'e.g. 120, 45, 200, 87, 154' });
    const custGrid = el('div', 'form-grid mt');
    custGrid.appendChild(field('Create new array from seat numbers (comma-separated)', inCustomSeats));
    crud.body.appendChild(custGrid);
    const custBar = el('div', 'toolbar mt wrap');
    custBar.appendChild(btn('Create Array from Seats', createFromSeats, ''));
    custBar.appendChild(el('span', 'muted', 'Builds synthetic flight records (FL-101, FL-102, …) with these seat counts. Replaces the current array.'));
    crud.body.appendChild(custBar);
    root.appendChild(crud.card);

    /* algorithm lab card */
    const algo = card('Search & Sort Lab',
      'Algorithms run for real on a numeric array — by default the seat counts of the flights above');
    const numericLabel = el('p', 'muted');
    algo.body.appendChild(numericLabel);
    const numericViz = el('div', 'viz');
    algo.body.appendChild(numericViz);

    const inCustomNums = input('text', '', { placeholder: 'e.g. 64, 25, 12, 22, 11, 90' });
    const numGrid = el('div', 'form-grid mt');
    numGrid.appendChild(field('Custom numeric array (comma-separated, max 24 values)', inCustomNums));
    algo.body.appendChild(numGrid);
    const numBar = el('div', 'toolbar mt wrap');
    numBar.appendChild(btn('Use Custom Numbers', useCustomNumbers, 'primary'));
    numBar.appendChild(btn('Restore Seats Array', restoreSeatsArray, 'ghost'));
    numBar.appendChild(btn('Show Current Numeric Array', function () { renderNumeric(); toast('Showing the current numeric array.'); }, 'ghost'));
    algo.body.appendChild(numBar);

    const inTarget = input('number', '', { placeholder: 'e.g. 142', step: 'any' });
    const inSearchId = input('text', '', { placeholder: 'e.g. PK-301' });
    const searchGrid = el('div', 'form-grid mt');
    searchGrid.appendChild(field('Search value (seats / number)', inTarget));
    searchGrid.appendChild(field('Or search flight ID (linear, on flight cells)', inSearchId));
    algo.body.appendChild(searchGrid);
    const searchBar = el('div', 'toolbar mt wrap');
    searchBar.appendChild(btn('Linear Search (value)', function () { runSearch('linear'); }, 'primary'));
    searchBar.appendChild(btn('Binary Search (value)', function () { runSearch('binary'); }, ''));
    searchBar.appendChild(btn('Linear Search by Flight ID', searchByFlightId, ''));
    algo.body.appendChild(searchBar);
    algo.body.appendChild(el('p', 'muted mt',
      'Binary search needs sorted data, so it first sorts a <em>copy</em> of the numeric array (the original order is untouched) and then halves the search range each step.'));

    const sortBar = el('div', 'toolbar mt wrap');
    sortBar.appendChild(el('strong', '', 'Sorts: '));
    sortBar.appendChild(btn('Bubble Sort', function () { runSort('bubble'); }, ''));
    sortBar.appendChild(btn('Selection Sort', function () { runSort('selection'); }, ''));
    sortBar.appendChild(btn('Insertion Sort', function () { runSort('insertion'); }, ''));
    sortBar.appendChild(btn('Merge Sort', function () { runSort('merge'); }, ''));
    sortBar.appendChild(btn('Quick Sort', function () { runSort('quick'); }, ''));
    algo.body.appendChild(sortBar);
    const applyBar = el('div', 'toolbar mt wrap');
    applyBar.appendChild(btn('Apply Sorted Order to Flights (by seats ↑)', applySortedToFlights, 'ghost'));
    applyBar.appendChild(el('span', 'muted', 'Reorders the flight records themselves by ascending seats.'));
    algo.body.appendChild(applyBar);

    const numericPlayerMount = el('div', 'mt');
    algo.body.appendChild(numericPlayerMount);
    root.appendChild(algo.card);

    /* complexity + history + edu */
    const cx = card('Complexity Analysis', 'Time & space growth as the number of flights (n) increases');
    cx.body.appendChild(complexityTable([
      ['Access by index', 'O(1)', 'O(1)', 'O(1)', 'O(1)'],
      ['Linear search', 'O(1)', 'O(n)', 'O(n)', 'O(1)'],
      ['Binary search (sorted)', 'O(1)', 'O(log n)', 'O(log n)', 'O(1)'],
      ['Insert at end', 'O(1)', 'O(1) amortized', 'O(n) resize', 'O(1)'],
      ['Insert at position', 'O(1)', 'O(n)', 'O(n)', 'O(1)'],
      ['Delete at position', 'O(1)', 'O(n)', 'O(n)', 'O(1)'],
      ['Bubble sort', 'O(n)', 'O(n²)', 'O(n²)', 'O(1)'],
      ['Selection sort', 'O(n²)', 'O(n²)', 'O(n²)', 'O(1)'],
      ['Insertion sort', 'O(n)', 'O(n²)', 'O(n²)', 'O(1)'],
      ['Merge sort', 'O(n log n)', 'O(n log n)', 'O(n log n)', 'O(n)'],
      ['Quick sort', 'O(n log n)', 'O(n log n)', 'O(n²)', 'O(log n)']
    ]));
    root.appendChild(cx.card);

    const histCard = card('Operation History', 'Every operation you run is logged here');
    histCard.body.appendChild(hist.el);
    root.appendChild(histCard.card);

    root.appendChild(eduSection({
      definition: 'An array is a fixed-size, ordered collection of same-type elements stored contiguously in memory. Each element is reached through its index (starting at 0), and the index maps directly to a memory address.',
      example: 'If flights[0] is PK-301 with 142 seats and flights[2] is ER-501, then flights[2].seats is read instantly without looking at flights[0] or flights[1] — that is O(1) random access. But inserting a new flight at index 1 pushes every later flight one slot to the right.',
      how: 'Use an array when you need fast access by position and mostly append at the end (flight boards, seat maps, daily schedules). Prefer a linked list when insertions/deletions in the middle are frequent, and keep the array sorted if you want O(log n) binary search instead of an O(n) scan.'
    }));

    /* ---------- players ---------- */
    const flightPlayer = new Player(flightPlayerMount, {
      render(step) {
        const d = step.data || {};
        drawFlightCells(d.flights || flights, d);
      }
    });
    const numericPlayer = new Player(numericPlayerMount, {
      render(step) {
        const d = step.data || {};
        drawNumericCells(d.arr || numeric, d);
      }
    });

    /* ---------- rendering ---------- */
    function statusBadge(status) {
      const s = String(status).toLowerCase();
      let cls = 'badge badge-info';
      if (s === 'boarding' || s === 'arrived' || s === 'departed') cls = 'badge badge-ok';
      else if (s === 'delayed') cls = 'badge badge-warn';
      else if (s === 'cancelled') cls = 'badge badge-err';
      return '<span class="' + cls + '">' + esc(status) + '</span>';
    }

    function drawFlightCells(list, opts) {
      opts = opts || {};
      flightViz.innerHTML = '';
      if (!list.length) {
        flightViz.appendChild(emptyState('The flight array is empty. Add a flight below, create one from seat numbers, or reset to sample data.'));
        return;
      }
      const cells = el('div', 'cells');
      list.forEach(function (f, i) {
        let cls = 'cell';
        if (opts.found === i) cls += ' found';
        else if (opts.swap && opts.swap.indexOf(i) !== -1) cls += ' swap';
        else if (opts.hl && opts.hl.indexOf(i) !== -1) cls += ' hl';
        else if (opts.selectable && i === selectedIndex) cls += ' hl';
        if (opts.dim && opts.dim.indexOf(i) !== -1) cls += ' dim';
        const cell = el('div', cls);
        cell.style.cursor = opts.selectable ? 'pointer' : 'default';
        cell.title = f.id + ' · ' + f.from + ' → ' + f.to + ' · ' + f.seats + ' seats';
        cell.innerHTML =
          '<div class="muted">[' + i + ']</div>' +
          '<strong>' + esc(f.id) + '</strong>' +
          '<div>' + esc(f.from) + ' → ' + esc(f.to) + '</div>' +
          '<div class="muted">' + esc(f.seats) + ' seats</div>';
        if (opts.selectable) {
          cell.addEventListener('click', function () { selectFlight(i); });
        }
        cells.appendChild(cell);
      });
      flightViz.appendChild(cells);
    }

    function renderFlightCells() { drawFlightCells(flights, { selectable: true }); }

    function drawNumericCells(arr, opts) {
      opts = opts || {};
      numericViz.innerHTML = '';
      if (!arr.length) {
        numericViz.appendChild(emptyState('The numeric array is empty. Add flights, restore the seats array, or enter custom numbers.'));
        return;
      }
      const cells = el('div', 'cells');
      arr.forEach(function (v, i) {
        let cls = 'cell';
        if (opts.found === i) cls += ' found';
        else if (opts.swap && opts.swap.indexOf(i) !== -1) cls += ' swap';
        else if (opts.hl && opts.hl.indexOf(i) !== -1) cls += ' hl';
        if (opts.dim && opts.dim.indexOf(i) !== -1) cls += ' dim';
        const cell = el('div', cls);
        cell.innerHTML = '<div class="muted">[' + i + ']</div><strong>' + esc(v) + '</strong>';
        cells.appendChild(cell);
      });
      numericViz.appendChild(cells);
    }

    function renderNumeric() {
      numericLabel.innerHTML = 'Working numeric array: <strong>' + esc(numericSource) + '</strong> · ' +
        numeric.length + ' value(s). Sorts animate on these cells and leave the array sorted; binary search sorts a copy.';
      drawNumericCells(numeric, {});
    }

    function renderStats() {
      const totalSeats = flights.reduce(function (s, f) { return s + f.seats; }, 0);
      statsEl.textContent = flights.length + ' flight(s) · ' + totalSeats + ' total seats · ' +
        (selectedIndex >= 0 && flights[selectedIndex]
          ? 'selected [' + selectedIndex + '] ' + flights[selectedIndex].id
          : 'no flight selected');
    }

    function renderDetail() {
      detailEl.innerHTML = '';
      if (selectedIndex < 0 || !flights[selectedIndex]) {
        detailEl.appendChild(el('p', 'muted', flights.length
          ? 'No flight selected — click a memory cell above to see the full record.'
          : 'No records to display.'));
        return;
      }
      const f = flights[selectedIndex];
      const head = el('div', 'row wrap gap');
      head.innerHTML = '<strong>Record at index [' + selectedIndex + '] — ' + esc(f.id) + '</strong> ' + statusBadge(f.status);
      detailEl.appendChild(head);
      const table = el('table', 'table mt');
      table.innerHTML =
        '<tr><th>Field</th><th>Value</th><th>Field</th><th>Value</th></tr>' +
        '<tr><td>Flight ID</td><td>' + esc(f.id) + '</td><td>Airline</td><td>' + esc(f.airline) + '</td></tr>' +
        '<tr><td>Route</td><td>' + esc(f.from) + ' → ' + esc(f.to) + '</td><td>Seats available</td><td>' + esc(f.seats) + '</td></tr>' +
        '<tr><td>Departure</td><td>' + esc(f.dep) + '</td><td>Arrival</td><td>' + esc(f.arr) + '</td></tr>' +
        '<tr><td>Status</td><td>' + esc(f.status) + '</td><td>Memory slot</td><td>base + ' + selectedIndex + ' × record size</td></tr>';
      detailEl.appendChild(table);
    }

    function renderAll() {
      if (selectedIndex >= flights.length) selectedIndex = -1;
      renderFlightCells();
      renderDetail();
      renderStats();
      renderNumeric();
    }

    function selectFlight(i) {
      selectedIndex = i;
      const f = flights[i];
      if (!f) return;
      inId.value = f.id; inAirline.value = f.airline; inFrom.value = f.from; inTo.value = f.to;
      inDep.value = f.dep; inArr.value = f.arr; inStatus.value = f.status; inSeats.value = f.seats;
      inPos.value = i;
      updSeats.value = f.seats; updStatus.value = f.status;
      inDelete.value = String(i);
      renderFlightCells(); renderDetail(); renderStats();
      hist.log('Selected flights[' + i + '] = ' + f.id + ' (' + f.from + ' → ' + f.to + ', ' + f.seats + ' seats) — O(1) index access.');
    }

    function clearForm() {
      [inId, inAirline, inFrom, inTo, inDep, inArr, inSeats, inPos].forEach(function (n) { n.value = ''; });
      inStatus.value = 'Scheduled';
      toast('Form cleared.');
    }

    /* ---------- validation ---------- */
    function validTime(t) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(t); }

    function readFlightForm() {
      const f = {
        id: inId.value.trim(),
        airline: inAirline.value.trim(),
        from: inFrom.value.trim().toUpperCase(),
        to: inTo.value.trim().toUpperCase(),
        dep: inDep.value.trim(),
        arr: inArr.value.trim(),
        status: inStatus.value,
        seats: Number(inSeats.value)
      };
      if (!f.id) { toast('Flight ID is required.', 'err'); return null; }
      if (!f.airline) { toast('Airline is required.', 'err'); return null; }
      if (!/^[A-Z0-9]{2,5}$/.test(f.from) || !/^[A-Z0-9]{2,5}$/.test(f.to)) {
        toast('From/To must be airport codes of 2–5 letters/digits (e.g. LHE, KHI).', 'err'); return null;
      }
      if (f.from === f.to) { toast('Departure and destination airports must differ.', 'err'); return null; }
      if (!validTime(f.dep) || !validTime(f.arr)) {
        toast('Departure/arrival must be valid 24-hour times in HH:MM format.', 'err'); return null;
      }
      if (inSeats.value.trim() === '' || !Number.isInteger(f.seats) || f.seats < 0 || f.seats > 999) {
        toast('Seats must be a whole number between 0 and 999.', 'err'); return null;
      }
      const dup = flights.some(function (x) { return x.id.toLowerCase() === f.id.toLowerCase(); });
      if (dup) { toast('Flight ID "' + f.id + '" already exists in the array.', 'err'); return null; }
      return f;
    }

    function parseNumbers(str, opts) {
      opts = opts || {};
      const parts = String(str).split(',').map(function (s) { return s.trim(); }).filter(function (s) { return s !== ''; });
      if (!parts.length) return null;
      if (opts.maxCount && parts.length > opts.maxCount) return null;
      const nums = parts.map(Number);
      for (let i = 0; i < nums.length; i++) {
        if (!Number.isFinite(nums[i])) return null;
        if (opts.integer && !Number.isInteger(nums[i])) return null;
        if (opts.min !== undefined && nums[i] < opts.min) return null;
        if (opts.max !== undefined && nums[i] > opts.max) return null;
      }
      return nums;
    }

    /* ---------- CRUD operations ---------- */
    function afterMutation(msg, logMsg) {
      persist();
      syncNumericFromSeats();
      renderAll();
      if (logMsg) hist.log(logMsg);
      if (msg) toast(msg, 'ok');
    }

    function addFlight(atPosition) {
      const f = readFlightForm();
      if (!f) return;
      let pos = flights.length;
      if (atPosition) {
        if (inPos.value.trim() === '' || !Number.isInteger(Number(inPos.value))) {
          toast('Enter a whole-number insert position (0 to ' + flights.length + ').', 'err'); return;
        }
        pos = Number(inPos.value);
        if (pos < 0 || pos > flights.length) {
          toast('Position must be between 0 and ' + flights.length + ' (array length).', 'err'); return;
        }
      }
      const shifted = flights.length - pos;
      flights.splice(pos, 0, f);
      selectedIndex = pos;
      afterMutation(
        'Flight ' + f.id + ' inserted at index ' + pos + '.',
        'Insert ' + f.id + ' at index ' + pos + ' — shifted ' + shifted + ' record(s) right. ' +
        (shifted === 0 ? 'Append at end: O(1).' : 'Middle insert: O(n).')
      );
      selectFlightQuiet(pos);
    }

    function selectFlightQuiet(i) {
      selectedIndex = i;
      const f = flights[i];
      if (f) { updSeats.value = f.seats; updStatus.value = f.status; inDelete.value = String(i); }
      renderFlightCells(); renderDetail(); renderStats();
    }

    async function createFromSeats() {
      const seats = parseNumbers(inCustomSeats.value, { integer: true, min: 0, max: 999, maxCount: 50 });
      if (!seats) {
        toast('Enter comma-separated whole seat numbers (0–999, max 50), e.g. 120, 45, 200.', 'err'); return;
      }
      if (flights.length) {
        const ok = await confirmDlg('Replace the current ' + flights.length + ' flight record(s) with a new array of ' + seats.length + ' synthetic flights?');
        if (!ok) { toast('Create cancelled.', 'warn'); return; }
      }
      const dests = ['KHI', 'ISB', 'DXB', 'LHR', 'JED', 'DOH', 'AUH', 'IST'];
      flights = seats.map(function (s, i) {
        const hour = 6 + (i % 16);
        const dep = (hour < 10 ? '0' : '') + hour + ':00';
        const arrH = (hour + 2) % 24;
        const arr = (arrH < 10 ? '0' : '') + arrH + ':30';
        return {
          id: 'FL-' + (101 + i), airline: 'Custom Air', from: 'LHE',
          to: dests[i % dests.length], dep: dep, arr: arr, status: 'Scheduled', seats: s
        };
      });
      selectedIndex = flights.length ? 0 : -1;
      afterMutation('New array created with ' + flights.length + ' flight(s).',
        'Created array from seat list [' + seats.join(', ') + '] — ' + seats.length + ' records allocated contiguously.');
      if (selectedIndex >= 0) selectFlightQuiet(0);
    }

    function updateSelected() {
      if (selectedIndex < 0 || !flights[selectedIndex]) {
        toast('Select a flight cell first, then update its seats/status.', 'err'); return;
      }
      const seats = Number(updSeats.value);
      if (updSeats.value.trim() === '' || !Number.isInteger(seats) || seats < 0 || seats > 999) {
        toast('Seats must be a whole number between 0 and 999.', 'err'); return;
      }
      const f = flights[selectedIndex];
      const old = f.seats + ' seats / ' + f.status;
      f.seats = seats;
      f.status = updStatus.value;
      inSeats.value = seats; inStatus.value = f.status;
      afterMutation('Flight ' + f.id + ' updated.',
        'Updated flights[' + selectedIndex + '] ' + f.id + ': ' + old + ' → ' + f.seats + ' seats / ' + f.status + ' — O(1) write by index.');
      selectFlightQuiet(selectedIndex);
    }

    async function deleteAt(idx, via) {
      const f = flights[idx];
      if (!f) return;
      const ok = await confirmDlg('Delete flight ' + f.id + ' (' + f.from + ' → ' + f.to + ') at index ' + idx + '? Later records will shift left.');
      if (!ok) { toast('Delete cancelled.', 'warn'); return; }
      flights.splice(idx, 1);
      const shifted = flights.length - idx;
      selectedIndex = flights.length ? Math.min(idx, flights.length - 1) : -1;
      afterMutation('Flight ' + f.id + ' deleted.',
        'Deleted ' + f.id + ' at index ' + idx + ' (' + via + ') — shifted ' + shifted + ' record(s) left. O(n) delete.');
      if (selectedIndex >= 0) selectFlightQuiet(selectedIndex);
    }

    function deleteSelected() {
      if (selectedIndex < 0 || !flights[selectedIndex]) {
        toast('Select a flight cell first, then delete it.', 'err'); return;
      }
      deleteAt(selectedIndex, 'selected cell');
    }

    function deleteByTarget() {
      const raw = inDelete.value.trim();
      if (!raw) { toast('Enter an index or a flight ID to delete.', 'err'); return; }
      if (!flights.length) { toast('The array is empty — nothing to delete.', 'err'); return; }
      let idx = flights.findIndex(function (f) { return f.id.toLowerCase() === raw.toLowerCase(); });
      if (idx === -1 && /^-?\d+$/.test(raw)) {
        const n = Number(raw);
        if (n >= 0 && n < flights.length) idx = n;
        else { toast('Index ' + n + ' is out of bounds (valid: 0–' + (flights.length - 1) + ').', 'err'); return; }
      }
      if (idx === -1) { toast('No flight with ID "' + raw + '" exists in the array.', 'err'); return; }
      deleteAt(idx, 'index/ID input');
    }

    async function resetToSample() {
      const ok = await confirmDlg('Reset the flight array to the sample data? Your current records will be replaced.');
      if (!ok) { toast('Reset cancelled.', 'warn'); return; }
      flights = sampleFlights();
      selectedIndex = flights.length ? 0 : -1;
      afterMutation('Sample flights restored.',
        'Reset to sample data — ' + flights.length + ' flight records reloaded.');
      if (selectedIndex >= 0) selectFlightQuiet(0);
    }

    /* ---------- traversal & flight-ID search (Player) ---------- */
    function traverseFlights() {
      if (!flights.length) { toast('Nothing to traverse — the array is empty.', 'err'); return; }
      const snap = clone(flights);
      const steps = snap.map(function (f, i) {
        return {
          data: { flights: snap, hl: [i], dim: snap.map(function (_, j) { return j; }).filter(function (j) { return j < i; }) },
          text: 'Visit index ' + i + ': ' + f.id + ' (' + f.airline + ') ' + f.from + ' → ' + f.to +
            ', departs ' + f.dep + ', ' + f.seats + ' seats, status ' + f.status + '.',
          comparisons: i + 1, swaps: 0
        };
      });
      steps.push({
        data: { flights: snap, hl: snap.map(function (_, j) { return j; }) },
        text: 'Traversal complete — all ' + snap.length + ' records visited exactly once. Total work O(n).',
        comparisons: snap.length, swaps: 0
      });
      flightPlayer.load(steps, 'Array traversal');
      hist.log('Traversed flight array — ' + snap.length + ' records visited in index order. O(n).');
    }

    function searchByFlightId() {
      const target = inSearchId.value.trim();
      if (!target) { toast('Enter a flight ID to search for, e.g. PK-301.', 'err'); return; }
      if (!flights.length) { toast('The array is empty — nothing to search.', 'err'); return; }
      const snap = clone(flights);
      const steps = [];
      let found = -1;
      for (let i = 0; i < snap.length; i++) {
        const match = snap[i].id.toLowerCase() === target.toLowerCase();
        steps.push({
          data: { flights: snap, hl: match ? [] : [i], found: match ? i : -1,
                  dim: snap.map(function (_, j) { return j; }).filter(function (j) { return j < i; }) },
          text: 'Compare flights[' + i + '].id = "' + snap[i].id + '" with "' + target + '"' +
            (match ? ' — match found at index ' + i + '!' : ' — no match, move to the next cell.'),
          comparisons: i + 1, swaps: 0
        });
        if (match) { found = i; break; }
      }
      if (found === -1) {
        steps.push({
          data: { flights: snap, dim: snap.map(function (_, j) { return j; }) },
          text: 'Reached the end of the array — flight "' + target + '" is not present. Worst case O(n).',
          comparisons: snap.length, swaps: 0
        });
      }
      flightPlayer.load(steps, 'Linear search by flight ID');
      if (found !== -1) selectFlightQuiet(found);
      hist.log('Linear search for flight "' + target + '" — ' +
        (found !== -1 ? 'found at index ' + found + ' after ' + (found + 1) + ' comparison(s).'
                      : 'not found after ' + snap.length + ' comparison(s).'));
    }

    /* ---------- numeric array controls ---------- */
    function useCustomNumbers() {
      const nums = parseNumbers(inCustomNums.value, { maxCount: 24 });
      if (!nums) {
        toast('Enter comma-separated numbers (max 24), e.g. 64, 25, 12, 22, 11.', 'err'); return;
      }
      numeric = nums;
      numericSource = 'custom numbers you entered';
      lastSortName = '';
      renderNumeric();
      hist.log('Numeric array replaced with custom values [' + nums.join(', ') + '].');
      toast('Custom numeric array loaded (' + nums.length + ' values).', 'ok');
    }

    function restoreSeatsArray() {
      syncNumericFromSeats();
      lastSortName = '';
      renderNumeric();
      hist.log('Numeric array restored from flight seats [' + numeric.join(', ') + '].');
      toast('Seats array restored.', 'ok');
    }

    async function applySortedToFlights() {
      if (flights.length < 2) { toast('Need at least two flights to reorder.', 'err'); return; }
      const ok = await confirmDlg('Reorder the ' + flights.length + ' flight records by ascending seats? This changes the array order.');
      if (!ok) { toast('Apply cancelled.', 'warn'); return; }
      flights = flights
        .map(function (f, i) { return { f: f, i: i }; })
        .sort(function (a, b) { return (a.f.seats - b.f.seats) || (a.i - b.i); })
        .map(function (x) { return x.f; });
      selectedIndex = 0;
      afterMutation('Flights sorted by seats (ascending).',
        'Applied sorted order to flight records — now ordered by seats ↑: ' +
        flights.map(function (f) { return f.id + '(' + f.seats + ')'; }).join(', ') + '.');
      selectFlightQuiet(0);
    }

    /* ---------- search algorithms (real execution → steps) ---------- */
    function readTarget() {
      if (inTarget.value.trim() === '' || !Number.isFinite(Number(inTarget.value))) {
        toast('Enter a numeric search value first.', 'err');
        return null;
      }
      return Number(inTarget.value);
    }

    function runSearch(kind) {
      if (!numeric.length) { toast('The numeric array is empty.', 'err'); return; }
      const target = readTarget();
      if (target === null) return;
      const result = kind === 'linear' ? linearSearchSteps(numeric, target) : binarySearchSteps(numeric, target);
      numericPlayer.load(result.steps, kind === 'linear' ? 'Linear search' : 'Binary search');
      hist.log((kind === 'linear' ? 'Linear' : 'Binary') + ' search for ' + target + ' in [' + numeric.join(', ') + '] — ' +
        (result.found !== -1 ? 'found at index ' + result.found : 'not found') +
        ' after ' + result.comparisons + ' comparison(s).');
    }

    function linearSearchSteps(arr, target) {
      const a = arr.slice();
      const steps = [{
        data: { arr: a.slice() },
        text: 'Linear search for ' + target + ': start at index 0 and check each value in order. No sorting needed.',
        comparisons: 0, swaps: 0
      }];
      let comparisons = 0, found = -1;
      for (let i = 0; i < a.length; i++) {
        comparisons++;
        const match = a[i] === target;
        steps.push({
          data: { arr: a.slice(), hl: match ? [] : [i], found: match ? i : -1,
                  dim: a.map(function (_, j) { return j; }).filter(function (j) { return j < i; }) },
          text: 'Compare a[' + i + '] = ' + a[i] + ' with ' + target + (match ? ' — match! Found at index ' + i + '.' : ' — not equal, continue.'),
          comparisons: comparisons, swaps: 0
        });
        if (match) { found = i; break; }
      }
      if (found === -1) {
        steps.push({
          data: { arr: a.slice(), dim: a.map(function (_, j) { return j; }) },
          text: 'End of array reached — ' + target + ' is not present. Every element was checked: O(n) worst case.',
          comparisons: comparisons, swaps: 0
        });
      }
      return { steps: steps, found: found, comparisons: comparisons };
    }

    function binarySearchSteps(arr, target) {
      const sorted = arr.slice().sort(function (x, y) { return x - y; });
      const steps = [
        {
          data: { arr: arr.slice() },
          text: 'Binary search for ' + target + ' requires sorted data. Original array: [' + arr.join(', ') + '].',
          comparisons: 0, swaps: 0
        },
        {
          data: { arr: sorted.slice() },
          text: 'Sorted copy created: [' + sorted.join(', ') + ']. The original array order is left untouched; searching happens on this copy.',
          comparisons: 0, swaps: 0
        }
      ];
      let lo = 0, hi = sorted.length - 1, comparisons = 0, found = -1;
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        comparisons++;
        const dim = sorted.map(function (_, j) { return j; }).filter(function (j) { return j < lo || j > hi; });
        if (sorted[mid] === target) {
          found = mid;
          steps.push({
            data: { arr: sorted.slice(), found: mid, dim: dim },
            text: 'Range [' + lo + '…' + hi + '], mid = ' + mid + ': a[' + mid + '] = ' + sorted[mid] + ' equals ' + target + ' — found!',
            comparisons: comparisons, swaps: 0
          });
          break;
        } else if (sorted[mid] < target) {
          steps.push({
            data: { arr: sorted.slice(), hl: [mid], dim: dim },
            text: 'Range [' + lo + '…' + hi + '], mid = ' + mid + ': a[' + mid + '] = ' + sorted[mid] + ' < ' + target +
              ', so discard the left half. New range [' + (mid + 1) + '…' + hi + '].',
            comparisons: comparisons, swaps: 0
          });
          lo = mid + 1;
        } else {
          steps.push({
            data: { arr: sorted.slice(), hl: [mid], dim: dim },
            text: 'Range [' + lo + '…' + hi + '], mid = ' + mid + ': a[' + mid + '] = ' + sorted[mid] + ' > ' + target +
              ', so discard the right half. New range [' + lo + '…' + (mid - 1) + '].',
            comparisons: comparisons, swaps: 0
          });
          hi = mid - 1;
        }
      }
      if (found === -1) {
        steps.push({
          data: { arr: sorted.slice(), dim: sorted.map(function (_, j) { return j; }) },
          text: 'Search range is empty (low > high) — ' + target + ' is not in the array. Only ' + comparisons +
            ' comparison(s) needed because the range halved each step: O(log n).',
          comparisons: comparisons, swaps: 0
        });
      }
      return { steps: steps, found: found, comparisons: comparisons };
    }

    /* ---------- sorting algorithms (real execution → steps) ---------- */
    function runSort(kind) {
      if (!numeric.length) { toast('The numeric array is empty.', 'err'); return; }
      const names = { bubble: 'Bubble sort', selection: 'Selection sort', insertion: 'Insertion sort', merge: 'Merge sort', quick: 'Quick sort' };
      const builders = { bubble: bubbleSteps, selection: selectionSteps, insertion: insertionSteps, merge: mergeSteps, quick: quickSteps };
      const result = builders[kind](numeric);
      numericPlayer.load(result.steps, names[kind]);
      numeric = result.sorted.slice();
      numericSource = numericSource.replace(/ \(sorted by [^)]*\)$/, '') +
        ' (sorted by ' + names[kind].toLowerCase() + ')';
      lastSortName = names[kind];
      numericLabel.innerHTML = 'Working numeric array: <strong>' + esc(numericSource) + '</strong> · ' + numeric.length +
        ' value(s). Press play to watch the sort; use “Show Current Numeric Array” for the final sorted state.';
      hist.log(names[kind] + ' on ' + result.original.length + ' value(s) [' + result.original.join(', ') + '] → [' +
        result.sorted.join(', ') + '] — ' + result.comparisons + ' comparison(s), ' + result.swaps + ' swap(s)/move(s).');
    }

    function sortIntro(name, a, blurb) {
      return {
        data: { arr: a.slice() },
        text: name + ' on [' + a.join(', ') + ']. ' + blurb,
        comparisons: 0, swaps: 0
      };
    }
    function sortDone(name, a, comparisons, swaps) {
      return {
        data: { arr: a.slice(), hl: a.map(function (_, j) { return j; }) },
        text: name + ' complete — array is sorted ascending: [' + a.join(', ') + ']. Total: ' +
          comparisons + ' comparison(s), ' + swaps + ' swap(s)/move(s).',
        comparisons: comparisons, swaps: swaps
      };
    }

    function bubbleSteps(input) {
      const a = input.slice(), steps = [sortIntro('Bubble sort', a, 'Repeatedly compare neighbours and swap them if out of order; the largest value bubbles to the end each pass.')];
      let comparisons = 0, swaps = 0;
      for (let end = a.length - 1; end > 0; end--) {
        let swappedInPass = false;
        for (let i = 0; i < end; i++) {
          comparisons++;
          if (a[i] > a[i + 1]) {
            const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; swaps++; swappedInPass = true;
            steps.push({
              data: { arr: a.slice(), swap: [i, i + 1] },
              text: 'a[' + i + '] > a[' + (i + 1) + '] — swap neighbours. Array: [' + a.join(', ') + '].',
              comparisons: comparisons, swaps: swaps
            });
          } else {
            steps.push({
              data: { arr: a.slice(), hl: [i, i + 1] },
              text: 'Compare a[' + i + '] = ' + a[i] + ' with a[' + (i + 1) + '] = ' + a[i + 1] + ' — already in order, no swap.',
              comparisons: comparisons, swaps: swaps
            });
          }
        }
        steps.push({
          data: { arr: a.slice(), found: end },
          text: 'Pass finished — ' + a[end] + ' is now locked into its final position at index ' + end + '.',
          comparisons: comparisons, swaps: swaps
        });
        if (!swappedInPass) {
          steps.push({
            data: { arr: a.slice(), hl: a.map(function (_, j) { return j; }) },
            text: 'No swaps in this pass — the array was already sorted, so bubble sort stops early (best case O(n)).',
            comparisons: comparisons, swaps: swaps
          });
          break;
        }
      }
      steps.push(sortDone('Bubble sort', a, comparisons, swaps));
      return { steps: steps, sorted: a, original: input.slice(), comparisons: comparisons, swaps: swaps };
    }

    function selectionSteps(input) {
      const a = input.slice(), steps = [sortIntro('Selection sort', a, 'Each pass scans the unsorted part for the minimum and swaps it into place.')];
      let comparisons = 0, swaps = 0;
      for (let i = 0; i < a.length - 1; i++) {
        let min = i;
        steps.push({
          data: { arr: a.slice(), hl: [i], dim: a.map(function (_, j) { return j; }).filter(function (j) { return j < i; }) },
          text: 'Pass ' + (i + 1) + ': assume a[' + i + '] = ' + a[i] + ' is the minimum of the unsorted part; scan the rest to check.',
          comparisons: comparisons, swaps: swaps
        });
        for (let j = i + 1; j < a.length; j++) {
          comparisons++;
          if (a[j] < a[min]) {
            min = j;
            steps.push({
              data: { arr: a.slice(), hl: [j], dim: a.map(function (_, k) { return k; }).filter(function (k) { return k < i; }) },
              text: 'a[' + j + '] = ' + a[j] + ' is smaller — new minimum candidate at index ' + j + '.',
              comparisons: comparisons, swaps: swaps
            });
          }
        }
        if (min !== i) {
          const t = a[i]; a[i] = a[min]; a[min] = t; swaps++;
          steps.push({
            data: { arr: a.slice(), swap: [i, min] },
            text: 'Swap minimum ' + a[i] + ' into index ' + i + '. Sorted prefix grows: [' + a.slice(0, i + 1).join(', ') + '].',
            comparisons: comparisons, swaps: swaps
          });
        } else {
          steps.push({
            data: { arr: a.slice(), found: i },
            text: a[i] + ' was already the minimum — it stays at index ' + i + ', no swap needed.',
            comparisons: comparisons, swaps: swaps
          });
        }
      }
      steps.push(sortDone('Selection sort', a, comparisons, swaps));
      return { steps: steps, sorted: a, original: input.slice(), comparisons: comparisons, swaps: swaps };
    }

    function insertionSteps(input) {
      const a = input.slice(), steps = [sortIntro('Insertion sort', a, 'Grow a sorted prefix one element at a time, shifting larger elements right to make room.')];
      let comparisons = 0, swaps = 0;
      for (let i = 1; i < a.length; i++) {
        const key = a[i];
        let j = i - 1;
        steps.push({
          data: { arr: a.slice(), hl: [i] },
          text: 'Take key = a[' + i + '] = ' + key + ' and insert it into the sorted prefix [' + a.slice(0, i).join(', ') + '].',
          comparisons: comparisons, swaps: swaps
        });
        while (j >= 0) {
          comparisons++;
          if (a[j] > key) {
            a[j + 1] = a[j]; swaps++;
            steps.push({
              data: { arr: a.slice(), swap: [j, j + 1] },
              text: 'a[' + j + '] = ' + a[j] + ' > ' + key + ' — shift it one slot right.',
              comparisons: comparisons, swaps: swaps
            });
            j--;
          } else {
            steps.push({
              data: { arr: a.slice(), hl: [j] },
              text: 'a[' + j + '] = ' + a[j] + ' ≤ ' + key + ' — the key belongs just after index ' + j + '.',
              comparisons: comparisons, swaps: swaps
            });
            break;
          }
        }
        a[j + 1] = key;
        steps.push({
          data: { arr: a.slice(), found: j + 1 },
          text: 'Place key ' + key + ' at index ' + (j + 1) + '. Sorted prefix: [' + a.slice(0, i + 1).join(', ') + '].',
          comparisons: comparisons, swaps: swaps
        });
      }
      steps.push(sortDone('Insertion sort', a, comparisons, swaps));
      return { steps: steps, sorted: a, original: input.slice(), comparisons: comparisons, swaps: swaps };
    }

    function mergeSteps(input) {
      const a = input.slice(), steps = [sortIntro('Merge sort', a, 'Divide the array in half, sort each half recursively, then merge the halves in order. Moves are counted as swaps.')];
      let comparisons = 0, swaps = 0;

      function merge(lo, mid, hi) {
        const left = a.slice(lo, mid + 1), right = a.slice(mid + 1, hi + 1);
        steps.push({
          data: { arr: a.slice(), hl: a.map(function (_, j) { return j; }).filter(function (j) { return j >= lo && j <= hi; }) },
          text: 'Merge [' + left.join(', ') + '] with [' + right.join(', ') + '] into positions ' + lo + '…' + hi + '.',
          comparisons: comparisons, swaps: swaps
        });
        let i = 0, j = 0, k = lo;
        while (i < left.length && j < right.length) {
          comparisons++;
          if (left[i] <= right[j]) {
            a[k] = left[i];
            steps.push({
              data: { arr: a.slice(), swap: [k] },
              text: 'Compare ' + left[i] + ' vs ' + right[j] + ' — take ' + left[i] + ' from the left half into index ' + k + '.',
              comparisons: comparisons, swaps: ++swaps
            });
            i++;
          } else {
            a[k] = right[j];
            steps.push({
              data: { arr: a.slice(), swap: [k] },
              text: 'Compare ' + left[i] + ' vs ' + right[j] + ' — take ' + right[j] + ' from the right half into index ' + k + '.',
              comparisons: comparisons, swaps: ++swaps
            });
            j++;
          }
          k++;
        }
        while (i < left.length) {
          a[k] = left[i];
          steps.push({
            data: { arr: a.slice(), swap: [k] },
            text: 'Right half exhausted — copy remaining ' + left[i] + ' into index ' + k + '.',
            comparisons: comparisons, swaps: ++swaps
          });
          i++; k++;
        }
        while (j < right.length) {
          a[k] = right[j];
          steps.push({
            data: { arr: a.slice(), swap: [k] },
            text: 'Left half exhausted — copy remaining ' + right[j] + ' into index ' + k + '.',
            comparisons: comparisons, swaps: ++swaps
          });
          j++; k++;
        }
        steps.push({
          data: { arr: a.slice(), found: lo, hl: a.map(function (_, x) { return x; }).filter(function (x) { return x > lo && x <= hi; }) },
          text: 'Merged segment [' + a.slice(lo, hi + 1).join(', ') + '] is sorted. Array now: [' + a.join(', ') + '].',
          comparisons: comparisons, swaps: swaps
        });
      }

      function sort(lo, hi) {
        if (lo >= hi) return;
        const mid = Math.floor((lo + hi) / 2);
        steps.push({
          data: { arr: a.slice(), hl: a.map(function (_, j) { return j; }).filter(function (j) { return j >= lo && j <= hi; }) },
          text: 'Divide [' + a.slice(lo, hi + 1).join(', ') + '] into [' + a.slice(lo, mid + 1).join(', ') +
            '] and [' + a.slice(mid + 1, hi + 1).join(', ') + '].',
          comparisons: comparisons, swaps: swaps
        });
        sort(lo, mid);
        sort(mid + 1, hi);
        merge(lo, mid, hi);
      }

      sort(0, a.length - 1);
      steps.push(sortDone('Merge sort', a, comparisons, swaps));
      return { steps: steps, sorted: a, original: input.slice(), comparisons: comparisons, swaps: swaps };
    }

    function quickSteps(input) {
      const a = input.slice(), steps = [sortIntro('Quick sort', a, 'Pick a pivot (last element), partition smaller values to its left and larger to its right, then recurse on both sides.')];
      let comparisons = 0, swaps = 0;

      function swapIdx(x, y, why) {
        const t = a[x]; a[x] = a[y]; a[y] = t; swaps++;
        steps.push({
          data: { arr: a.slice(), swap: [x, y] },
          text: why + ' Swap a[' + x + '] ↔ a[' + y + ']. Array: [' + a.join(', ') + '].',
          comparisons: comparisons, swaps: swaps
        });
      }

      function partition(lo, hi) {
        const pivot = a[hi];
        steps.push({
          data: { arr: a.slice(), hl: [hi], dim: a.map(function (_, j) { return j; }).filter(function (j) { return j < lo || j > hi; }) },
          text: 'Partition [' + a.slice(lo, hi + 1).join(', ') + '] around pivot = a[' + hi + '] = ' + pivot + '.',
          comparisons: comparisons, swaps: swaps
        });
        let i = lo - 1;
        for (let j = lo; j < hi; j++) {
          comparisons++;
          if (a[j] <= pivot) {
            i++;
            if (i !== j) swapIdx(i, j, 'a[' + j + '] = ' + a[j] + ' ≤ pivot ' + pivot + ', so it belongs on the left side.');
            else steps.push({
              data: { arr: a.slice(), hl: [j] },
              text: 'a[' + j + '] = ' + a[j] + ' ≤ pivot ' + pivot + ' — already on the left side, no swap.',
              comparisons: comparisons, swaps: swaps
            });
          } else {
            steps.push({
              data: { arr: a.slice(), hl: [j] },
              text: 'a[' + j + '] = ' + a[j] + ' > pivot ' + pivot + ' — leave it on the right side.',
              comparisons: comparisons, swaps: swaps
            });
          }
        }
        if (i + 1 !== hi) swapIdx(i + 1, hi, 'Place the pivot between the two sides.');
        steps.push({
          data: { arr: a.slice(), found: i + 1 },
          text: 'Pivot ' + pivot + ' is now in its final position at index ' + (i + 1) +
            '. Left side [' + a.slice(lo, i + 1).join(', ') + '] ≤ pivot ≤ right side [' + a.slice(i + 2, hi + 1).join(', ') + '].',
          comparisons: comparisons, swaps: swaps
        });
        return i + 1;
      }

      function sort(lo, hi) {
        if (lo >= hi) return;
        const p = partition(lo, hi);
        sort(lo, p - 1);
        sort(p + 1, hi);
      }

      sort(0, a.length - 1);
      steps.push(sortDone('Quick sort', a, comparisons, swaps));
      return { steps: steps, sorted: a, original: input.slice(), comparisons: comparisons, swaps: swaps };
    }

    /* ---------- initial render ---------- */
    renderAll();
    if (flights.length) selectFlightQuiet(0);
    hist.log('Arrays module loaded — ' + flights.length + ' flight record(s); numeric array = seats [' + numeric.join(', ') + '].');
  }
};
