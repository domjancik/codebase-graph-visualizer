/*
Terminal TUI for Tasks + Comments
- Arrow keys / j,k to navigate tasks
- s to cycle sort (newest, oldest, progress desc/asc, status, name)
- / to fuzzy search, Esc to clear, Enter to apply
- r to refresh
- q to quit
- Markdown via `glow` if installed (fallback to plain text)
*/

// CommonJS on purpose (project uses ESM by default). This lets us require blessed easily.
const blessed = require('blessed');
const { spawn } = require('child_process');
const Fuse = require('fuse.js');

const API_BASE = process.env.CGV_API_BASE || 'http://localhost:3000';

const sorts = [
  { id: 'newest', label: 'Newest' },
  { id: 'oldest', label: 'Oldest' },
  { id: 'progress-desc', label: 'Progress ↓' },
  { id: 'progress-asc', label: 'Progress ↑' },
  { id: 'status', label: 'Status' },
  { id: 'name', label: 'Name' }
];

let state = {
  allTasks: [],
  tasks: [], // filtered + sorted view
  selected: 0,
  sortIndex: 0,
  searchQuery: '',
  searching: false,
  commentsCache: new Map(), // taskId -> comments
};

// Track double-press for vim-like 'gg'
let gFirstPressAt = 0;

function normalizeProgress(p) {
  if (typeof p !== 'number') return 0;
  const v = p > 1 ? p / 100 : p;
  return Math.max(0, Math.min(1, v));
}

function statusName(s) {
  return (
    {
      TODO: 'todo',
      IN_PROGRESS: 'in-progress',
      DONE: 'done',
      BLOCKED: 'blocked',
      CANCELLED: 'cancelled',
    }[s] || s || 'unknown'
  );
}

