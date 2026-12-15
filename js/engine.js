/* Shared UI helpers + step animation player */
window.Modules = window.Modules || {};

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}
function card(title, sub) {
  const c = el('section', 'card');
  const head = el('div', 'card-head', '<h3>' + esc(title) + '</h3>' + (sub ? '<p>' + esc(sub) + '</p>' : ''));
  const body = el('div', 'card-body');
  c.append(head, body);
  return { card: c, body };
}
function btn(label, onClick, cls) {
  const b = el('button', 'btn' + (cls ? ' btn-' + cls : ''), esc(label));
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}
function input(type, value, attrs) {
  const i = el('input', 'input');
  i.type = type || 'text';
  if (value != null) i.value = value;
  if (attrs) Object.keys(attrs).forEach(k => i.setAttribute(k, attrs[k]));
  return i;
}
function select(options, value) {
  const s = el('select', 'select input');
  options.forEach(o => {
    const opt = document.createElement('option');
    if (typeof o === 'string') { opt.value = o; opt.textContent = o; }
    else { opt.value = o.v; opt.textContent = o.t; }
    s.appendChild(opt);
  });
  if (value != null) s.value = value;
  return s;
}
function field(label, inputEl) {
  const f = el('label', 'field', '<span>' + esc(label) + '</span>');
  f.appendChild(inputEl);
  return f;
}
function emptyState(msg) { return el('div', 'empty', esc(msg)); }
function badge(text, kind) { return '<span class="badge badge-' + (kind || 'info') + '">' + esc(text) + '</span>'; }
function statusBadge(status) {
  const k = { 'On Time': 'ok', 'Boarding': 'info', 'Departed': 'info', 'Scheduled': 'info',
    'Delayed': 'warn', 'Cancelled': 'err', 'Confirmed': 'ok', 'Checked-in': 'info', 'Waitlisted': 'warn' }[status] || 'info';
  return badge(status, k);
}

function toast(msg, type) {
  let box = document.getElementById('toasts');
  if (!box) { box = el('div'); box.id = 'toasts'; document.body.appendChild(box); }
  const t = el('div', 'toast toast-' + (type || 'info'), esc(msg));
  box.appendChild(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 3400);
}
function confirmDlg(msg) {
  return new Promise(resolve => {
    const overlay = el('div', 'modal-overlay');
    const box = el('div', 'modal', '<h3>Please confirm</h3><p>' + esc(msg) + '</p>');
    const row = el('div', 'row gap mt');
    const yes = btn('Yes, continue', () => { overlay.remove(); resolve(true); }, 'danger');
    const no = btn('Cancel', () => { overlay.remove(); resolve(false); }, 'ghost');
    row.append(no, yes); box.appendChild(row); overlay.appendChild(box);
    overlay.addEventListener('click', e => { if (e.target === overlay) { overlay.remove(); resolve(false); } });
    document.body.appendChild(overlay);
    no.focus();
  });
}
function historyBox() {
  const wrap = el('div', 'history-wrap');
  const list = el('ul', 'history');
  wrap.appendChild(el('h4', '', 'Operation History'));
  wrap.appendChild(list);
  list.appendChild(el('li', 'muted', 'No operations yet.'));
  let first = true;
  return {
    el: wrap,
    log(msg) {
      if (first) { list.innerHTML = ''; first = false; }
      const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      list.prepend(el('li', '', '<span class="muted">' + time + '</span> ' + esc(msg)));
      while (list.children.length > 40) list.lastChild.remove();
    }
  };
}
function complexityTable(rows) {
  const t = el('table', 'table');
  t.innerHTML = '<thead><tr><th>Operation / Algorithm</th><th>Best</th><th>Average</th><th>Worst</th><th>Space</th></tr></thead>';
  const tb = el('tbody');
  rows.forEach(r => {
    const tr = el('tr');
    r.forEach((c, i) => tr.appendChild(el('td', i === 0 ? '' : 'mono', esc(c))));
    tb.appendChild(tr);
  });
  t.appendChild(tb);
  const wrap = el('div', 'table-wrap'); wrap.appendChild(t);
  return wrap;
}
function eduSection(o) {
  const { card: c, body } = card('Educational Notes', 'Simple explanation for university students');
  body.innerHTML =
    '<h4>Definition</h4><p>' + esc(o.definition) + '</p>' +
    '<h4>Airport Example</h4><p>' + esc(o.example) + '</p>' +
    '<h4>How It Works</h4><p>' + esc(o.how) + '</p>';
  return c;
}
function introCard(title, useCase) {
  const { card: c, body } = card(title, 'Airport use case');
  body.appendChild(el('p', '', esc(useCase)));
  return c;
}

