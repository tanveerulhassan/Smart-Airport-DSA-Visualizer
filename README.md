# Smart Airport Management System — Advanced DSA Visualizer

An interactive Data Structures & Algorithms visualizer where every structure has a
real airport use case. Pure HTML/CSS/JavaScript — **no build step, no external
dependencies, works offline**.

## How to run

Option A — just open the file:
```
open index.html        (or double-click it)
```

Option B — local static server (recommended):
```bash
cd smart-airport-dsa
python3 -m http.server 8000
# then visit http://localhost:8000
```
Any static server works (`npx serve .`, VS Code Live Server, etc.).

## What's inside

- **Dashboard** — operations control center: flight/passenger/seat/booking stats,
  live-style flight status board, status donut + seats-by-destination charts,
  recent bookings, upcoming departures, check-ins, destination overview.
- **1. Arrays** — flight records: insert/delete/search/update/traverse, linear &
  binary search, bubble/selection/insertion/merge/quick sort on indexed cells.
- **2. Linked Lists** — flight schedule: singly/doubly/circular, insert/delete at
  beginning/end/position, search, traverse, update, pointer visualization.
- **3. Stacks** — booking undo system: bounded stack, push/pop/peek/isEmpty/isFull,
  undo restores seat counts (LIFO).
- **4. Queues** — passenger check-in: simple/circular/priority/deque, FRONT/REAR,
  capacity, serve-next simulation (FIFO).
- **5. Trees** — flight hierarchy: binary tree, BST, AVL with LL/RR/LR/RL rotations,
  inorder/preorder/postorder/level-order traversals, SVG tree diagram.
- **6. Graphs** — airport route network: directed/undirected, weighted/unweighted,
  add/remove airports & routes, BFS, DFS, Dijkstra shortest path, adjacency
  matrix + list.
- **7. Hashing** — ticket ID lookup: hash function shown, separate chaining,
  linear probing, quadratic probing, collision visualization.

Every module has: airport use case, custom input + sample data, step-by-step
animation generated from the real algorithm execution (play/pause/next/prev/
reset/replay, speed control, step counter, comparisons/swaps), complexity table
(best/average/worst/space), educational notes, and an operation history.
State persists in `localStorage`; use “Reset all sample data” in the sidebar
(or each module's reset button) to restore defaults.

## Project structure

```
index.html
css/styles.css
js/data.js          sample airports/routes/flights/passengers/bookings + Store
js/engine.js        UI helpers + step-animation Player
js/dashboard.js     dashboard module
js/app.js           shell: sidebar routing, breadcrumb, global search
js/modules/*.js     one file per DSA module (arrays, linkedlist, stacks,
                    queues, trees, graphs, hashing)
tests/algorithms.test.js   Node tests for core algorithm logic
```

## Tests

```bash
node tests/algorithms.test.js
```
