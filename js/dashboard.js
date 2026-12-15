/* Dashboard: stats, flight board, charts, activity */
window.Modules = window.Modules || {};
Modules.dashboard = {
  title: 'Dashboard', subtitle: 'Airport Operations Control Center', icon: '✈',
  render(root, ctx) {
    const flights = SampleData.flights, bookings = SampleData.bookings, pax = SampleData.passengers;
    const count = s => flights.filter(f => f.status === s).length;
    const stats = [
      ['✈', flights.length, 'Total Flights'],
      ['🕐', count('Scheduled') + count('On Time'), 'Scheduled / On Time'],
      ['⚠', count('Delayed'), 'Delayed Flights'],
      ['✕', count('Cancelled'), 'Cancelled Flights'],
      ['👥', pax.length * 37, 'Total Passengers (today)'],
      ['💺', flights.reduce((a, f) => a + f.seats, 0), 'Available Seats'],
      ['🎫', bookings.filter(b => b.status !== 'Waitlisted').length, 'Active Bookings'],
      ['🗺', SampleData.routes.length + ' routes · ' + SampleData.airports.length + ' airports', 'Route Network']
    ];
    const sg = el('div', 'stat-grid');
    stats.forEach(([ico, num, lbl]) => {
      sg.appendChild(el('div', 'stat',
        '<span class="ico">' + ico + '</span><div class="num">' + esc(num) + '</div><div class="lbl">' + esc(lbl) + '</div>'));
    });
    root.appendChild(sg);

    /* Flight status board */
    const board = card('Live Flight Status Board', 'Departures · updates from sample operations data');
    const bt = el('table', 'table board');
    bt.innerHTML = '<thead><tr><th>Flight</th><th>Airline</th><th>Route</th><th>Dep</th><th>Arr</th><th>Seats</th><th>Status</th></tr></thead>';
    const bb = el('tbody');
    flights.forEach(f => {
      bb.appendChild(el('tr', '', '<td>' + esc(f.id) + '</td><td>' + esc(f.airline) + '</td><td>' +
        esc(f.from) + ' → ' + esc(f.to) + '</td><td>' + esc(f.dep) + '</td><td>' + esc(f.arr) +
        '</td><td>' + f.seats + '</td><td>' + statusBadge(f.status) + '</td>'));
    });
    bt.appendChild(bb);
    const bw = el('div', 'table-wrap'); bw.appendChild(bt); board.body.appendChild(bw);
    root.appendChild(board.card);

    /* Charts: status donut + seats by destination bars (hand-rolled SVG) */
    const charts = el('div', 'grid grid2');
    const donut = card('Flights by Status', 'Interactive chart — hover a slice');
    const groups = {};
    flights.forEach(f => groups[f.status] = (groups[f.status] || 0) + 1);
    const colors = { 'On Time': '#34d399', 'Delayed': '#fbbf24', 'Cancelled': '#f87171',
      'Boarding': '#22d3ee', 'Departed': '#3b82f6', 'Scheduled': '#a78bfa' };
    let angle = -Math.PI / 2, paths = '', legend = '';
    const total = flights.length, R = 80, r = 46, cx = 110, cy = 110;
    Object.entries(groups).forEach(([k, v]) => {
      const a2 = angle + (v / total) * Math.PI * 2;
      const large = (a2 - angle) > Math.PI ? 1 : 0;
      const p = (rad, a) => (cx + rad * Math.cos(a)).toFixed(1) + ',' + (cy + rad * Math.sin(a)).toFixed(1);
      paths += '<path d="M' + p(R, angle) + ' A' + R + ',' + R + ' 0 ' + large + ' 1 ' + p(R, a2) +
        ' L' + p(r, a2) + ' A' + r + ',' + r + ' 0 ' + large + ' 0 ' + p(r, angle) + ' Z" fill="' +
        (colors[k] || '#93a9c7') + '"><title>' + esc(k) + ': ' + v + ' flights</title></path>';
      legend += '<span><i style="background:' + (colors[k] || '#93a9c7') + '"></i>' + esc(k) + ' (' + v + ')</span>';
      angle = a2;
    });
    donut.body.innerHTML = '<div class="svgwrap"><svg viewBox="0 0 220 220" role="img" aria-label="Flights by status">' +
      paths + '<text x="110" y="106" text-anchor="middle" fill="#e8f1fc" font-size="26" font-weight="700">' + total +
      '</text><text x="110" y="128" text-anchor="middle" fill="#93a9c7" font-size="12">flights</text></svg></div>' +
      '<div class="legend">' + legend + '</div>';

    const bars = card('Available Seats by Destination', 'Interactive chart — hover a bar');
    const byDest = {};
    flights.forEach(f => byDest[f.to] = (byDest[f.to] || 0) + f.seats);
    const dests = Object.entries(byDest).sort((a, b) => b[1] - a[1]).slice(0, 7);
    const max = Math.max.apply(null, dests.map(d => d[1]));
    let svg = '<svg viewBox="0 0 460 ' + (dests.length * 36 + 10) + '" role="img" aria-label="Seats by destination">';
    dests.forEach(([code, v], i) => {
      const y = 8 + i * 36, w = Math.max(4, (v / max) * 300);
      const city = (SampleData.airports.find(a => a.code === code) || {}).city || code;
      svg += '<text x="0" y="' + (y + 16) + '" fill="#93a9c7" font-size="13">' + esc(code) + '</text>' +
        '<rect x="52" y="' + y + '" width="' + w + '" height="22" rx="5" fill="#3b82f6">' +
        '<title>' + esc(city) + ' (' + esc(code) + '): ' + v + ' seats</title></rect>' +
        '<text x="' + (60 + w) + '" y="' + (y + 16) + '" fill="#e8f1fc" font-size="13">' + v + '</text>';
    });
    bars.body.innerHTML = '<div class="svgwrap">' + svg + '</svg></div>';
    charts.append(donut.card, bars.card);
    root.appendChild(charts);

    /* Activity columns */
    const cols = el('div', 'grid grid3');
    const mkList = (title, sub, rows) => {
      const c = card(title, sub);
      if (!rows.length) c.body.appendChild(emptyState('Nothing to show yet.'));
      rows.forEach(html => c.body.appendChild(el('div', 'row gap', html)));
      return c.card;
    };
    cols.appendChild(mkList('Recent Booking Activity', 'Latest ticket sales',
      bookings.map(b => '<span class="mono">' + esc(b.ticket) + '</span><span>' + esc(b.passenger) +
        '</span><span class="muted">' + esc(b.flightId) + ' · ' + b.seats + ' seat(s) · ' + esc(b.time) + '</span>' + statusBadge(b.status))));
    const upcoming = flights.filter(f => ['Scheduled', 'On Time', 'Boarding'].includes(f.status))
      .sort((a, b) => a.dep.localeCompare(b.dep)).slice(0, 6);
    cols.appendChild(mkList('Upcoming Departures', 'Next flights out',
      upcoming.map(f => '<span class="mono">' + esc(f.dep) + '</span><span>' + esc(f.id) + '</span>' +
        '<span class="muted">' + esc(f.from) + ' → ' + esc(f.to) + '</span>' + statusBadge(f.status))));
    cols.appendChild(mkList('Recent Check-ins', 'Passengers at counters',
      pax.slice(0, 6).map(p => '<span>' + esc(p.name) + '</span><span class="muted">' + esc(p.flightId) +
        '</span>' + badge(p.priority, p.priority === 'First' ? 'warn' : p.priority === 'Business' ? 'info' : 'ok'))));
    root.appendChild(cols);

    /* Destination overview + module quick nav */
    const dest = card('Destination Overview', 'Airports served from this hub');
    const dt = el('table', 'table');
    dt.innerHTML = '<thead><tr><th>Code</th><th>City</th><th>Routes</th><th>Flights today</th></tr></thead>';
    const db = el('tbody');
    SampleData.airports.forEach(a => {
      const routes = SampleData.routes.filter(r => r.from === a.code || r.to === a.code).length;
      const fl = flights.filter(f => f.from === a.code || f.to === a.code).length;
      db.appendChild(el('tr', '', '<td class="mono">' + esc(a.code) + '</td><td>' + esc(a.city) +
        '</td><td>' + routes + '</td><td>' + fl + '</td>'));
    });
    dt.appendChild(db);
    const dw = el('div', 'table-wrap'); dw.appendChild(dt); dest.body.appendChild(dw);
    root.appendChild(dest.card);

    const nav = card('DSA Modules', 'Jump straight into a visualizer');
    const tiles = el('div', 'module-tiles');
    ctx.modules.filter(m => m.key !== 'dashboard').forEach(m => {
      const t = el('button', 'tile', '<span class="ico">' + esc(m.icon) + '</span><h4>' + esc(m.title) +
        '</h4><p>' + esc(m.subtitle) + '</p>');
      t.type = 'button';
      t.addEventListener('click', () => ctx.navigate(m.key));
      tiles.appendChild(t);
    });
    nav.body.appendChild(tiles);
    root.appendChild(nav.card);
  }
};