/* Step-by-step animation player.
   steps: [{data, text, comparisons?, swaps?}] generated from real algorithm runs. */
class Player {
  constructor(mount, opts) {
    this.renderStep = opts.render;
    this.steps = []; this.i = 0; this.timer = null; this.speed = 900;
    this.root = el('div', 'player');
    const bar = el('div', 'player-bar');
    this.btnPlay = btn('▶ Play', () => this.toggle(), 'primary small');
    this.btnPrev = btn('⏮ Prev', () => this.go(this.i - 1), 'ghost small');
    this.btnNext = btn('Next ⏭', () => this.go(this.i + 1), 'ghost small');
    this.btnReset = btn('↺ Reset', () => { this.pause(); this.go(0); }, 'ghost small');
    this.btnReplay = btn('⟲ Replay', () => { this.go(0); this.play(); }, 'ghost small');
    this.speedSel = select([{ v: 1600, t: '0.5×' }, { v: 900, t: '1×' }, { v: 450, t: '2×' }, { v: 180, t: '4×' }], 900);
    this.speedSel.classList.add('speed-sel');
    this.speedSel.addEventListener('change', () => { this.speed = +this.speedSel.value; if (this.timer) { this.pause(); this.play(); } });
    this.counter = el('span', 'pill mono', 'Step 0 / 0');
    this.stats = el('span', 'pill mono', '');
    bar.append(this.btnPlay, this.btnPrev, this.btnNext, this.btnReset, this.btnReplay,
      el('span', 'muted', 'Speed'), this.speedSel, this.counter, this.stats);
    this.label = el('div', 'player-label muted', 'Run an operation to see step-by-step animation.');
    this.explain = el('div', 'player-explain', '');
    this.root.append(bar, this.label, this.explain);
    mount.appendChild(this.root);
    this.updateButtons();
  }
  load(steps, label) {
    this.pause();
    this.steps = steps || []; this.i = 0;
    this.label.textContent = label || '';
    if (this.steps.length) this.show();
    else { this.counter.textContent = 'Step 0 / 0'; this.explain.textContent = ''; this.stats.textContent = ''; }
    this.updateButtons();
  }
  show() {
    const s = this.steps[this.i];
    this.renderStep(s, this.i);
    this.counter.textContent = 'Step ' + (this.i + 1) + ' / ' + this.steps.length;
    this.explain.textContent = s.text || '';
    const bits = [];
    if (s.comparisons != null) bits.push('Comparisons: ' + s.comparisons);
    if (s.swaps != null) bits.push('Swaps/Moves: ' + s.swaps);
    this.stats.textContent = bits.join(' · ');
    this.stats.style.display = bits.length ? '' : 'none';
    this.updateButtons();
  }
  go(i) {
    if (!this.steps.length) return;
    this.i = Math.max(0, Math.min(i, this.steps.length - 1));
    this.show();
  }
  play() {
    if (!this.steps.length) return;
    if (this.i >= this.steps.length - 1) this.i = 0;
    this.pause();
    this.btnPlay.textContent = '⏸ Pause';
    this.timer = setInterval(() => {
      if (this.i >= this.steps.length - 1) { this.pause(); return; }
      this.i++; this.show();
      if (this.i >= this.steps.length - 1) this.pause();
    }, this.speed);
  }
  pause() { if (this.timer) clearInterval(this.timer); this.timer = null; this.btnPlay.textContent = '▶ Play'; }
  toggle() { this.timer ? this.pause() : this.play(); }
  updateButtons() {
    const has = this.steps.length > 0;
    [this.btnPlay, this.btnPrev, this.btnNext, this.btnReset, this.btnReplay].forEach(b => b.disabled = !has);
    if (has) {
      this.btnPrev.disabled = this.i === 0;
      this.btnNext.disabled = this.i === this.steps.length - 1;
    }
  }
  destroy() { this.pause(); }
}
window.Player = Player;
