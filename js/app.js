/* App shell: routing, sidebar, breadcrumb, global search */
(function () {
  const ORDER = [
    ['dashboard', 'Dashboard', 'Operations Control Center', '✈'],
    ['arrays', 'Arrays', 'Flight Record Management', '▦'],
    ['linkedlist', 'Linked Lists', 'Flight Schedule Management', '⛓'],
    ['stacks', 'Stacks', 'Booking Undo System', '🗂'],
    ['queues', 'Queues', 'Passenger Check-in System', '🚶'],
    ['trees', 'Trees', 'Flight Hierarchy System', '🌳'],
    ['graphs', 'Graphs', 'Airport Route Navigation', '🗺'],
    ['hashing', 'Hashing', 'Ticket ID Management', '🎫']
  ];
  const SEARCH_INDEX = ORDER.map(([key, title, subtitle]) => ({ key, title, subtitle,
    terms: (title + ' ' + subtitle).toLowerCase() }));
  const EXTRA_TERMS = {
    arrays: 'sort bubble selection insertion merge quick binary linear search flight records',
    linkedlist: 'singly doubly circular node pointer schedule insert delete',
    stacks: 'push pop peek undo lifo booking',
    queues: 'enqueue dequeue fifo priority deque circular check-in passenger',
    trees: 'bst avl binary traversal inorder preorder postorder level rotation hierarchy',
    graphs: 'bfs dfs dijkstra shortest path route adjacency matrix list airport network',
    hashing: 'hash ticket collision chaining linear quadratic probing bucket lookup',
    dashboard: 'home stats flights board charts overview'
  };
  SEARCH_INDEX.forEach(s => s.terms += ' ' + (EXTRA_TERMS[s.key] || ''));

  const navEl = document.getElementById('nav');
  const mainEl = document.getElementById('page');
  const crumbEl = document.getElementById('breadcrumb');
  const sidebar = document.getElementById('sidebar');
  let current = null;

  const modulesMeta = ORDER.map(([key, title, subtitle, icon]) => ({ key, title, subtitle, icon }));

  function navigate(key) {
    const meta = modulesMeta.find(m => m.key === key) || modulesMeta[0];
    const mod = Modules[meta.key];
    current = meta.key;
    location.hash = meta.key;
    sidebar.classList.remove('open');
    navEl.querySelectorAll('button').forEach(b =>
      b.classList.toggle('active', b.dataset.key === meta.key));
    crumbEl.innerHTML = 'Smart Airport DSA Visualizer &nbsp;›&nbsp; <b>' + esc(meta.title) + '</b>';
    mainEl.innerHTML = '';
    const head = el('div', 'page-head', '<h2>' + esc(meta.icon) + ' ' + esc(meta.title) + '</h2><p>' + esc(meta.subtitle) + '</p>');
    mainEl.appendChild(head);
    const body = el('div');
    mainEl.appendChild(body);
    if (mod && typeof mod.render === 'function') {
      try { mod.render(body, { navigate, modules: modulesMeta }); }
      catch (e) {
        console.error(e);
        body.appendChild(emptyState('This module failed to load: ' + e.message));
      }
    } else {
      body.appendChild(emptyState('Module "' + meta.title + '" is not available.'));
    }
    window.scrollTo(0, 0);
  }

  ORDER.forEach(([key, title, subtitle, icon]) => {
    const b = el('button', '', '<span class="ico">' + esc(icon) + '</span><span>' + esc(title) +
      '<small>' + esc(subtitle) + '</small></span>');
    b.type = 'button'; b.dataset.key = key;
    b.addEventListener('click', () => navigate(key));
    navEl.appendChild(b);
  });

  document.getElementById('menuBtn').addEventListener('click', () => sidebar.classList.toggle('open'));
  document.getElementById('resetAll').addEventListener('click', async () => {
    if (await confirmDlg('Reset ALL modules to sample data? Your saved changes will be cleared.')) {
      Store.clearAll();
      toast('Sample data restored for all modules.', 'ok');
      navigate(current || 'dashboard');
    }
  });

  /* Global search */
  const searchInput = document.getElementById('globalSearch');
  const results = document.getElementById('searchResults');
  function closeResults() { results.innerHTML = ''; results.style.display = 'none'; }
  searchInput.addEventListener('input', () => {
    const q = searchInput.value.trim().toLowerCase();
    if (!q) return closeResults();
    const hits = SEARCH_INDEX.filter(s => s.terms.includes(q));
    results.innerHTML = '';
    if (!hits.length) results.appendChild(el('button', '', 'No module matches “' + esc(q) + '”'));
    hits.forEach(h => {
      const b = el('button', '', '<b>' + esc(h.title) + '</b> <span class="muted">— ' + esc(h.subtitle) + '</span>');
      b.type = 'button';
      b.addEventListener('click', () => { closeResults(); searchInput.value = ''; navigate(h.key); });
      results.appendChild(b);
    });
    results.style.display = 'block';
  });
  searchInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      const first = results.querySelector('button');
      if (first) first.click();
    }
    if (e.key === 'Escape') closeResults();
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('.searchbox')) closeResults();
  });

  window.addEventListener('hashchange', () => {
    const key = location.hash.replace('#', '');
    if (key && key !== current && modulesMeta.some(m => m.key === key)) navigate(key);
  });

  const start = location.hash.replace('#', '');
  navigate(modulesMeta.some(m => m.key === start) ? start : 'dashboard');
})();