function formatAgo(ts) {
  if (!ts) return 'unknown';
  const d = new Date(ts);
  if (isNaN(d.getTime())) return 'unknown';
  const diff = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

async function fetchJSON(path) {
  const res = await fetch(`${API_BASE}${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

async function loadTasks() {
  const data = await fetchJSON('/api/graph');
  state.allTasks = (data.nodes || []).filter((n) => n.type === 'task');
  applyFiltersAndSort();
}

function applyFiltersAndSort() {
  const { searchQuery, allTasks } = state;
  let list = [...allTasks];

  if (searchQuery.trim()) {
    try {
      const fuse = new Fuse(list, {
        keys: ['name', 'description'],
        includeScore: true,
        threshold: 0.4,
      });
      list = fuse.search(searchQuery).map((r) => r.item);
    } catch {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (t) => (t.name || '').toLowerCase().includes(q) || (t.description || '').toLowerCase().includes(q)
      );
    }
  }

  // sort
  const sortId = sorts[state.sortIndex].id;
  list.sort((a, b) => {
    const at = new Date(a.updatedAt || a.lastModified || a.createdAt || a.created || 0).getTime();
    const bt = new Date(b.updatedAt || b.lastModified || b.createdAt || b.created || 0).getTime();
    const ap = normalizeProgress(a.progress || 0);
    const bp = normalizeProgress(b.progress || 0);

    switch (sortId) {
      case 'newest':
        return bt - at;
      case 'oldest':
        return at - bt;
      case 'progress-desc':
        return bp - ap;
      case 'progress-asc':
        return ap - bp;
      case 'status':
        return (a.status || '').localeCompare(b.status || '') || (a.name || '').localeCompare(b.name || '');
      case 'name':
        return (a.name || '').localeCompare(b.name || '');
      default:
        return 0;
    }
  });

  state.tasks = list;
  if (state.selected >= state.tasks.length) state.selected = Math.max(0, state.tasks.length - 1);
}

async function loadComments(taskId) {
  if (state.commentsCache.has(taskId)) return state.commentsCache.get(taskId);
  try {
    const comments = await fetchJSON(`/api/nodes/${taskId}/comments`);
    state.commentsCache.set(taskId, comments || []);
    return comments || [];
  } catch (e) {
    state.commentsCache.set(taskId, []);
    return [];
  }
}

function renderList() {
  const rows = state.tasks.map((t, idx) => {
    const mark = idx === state.selected ? '➤' : '·';
    const p = Math.round(normalizeProgress(t.progress || 0) * 100)
      .toString()
      .padStart(3, ' ');
    const status = statusName(t.status).padEnd(11, ' ');
    const name = (t.name || 'Unnamed Task');
    return `${mark} [${status}] ${p}%  ${name}`;
  });
  listBox.setContent(rows.join('\n'));
  ensureSelectedVisible();
}

function ensureSelectedVisible() {
  // Keep the selected line in view by adjusting scroll position
  try {
    if (typeof listBox.setScroll === 'function') {
      listBox.setScroll(state.selected);
    } else if (typeof listBox.scrollTo === 'function') {
      listBox.scrollTo(state.selected);
    }
  } catch {}
}

async function renderDetail() {
  detailBox.setContent('');
  const t = state.tasks[state.selected];
  if (!t) {
    detailBox.setContent('');
    return;
  }

  const p = Math.round(normalizeProgress(t.progress || 0) * 100);
  const updated = formatAgo(t.updatedAt || t.lastModified || t.createdAt || t.created);
  const header = `> ${t.name || 'Unnamed Task'}\n  status: ${statusName(t.status)}  progress: ${p}%  updated: ${updated}`;

  const comments = await loadComments(t.id);
  if (!comments.length) {
    detailBox.setContent(header + '\n\n  (no comments)');
    screen.render();
    return;
  }

  // Build markdown content from comments
  const md = comments
    .sort((a, b) => new Date(a.timestamp || a.created || 0) - new Date(b.timestamp || b.created || 0))
    .map((c) => {
      const author = c.author || 'unknown';
      const when = formatAgo(c.timestamp || c.created);
      const body = (c.content || '').trim();
      return `- ${author} · ${when}\n\n${body}`;
    })
    .join('\n\n---\n\n');

  renderMarkdownWithGlow(md)
    .then((ansi) => {
      detailBox.setContent(header + '\n\n' + indentLines(ansi, '  '));
      screen.render();
    })
    .catch(() => {
      // fallback to plain
      const plain = md.replace(/\r/g, '');
      detailBox.setContent(header + '\n\n' + indentLines(plain, '  '));
      screen.render();
    });
}

function indentLines(text, pad) {
  return text
    .split('\n')
    .map((l) => (l.length ? pad + l : l))
    .join('\n');
}

function renderStatus() {
  const sort = sorts[state.sortIndex].label;
  const q = state.searching ? ` /${state.searchQuery}` : '';
  statusBox.setContent(
    `Arrows/j,k: navigate  gg/G: top/bottom  s: sort(${sort})  /: search${q}  ` +
    `PgUp/PgDn, C-u/C-d, C-y/C-e: scroll detail  r: refresh  q: quit`
  );
}

function cycleSort() {
  state.sortIndex = (state.sortIndex + 1) % sorts.length;
  applyFiltersAndSort();
  renderList();
  renderStatus();
  renderDetail();
  screen.render();
}

function startSearch() {
  state.searching = true;
  state.searchQuery = '';
  renderStatus();
  screen.render();
}

function updateSearch(ch) {
  state.searchQuery += ch;
  applyFiltersAndSort();
  state.selected = 0;
  renderList();
  renderStatus();
  renderDetail();
  screen.render();
}

function backspaceSearch() {
  state.searchQuery = state.searchQuery.slice(0, -1);
  applyFiltersAndSort();
  state.selected = 0;
  renderList();
  renderStatus();
  renderDetail();
  screen.render();
}

function endSearch() {
  state.searching = false;
  renderStatus();
  screen.render();
}

function clearSearch() {
  state.searchQuery = '';
  applyFiltersAndSort();
  state.selected = 0;
  renderList();
  renderDetail();
  renderStatus();
  screen.render();
}

function up() {
  if (state.selected > 0) {
    state.selected--;
    renderList();
    renderDetail();
    screen.render();
  }
}

function down() {
  if (state.selected < state.tasks.length - 1) {
    state.selected++;
    renderList();
    renderDetail();
    screen.render();
  }
}

function goTop() {
  state.selected = 0;
  renderList();
  renderDetail();
  screen.render();
}

function goBottom() {
  state.selected = Math.max(0, state.tasks.length - 1);
  renderList();
  renderDetail();
  screen.render();
}

function renderError(err) {
  listBox.setContent('Error loading tasks. Ensure the web server is running on http://localhost:3000');
  detailBox.setContent(String(err));
  screen.render();
}

function hasGlow() {
  return new Promise((resolve) => {
    const p = spawn('glow', ['-v']);
    let ok = false;
    p.on('spawn', () => (ok = true));
    p.on('error', () => resolve(false));
    p.on('close', () => resolve(ok));
  });
}

async function renderMarkdownWithGlow(markdown) {
  const available = await hasGlow();
  if (!available) throw new Error('glow not available');
  return new Promise((resolve, reject) => {
    const p = spawn('glow', ['-s', 'dark', '-']);
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => (out += d.toString('utf8')));
    p.stderr.on('data', (d) => (err += d.toString('utf8')));
    p.on('close', (code) => {
      if (code === 0) resolve(out);
      else reject(new Error(err || `glow exited ${code}`));
    });
    p.stdin.write(markdown);
    p.stdin.end();
  });
}

// Blessed UI setup
const screen = blessed.screen({
  smartCSR: true,
  title: 'Tasks · Terminal',
});

const listBox = blessed.box({
  top: 0,
  left: 0,
  width: '50%',
  height: '100%-1',
  tags: false,
  keys: true,
  mouse: true,
  scrollable: true,
  alwaysScroll: true,
  scrollbar: { ch: ' ', inverse: true },
  style: { fg: 'white', bg: 'black' },
});

const detailBox = blessed.box({
  top: 0,
  left: '50%',
  width: '50%',
  height: '100%-1',
  tags: false,
  keys: true,
  mouse: true,
  scrollable: true,
  alwaysScroll: true,
  padding: { left: 1, right: 1 },
  scrollbar: { ch: ' ', inverse: true },
  style: { fg: 'white', bg: 'black' },
});

const statusBox = blessed.box({
  bottom: 0,
  left: 0,
  width: '100%',
  height: 1,
  style: { fg: 'black', bg: 'white' },
});

screen.append(listBox);
screen.append(detailBox);
screen.append(statusBox);

renderStatus();
screen.render();

// Key bindings
screen.key(['up', 'k'], up);
screen.key(['down', 'j'], down);

// Vim-like gg / G
screen.key(['g'], () => {
  const now = Date.now();
  if (now - gFirstPressAt < 400) {
    // second 'g' quickly -> go top
    gFirstPressAt = 0;
    goTop();
  } else {
    gFirstPressAt = now;
  }
});
screen.key(['G'], goBottom);

screen.key(['s'], cycleSort);
screen.key(['r'], async () => {
  try {
    await loadTasks();
    renderList();
    await renderDetail();
  } catch (e) {
    renderError(e);
  }
});

screen.key(['/', 'C-/'], startSearch);
screen.key(['escape'], () => {
  if (state.searching) {
    state.searching = false;
    clearSearch();
  }
});

screen.key(['backspace'], () => {
  if (state.searching) backspaceSearch();
});

screen.key(['enter'], () => {
  if (state.searching) endSearch();
});

// Detail pane scrolling
const PAGE_LINES = 10;
screen.key(['pageup'], () => { detailBox.scroll(-PAGE_LINES); screen.render(); });
screen.key(['pagedown'], () => { detailBox.scroll(PAGE_LINES); screen.render(); });
screen.key(['C-u'], () => { detailBox.scroll(-PAGE_LINES); screen.render(); });
screen.key(['C-d'], () => { detailBox.scroll(PAGE_LINES); screen.render(); });
screen.key(['C-y'], () => { detailBox.scroll(-1); screen.render(); });
screen.key(['C-e'], () => { detailBox.scroll(1); screen.render(); });

screen.key(['q', 'C-c'], () => process.exit(0));

screen.on('keypress', (_, key) => {
  if (state.searching && key && key.full && key.full.length === 1) {
    updateSearch(key.full);
  }
});

// Initial load
(async () => {
  try {
    await loadTasks();
    renderList();
    await renderDetail();
    renderStatus();
    screen.render();
  } catch (e) {
    renderError(e);
  }
})();

