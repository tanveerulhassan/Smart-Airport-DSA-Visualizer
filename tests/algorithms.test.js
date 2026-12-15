/* Core algorithm tests (Node). Exercises the same algorithms the modules animate,
   plus validates the shipped sample graph data with Dijkstra/BFS/DFS. */
const assert = require('assert');
const fs = require('fs'), path = require('path'), vm = require('vm');
let passed = 0;
function t(name, fn) { fn(); passed++; console.log('PASS', name); }

/* --- sorts & searches --- */
const sorts = {
  bubble: a => { a = [...a]; for (let i = 0; i < a.length; i++) for (let j = 0; j < a.length - i - 1; j++) if (a[j] > a[j + 1]) [a[j], a[j + 1]] = [a[j + 1], a[j]]; return a; },
  selection: a => { a = [...a]; for (let i = 0; i < a.length; i++) { let m = i; for (let j = i + 1; j < a.length; j++) if (a[j] < a[m]) m = j; [a[i], a[m]] = [a[m], a[i]]; } return a; },
  insertion: a => { a = [...a]; for (let i = 1; i < a.length; i++) { const k = a[i]; let j = i - 1; while (j >= 0 && a[j] > k) { a[j + 1] = a[j]; j--; } a[j + 1] = k; } return a; },
  merge: a => a.length < 2 ? a : (() => { const m = a.length >> 1, L = sorts.merge(a.slice(0, m)), R = sorts.merge(a.slice(m)), out = []; let i = 0, j = 0; while (i < L.length && j < R.length) out.push(L[i] <= R[j] ? L[i++] : R[j++]); return out.concat(L.slice(i), R.slice(j)); })(),
  quick: a => a.length < 2 ? a : (() => { const p = a[a.length - 1], L = a.slice(0, -1).filter(x => x <= p), R = a.slice(0, -1).filter(x => x > p); return [...sorts.quick(L), p, ...sorts.quick(R)]; })()
};
const cases = [[], [1], [5, 4, 3, 2, 1], [42, 18, 65, 27, 54, 0, 71, 33], [7, 7, 7], [-3, 10, 0, -8, 4]];
for (const [name, fn] of Object.entries(sorts))
  t(name + ' sort', () => cases.forEach(c => assert.deepStrictEqual(fn(c), [...c].sort((x, y) => x - y))));

t('linear search', () => {
  const a = [42, 18, 65, 27];
  assert.strictEqual(a.indexOf(65), 2); assert.strictEqual(a.indexOf(99), -1);
});
t('binary search', () => {
  const a = [0, 18, 27, 33, 42, 54, 65, 71];
  const bs = x => { let lo = 0, hi = a.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (a[m] === x) return m; a[m] < x ? lo = m + 1 : hi = m - 1; } return -1; };
  assert.strictEqual(bs(42), 4); assert.strictEqual(bs(1), -1); assert.strictEqual(bs(0), 0); assert.strictEqual(bs(71), 7);
});

/* --- linked list --- */
t('linked list ops', () => {
  let head = null;
  const insHead = v => head = { v, next: head };
  const insEnd = v => { if (!head) return insHead(v); let n = head; while (n.next) n = n.next; n.next = { v, next: null }; };
  const del = v => { if (head && head.v === v) head = head.next; let n = head; while (n && n.next) { if (n.next.v === v) n.next = n.next.next; else n = n.next; } };
  const arr = () => { const o = []; for (let n = head; n; n = n.next) o.push(n.v); return o; };
  insEnd(2); insHead(1); insEnd(3); insEnd(4); del(3); del(1);
  assert.deepStrictEqual(arr(), [2, 4]);
});

