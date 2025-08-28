// Terminal-style minimal tasks renderer
(function(){
  const term = document.getElementById('term');

  function write(text) {
    term.textContent = text; // keep it raw like a terminal
  }

  function append(text) {
    term.textContent += text;
  }

  function esc(s) {
    return (s ?? '').replace(/\u001b\[[0-9;]*m/g, ''); // strip any ansi if present
  }

  function normalizeProgress(p) {
    if (typeof p !== 'number') return 0;
    return Math.min(p > 1 ? p/100 : p, 1);
  }

  function statusName(s) {
    return {
      TODO: 'todo',
      IN_PROGRESS: 'in-progress',
      DONE: 'done',
      BLOCKED: 'blocked',
      CANCELLED: 'cancelled'
    }[s] || (s || 'unknown');
  }

  function timeAgo(ts) {
    if (!ts) return 'unknown';
    try {
      const d = new Date(ts);
      const diff = Math.floor((Date.now() - d.getTime())/1000);
      if (diff < 60) return `${diff}s ago`;
      if (diff < 3600) return `${Math.floor(diff/60)}m ago`;
      if (diff < 86400) return `${Math.floor(diff/3600)}h ago`;
      return `${Math.floor(diff/86400)}d ago`;
    } catch { return 'unknown'; }
  }

  async function load() {
    try {
      write('');
      const res = await fetch('/api/graph');
      const data = await res.json();
      const tasks = (data.nodes || []).filter(n => n.type === 'task');

      // For each task, get comments
      for (let i = 0; i < tasks.length; i++) {
        const t = tasks[i];
        const progressPct = Math.round(normalizeProgress(t.progress||0)*100);
        const updated = t.updatedAt || t.lastModified || t.createdAt || t.created;

        // Task header line
        append(`> ${esc(t.name)||'Unnamed Task'}\n`);
        append(`  status: ${statusName(t.status)}  progress: ${progressPct}%  updated: ${timeAgo(updated)}\n`);

        // Comments
        try {
          const cr = await fetch(`/api/nodes/${t.id}/comments`);
          const comments = cr.ok ? await cr.json() : [];
          if (!comments.length) {
            append(`  (no comments)\n`);
          } else {
            // oldest-first for chronological reading
            comments.sort((a,b)=> new Date(a.timestamp||a.created||0) - new Date(b.timestamp||b.created||0));
            for (const c of comments) {
              const author = esc(c.author || 'unknown');
              const when = timeAgo(c.timestamp || c.created);
              append(`  - ${author} · ${when}\n`);
              // keep content minimal; render plain text indented
              const lines = String(c.content||'').split(/\r?\n/);
              for (const line of lines) {
                if (line.trim().length === 0) { append(`    \n`); continue; }
                append(`    ${esc(line)}\n`);
              }
            }
          }
        } catch (e) {
          append(`  (failed to load comments)\n`);
        }

        if (i < tasks.length - 1) {
          append(`\n`); // spacer between tasks
        }
      }

      if (!tasks.length) {
        write('> no tasks found');
      }
    } catch (e) {
      write('> error: failed to load tasks');
    }
  }

  load();
})();

