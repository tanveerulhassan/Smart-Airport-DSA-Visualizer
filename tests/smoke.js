/* DOM-stub smoke test: loads the real scripts and renders every module. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');

class El {
  constructor(tag) {
    this.tagName = (tag || 'div').toUpperCase(); this.children = []; this.style = {};
    this.dataset = {}; this.attrs = {}; this._html = ''; this._text = '';
    this.value = ''; this.disabled = false; this.parent = null; this.listeners = {};
    const classes = new Set();
    this.classList = {
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      toggle: (c, force) => { force ? classes.add(c) : classes.delete(c); },
      contains: c => classes.has(c)
    };
    this._classes = classes;
  }
  set className(v) { this._classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => this._classes.add(c)); }
  get className() { return [...this._classes].join(' '); }
  set innerHTML(v) { this._html = String(v); if (v === '') this.children = []; }
  get innerHTML() { return this._html; }
  set textContent(v) { this._text = String(v); }
  get textContent() { return this._text || this.children.map(c => c.textContent).join(''); }
  append(...kids) { kids.forEach(k => this.appendChild(k)); }
  appendChild(k) { if (typeof k === 'string') k = new El('span'); k.parent = this; this.children.push(k); return k; }
  prepend(k) { k.parent = this; this.children.unshift(k); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this); }
  get lastChild() { return this.children[this.children.length - 1]; }
  setAttribute(k, v) { this.attrs[k] = v; if (k === 'id') this.id = v; }
  getAttribute(k) { return this.attrs[k]; }
  addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); }
  click() { (this.listeners.click || []).forEach(f => f({ target: this, preventDefault() {} })); }
  focus() {}
  closest() { return null; }
  querySelectorAll(sel) {
    const out = [];
    const match = e => sel.startsWith('.') ? e._classes.has(sel.slice(1)) : e.tagName === sel.toUpperCase();
    (function walk(e) { e.children.forEach(c => { if (match(c)) out.push(c); walk(c); }); })(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  get options() { return this.children.filter(c => c.tagName === 'OPTION'); }
}

const byId = {};
const documentStub = {
  createElement: t => new El(t),
  createElementNS: (ns, t) => new El(t),
  body: new El('body'),
  getElementById: id => byId[id] || (byId[id] = new El('div')),
  addEventListener() {}
};
const store = {};
const sandbox = {
  console, setTimeout, clearTimeout, setInterval, clearInterval,
  document: documentStub,
  localStorage: {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => delete store[k]
  },
  location: { hash: '' },
  addEventListener() {},
  scrollTo() {}
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

const files = ['js/data.js', 'js/engine.js', 'js/dashboard.js',
  'js/modules/arrays.js', 'js/modules/linkedlist.js', 'js/modules/stacks.js',
  'js/modules/queues.js', 'js/modules/trees.js', 'js/modules/graphs.js',
  'js/modules/hashing.js'];
for (const f of files) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
  console.log('loaded', f);
}
// index.html references resolve
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  if (!fs.existsSync(path.join(ROOT, m[1]))) throw new Error('Missing referenced file: ' + m[1]);
}
console.log('index.html references OK');

const meta = Object.keys(sandbox.Modules).map(k => ({ key: k, title: k, subtitle: '', icon: '' }));
let failures = 0;
for (const key of ['dashboard', 'arrays', 'linkedlist', 'stacks', 'queues', 'trees', 'graphs', 'hashing']) {
  const root = new El('div');
  try {
    if (!sandbox.Modules[key]) throw new Error('module not registered');
    sandbox.Modules[key].render(root, { navigate() {}, modules: meta });
    const buttons = root.querySelectorAll('button');
    console.log('render OK:', key, '| buttons:', buttons.length);
    if (key !== 'dashboard' && buttons.length < 8) throw new Error('suspiciously few controls');
  } catch (e) {
    failures++;
    console.error('render FAIL:', key, '-', e.stack.split('\n').slice(0, 3).join(' | '));
  }
}
if (failures) { console.error(failures + ' module(s) failed'); process.exit(1); }
console.log('SMOKE TEST PASSED: all 8 views render with real engine helpers');