/* --- stack / queue --- */
t('stack LIFO + bounded', () => {
  const s = [], cap = 3;
  const push = v => s.length < cap ? s.push(v) : 'full';
  push('a'); push('b'); push('c'); assert.strictEqual(push('d'), 'full');
  assert.strictEqual(s[s.length - 1], 'c'); assert.strictEqual(s.pop(), 'c'); assert.strictEqual(s.pop(), 'b');
});
t('queue FIFO + circular wrap + priority + deque', () => {
  const q = ['A', 'B', 'C']; assert.strictEqual(q.shift(), 'A'); q.push('D'); assert.deepStrictEqual(q, ['B', 'C', 'D']);
  const buf = new Array(3), cap = 3; let front = 0, rear = 0, size = 0;
  const enq = v => { buf[rear] = v; rear = (rear + 1) % cap; size++; };
  const deq = () => { const v = buf[front]; front = (front + 1) % cap; size--; return v; };
  enq(1); enq(2); enq(3); assert.strictEqual(deq(), 1); enq(4); assert.strictEqual(deq(), 2); assert.strictEqual(deq(), 3); assert.strictEqual(deq(), 4);
  const pq = []; const pins = (n, p) => { let i = pq.findIndex(x => x.p > p); i < 0 ? pq.push({ n, p }) : pq.splice(i, 0, { n, p }); };
  pins('eco', 3); pins('first', 1); pins('biz', 2);
  assert.deepStrictEqual(pq.map(x => x.n), ['first', 'biz', 'eco']);
  const dq = [2, 3]; dq.unshift(1); dq.push(4); assert.strictEqual(dq.shift(), 1); assert.strictEqual(dq.pop(), 4);
});

/* --- BST / AVL --- */
function bstInsert(root, v) { if (!root) return { v, l: null, r: null }; v < root.v ? root.l = bstInsert(root.l, v) : root.r = bstInsert(root.r, v); return root; }
const trav = {
  inorder: (n, o = []) => n ? (trav.inorder(n.l, o), o.push(n.v), trav.inorder(n.r, o), o) : o,
  preorder: (n, o = []) => n ? (o.push(n.v), trav.preorder(n.l, o), trav.preorder(n.r, o), o) : o,
  postorder: (n, o = []) => n ? (trav.postorder(n.l, o), trav.postorder(n.r, o), o.push(n.v), o) : o,
  level: n => { const o = [], q = n ? [n] : []; while (q.length) { const x = q.shift(); o.push(x.v); if (x.l) q.push(x.l); if (x.r) q.push(x.r); } return o; }
};
t('BST insert + traversals', () => {
  let r = null; [50, 30, 70, 20, 40, 60, 80].forEach(v => r = bstInsert(r, v));
  assert.deepStrictEqual(trav.inorder(r), [20, 30, 40, 50, 60, 70, 80]);
  assert.deepStrictEqual(trav.preorder(r), [50, 30, 20, 40, 70, 60, 80]);
  assert.deepStrictEqual(trav.postorder(r), [20, 40, 30, 60, 80, 70, 50]);
  assert.deepStrictEqual(trav.level(r), [50, 30, 70, 20, 40, 60, 80]);
});
t('AVL rotations LL/RR/LR/RL keep balance', () => {
  const h = n => n ? n.h : 0, upd = n => n.h = 1 + Math.max(h(n.l), h(n.r));
  const rotR = y => { const x = y.l; y.l = x.r; x.r = y; upd(y); upd(x); return x; };
  const rotL = x => { const y = x.r; x.r = y.l; y.l = x; upd(x); upd(y); return y; };
  const ins = (n, v) => {
    if (!n) return { v, l: null, r: null, h: 1 };
    if (v < n.v) n.l = ins(n.l, v); else if (v > n.v) n.r = ins(n.r, v); else return n;
    upd(n); const bf = h(n.l) - h(n.r);
    if (bf > 1 && v < n.l.v) return rotR(n);
    if (bf < -1 && v > n.r.v) return rotL(n);
    if (bf > 1 && v > n.l.v) { n.l = rotL(n.l); return rotR(n); }
    if (bf < -1 && v < n.r.v) { n.r = rotR(n.r); return rotL(n); }
    return n;
  };
  const balanced = n => !n || (Math.abs(h(n.l) - h(n.r)) <= 1 && balanced(n.l) && balanced(n.r));
  for (const seq of [[30, 20, 10], [10, 20, 30], [30, 10, 20], [10, 30, 20], [50, 30, 70, 20, 40, 60, 80, 10, 25, 35, 45]]) {
    let r = null; seq.forEach(v => r = ins(r, v));
    assert.ok(balanced(r), 'unbalanced for ' + seq);
    assert.deepStrictEqual(trav.inorder(r), [...seq].sort((a, b) => a - b));
  }
});

