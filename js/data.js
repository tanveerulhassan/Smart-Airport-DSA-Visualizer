/* Sample data + persistence */
window.Store = {
  get(key, fallback) {
    try { const v = localStorage.getItem('sams.' + key); return v === null ? fallback : JSON.parse(v); }
    catch (e) { return fallback; }
  },
  set(key, val) { try { localStorage.setItem('sams.' + key, JSON.stringify(val)); } catch (e) {} },
  clearAll() {
    try { Object.keys(localStorage).filter(k => k.indexOf('sams.') === 0).forEach(k => localStorage.removeItem(k)); } catch (e) {}
  }
};

window.SampleData = {
  airports: [
    { code: 'KHI', city: 'Karachi', x: 18, y: 78 },
    { code: 'LHE', city: 'Lahore', x: 42, y: 34 },
    { code: 'ISB', city: 'Islamabad', x: 46, y: 20 },
    { code: 'PEW', city: 'Peshawar', x: 34, y: 16 },
    { code: 'MUX', city: 'Multan', x: 34, y: 48 },
    { code: 'UET', city: 'Quetta', x: 14, y: 52 },
    { code: 'DXB', city: 'Dubai', x: 8, y: 92 },
    { code: 'DOH', city: 'Doha', x: 2, y: 74 },
    { code: 'IST', city: 'Istanbul', x: 30, y: 4 },
    { code: 'LHR', city: 'London', x: 62, y: 6 },
    { code: 'KUL', city: 'Kuala Lumpur', x: 88, y: 88 },
    { code: 'JED', city: 'Jeddah', x: 4, y: 58 }
  ],
  routes: [
    { from: 'KHI', to: 'LHE', km: 1030 }, { from: 'KHI', to: 'ISB', km: 1140 },
    { from: 'KHI', to: 'DXB', km: 1190 }, { from: 'KHI', to: 'DOH', km: 1480 },
    { from: 'KHI', to: 'MUX', km: 680 }, { from: 'KHI', to: 'UET', km: 590 },
    { from: 'KHI', to: 'KUL', km: 4780 }, { from: 'LHE', to: 'ISB', km: 270 },
    { from: 'LHE', to: 'DXB', km: 2170 }, { from: 'LHE', to: 'IST', km: 4720 },
    { from: 'LHE', to: 'MUX', km: 310 }, { from: 'ISB', to: 'PEW', km: 150 },
    { from: 'ISB', to: 'IST', km: 4600 }, { from: 'ISB', to: 'LHR', km: 5940 },
    { from: 'ISB', to: 'DXB', km: 2230 }, { from: 'PEW', to: 'DOH', km: 2620 },
    { from: 'MUX', to: 'DXB', km: 1740 }, { from: 'UET', to: 'DXB', km: 1480 },
    { from: 'DXB', to: 'DOH', km: 380 }, { from: 'DXB', to: 'LHR', km: 5500 },
    { from: 'DXB', to: 'KUL', km: 5570 }, { from: 'DOH', to: 'JED', km: 1310 },
    { from: 'IST', to: 'LHR', km: 2500 }, { from: 'JED', to: 'DXB', km: 1700 }
  ],
  flights: [
    { id: 'PK-301', airline: 'PIA', from: 'KHI', to: 'ISB', dep: '07:00', arr: '09:05', status: 'On Time', seats: 42 },
    { id: 'PK-302', airline: 'PIA', from: 'ISB', to: 'KHI', dep: '10:00', arr: '12:05', status: 'Boarding', seats: 18 },
    { id: 'ER-502', airline: 'SereneAir', from: 'LHE', to: 'KHI', dep: '08:30', arr: '10:15', status: 'Delayed', seats: 65 },
    { id: 'PA-204', airline: 'Airblue', from: 'KHI', to: 'LHE', dep: '09:15', arr: '11:00', status: 'On Time', seats: 27 },
    { id: 'EK-601', airline: 'Emirates', from: 'KHI', to: 'DXB', dep: '11:40', arr: '12:55', status: 'On Time', seats: 54 },
    { id: 'QR-615', airline: 'Qatar Airways', from: 'LHE', to: 'DOH', dep: '03:25', arr: '05:40', status: 'Departed', seats: 0 },
    { id: 'PK-785', airline: 'PIA', from: 'ISB', to: 'LHR', dep: '12:10', arr: '16:35', status: 'On Time', seats: 71 },
    { id: 'TK-711', airline: 'Turkish Airlines', from: 'ISB', to: 'IST', dep: '06:45', arr: '11:20', status: 'Delayed', seats: 33 },
    { id: 'ER-551', airline: 'SereneAir', from: 'MUX', to: 'DXB', dep: '13:00', arr: '15:10', status: 'On Time', seats: 48 },
    { id: 'PA-810', airline: 'Airblue', from: 'PEW', to: 'DOH', dep: '14:20', arr: '16:50', status: 'Cancelled', seats: 90 },
    { id: 'PK-894', airline: 'PIA', from: 'KHI', to: 'KUL', dep: '23:55', arr: '08:40', status: 'Scheduled', seats: 112 },
    { id: 'FZ-334', airline: 'flydubai', from: 'UET', to: 'DXB', dep: '16:05', arr: '17:45', status: 'Scheduled', seats: 39 }
  ],
  passengers: [
    { name: 'Ahmed Raza', flightId: 'PK-301', priority: 'Business', ticket: 'TKT-1042' },
    { name: 'Fatima Noor', flightId: 'EK-601', priority: 'Economy', ticket: 'TKT-2210' },
    { name: 'Bilal Hussain', flightId: 'PA-204', priority: 'Economy', ticket: 'TKT-3305' },
    { name: 'Ayesha Khan', flightId: 'PK-785', priority: 'First', ticket: 'TKT-4417' },
    { name: 'Usman Tariq', flightId: 'ER-502', priority: 'Economy', ticket: 'TKT-5521' },
    { name: 'Hira Shahid', flightId: 'TK-711', priority: 'Business', ticket: 'TKT-6630' },
    { name: 'Ali Hamza', flightId: 'PK-302', priority: 'Economy', ticket: 'TKT-7744' },
    { name: 'Zainab Tariq', flightId: 'ER-551', priority: 'Economy', ticket: 'TKT-8852' }
  ],
  bookings: [
    { ticket: 'TKT-1042', passenger: 'Ahmed Raza', flightId: 'PK-301', seats: 2, status: 'Confirmed', time: '06:12' },
    { ticket: 'TKT-2210', passenger: 'Fatima Noor', flightId: 'EK-601', seats: 1, status: 'Confirmed', time: '06:28' },
    { ticket: 'TKT-3305', passenger: 'Bilal Hussain', flightId: 'PA-204', seats: 3, status: 'Confirmed', time: '06:41' },
    { ticket: 'TKT-4417', passenger: 'Ayesha Khan', flightId: 'PK-785', seats: 1, status: 'Checked-in', time: '07:02' },
    { ticket: 'TKT-5521', passenger: 'Usman Tariq', flightId: 'ER-502', seats: 2, status: 'Confirmed', time: '07:15' },
    { ticket: 'TKT-6630', passenger: 'Hira Shahid', flightId: 'TK-711', seats: 1, status: 'Waitlisted', time: '07:31' }
  ]
};