/* --- graph on shipped sample data --- */
const sandbox = { window: {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, console };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'data.js'), 'utf8'), sandbox);
const { airports, routes } = sandbox.SampleData;
const adj = {};
airports.forEach(a => adj[a.code] = []);
routes.forEach(r => { adj[r.from].push([r.to, r.km]); adj[r.to].push([r.from, r.km]); });

t('sample graph is connected (BFS reaches all airports)', () => {
  const seen = new Set(['KHI']), q = ['KHI'];
  while (q.length) { const u = q.shift(); adj[u].forEach(([v]) => { if (!seen.has(v)) { seen.add(v); q.push(v); } }); }
  assert.strictEqual(seen.size, airports.length);
});
t('DFS visits all airports', () => {
  const seen = new Set();
  (function dfs(u) { seen.add(u); adj[u].forEach(([v]) => { if (!seen.has(v)) dfs(v); }); })('ISB');
  assert.strictEqual(seen.size, airports.length);
});
t('Dijkstra shortest paths on sample routes', () => {
  const dijkstra = src => {
    const dist = {}, prev = {}, done = new Set();
    airports.forEach(a => dist[a.code] = Infinity); dist[src] = 0;
    while (done.size < airports.length) {
      let u = null, best = Infinity;
      for (const c in dist) if (!done.has(c) && dist[c] < best) { best = dist[c]; u = c; }
      if (u === null) break;
      done.add(u);
      adj[u].forEach(([v, w]) => { if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = u; } });
    }
    return { dist, prev };
  };
  const { dist, prev } = dijkstra('KHI');
  assert.strictEqual(dist.LHE, 680 + 310);         // via Multan beats direct 1030
  assert.strictEqual(dist.ISB, 1140);              // direct beats via LHE (1300)
  assert.strictEqual(dist.DOH, 1480);              // direct
  assert.strictEqual(dist.LHR, 1190 + 5500);       // via Dubai beats via Islamabad
  let cur = 'LHR'; const path = [cur];
  while (prev[cur]) { cur = prev[cur]; path.unshift(cur); }
  assert.deepStrictEqual(path, ['KHI', 'DXB', 'LHR']);
  Object.values(dist).forEach(d => assert.ok(isFinite(d)));
});

/* --- hashing --- */
t('hashing: chaining, linear & quadratic probing', () => {
  const size = 11;
  const h = id => [...id].reduce((a, c) => a + c.charCodeAt(0), 0) % size;
  // chaining
  const chain = Array.from({ length: size }, () => []);
  ['TKT-1042', 'TKT-2210', 'TKT-3305'].forEach(id => chain[h(id)].push(id));
  assert.ok(chain[h('TKT-2210')].includes('TKT-2210'));
  // linear probing with forced collisions (same home bucket)
  const lin = new Array(size).fill(null);
  const linIns = id => { let i = h(id); while (lin[i]) i = (i + 1) % size; lin[i] = id; return i; };
  const a = linIns('AAAA'), b = linIns('AAAB'); // different sums; just verify placement+search
  assert.strictEqual(lin[a], 'AAAA'); assert.strictEqual(lin[b], 'AAAB');
  const colliders = [];
  for (let i = 0; colliders.length < 3 && i < 10000; i++) { const id = 'T' + i; if (h(id) === 3) colliders.push(id); }
  const lin2 = new Array(size).fill(null);
  colliders.forEach(id => { let i = h(id); while (lin2[i]) i = (i + 1) % size; lin2[i] = id; });
  assert.deepStrictEqual([lin2[3], lin2[4], lin2[5]], colliders);
  // quadratic probing: offsets 0,1,4
  const quad = new Array(size).fill(null);
  colliders.forEach(id => { for (let k = 0; ; k++) { const i = (h(id) + k * k) % size; if (!quad[i]) { quad[i] = id; break; } } });
  assert.strictEqual(quad[3], colliders[0]);
  assert.strictEqual(quad[4], colliders[1]);
  assert.strictEqual(quad[(3 + 4) % size], colliders[2]);
});

console.log('\nALL ' + passed + ' ALGORITHM TESTS PASSED');
