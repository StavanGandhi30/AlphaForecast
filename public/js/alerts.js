(function () {
  let allEvents = [];
  let selectedId = null;
  let sortCol = 'timestamp';
  let sortDir = 'desc';

  const SEVERITY_ORDER = { critical: 3, warning: 2, watch: 1, info: 0 };

  function severityDot(sev) {
    const map = { info: 'bg-cyan', watch: 'bg-warning', warning: 'bg-warning', critical: 'bg-critical' };
    return map[sev] || 'bg-muted';
  }

  function statusBadgeColor(status) {
    const map = { new: '#38C8DE', ack: '#F5A524', resolved: '#3ECF8E' };
    return map[status] || '#8FA1BF';
  }

  function applyFiltersAndSort() {
    const severity = document.getElementById('filter-severity').value;
    const status = document.getElementById('filter-status').value;
    const type = document.getElementById('filter-type').value;
    const search = document.getElementById('filter-search').value.trim().toLowerCase();

    let rows = allEvents.filter((e) => {
      if (severity && e.severity !== severity) return false;
      if (status && e.status !== status) return false;
      if (type && e.type !== type) return false;
      if (search && !e.title.toLowerCase().includes(search)) return false;
      return true;
    });

    rows.sort((a, b) => {
      let av, bv;
      if (sortCol === 'severity') {
        av = SEVERITY_ORDER[a.severity] ?? 0;
        bv = SEVERITY_ORDER[b.severity] ?? 0;
      } else if (sortCol === 'timestamp') {
        av = new Date(a.timestamp).getTime();
        bv = new Date(b.timestamp).getTime();
      } else {
        av = String(a[sortCol] ?? '').toLowerCase();
        bv = String(b[sortCol] ?? '').toLowerCase();
      }
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });

    return rows;
  }

  function renderTable() {
    const rows = applyFiltersAndSort();
    const tbody = document.getElementById('alerts-tbody');
    const empty = document.getElementById('alerts-empty');

    if (!rows.length) {
      tbody.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }
    empty.classList.add('hidden');

    tbody.innerHTML = rows
      .map(
        (e) => `
      <tr class="hover:bg-white/5 cursor-pointer transition-colors ${e.id === selectedId ? 'bg-cyan/10' : ''}" data-id="${UI.escapeHtml(e.id)}">
        <td class="px-4 py-3"><span class="flex items-center gap-2"><span class="h-2 w-2 rounded-full ${severityDot(e.severity)}"></span>${UI.escapeHtml(e.severity)}</span></td>
        <td class="px-4 py-3 text-muted">${UI.escapeHtml(e.type)}</td>
        <td class="px-4 py-3 max-w-[320px] truncate">${UI.escapeHtml(e.title)}</td>
        <td class="px-4 py-3 text-muted font-mono-num text-xs">${UI.escapeHtml(e.source)}</td>
        <td class="px-4 py-3 font-mono-num">${Math.round(e.confidence * 100)}%</td>
        <td class="px-4 py-3 font-mono-num text-xs text-muted">${UI.timeAgo(e.timestamp)}</td>
        <td class="px-4 py-3"><span class="badge" style="color:${statusBadgeColor(e.status)}; border:1px solid ${statusBadgeColor(e.status)};">${UI.escapeHtml(e.status)}</span></td>
      </tr>`
      )
      .join('');

    tbody.querySelectorAll('tr').forEach((tr) => {
      tr.addEventListener('click', () => {
        selectedId = tr.dataset.id;
        renderTable();
        renderDetail();
      });
    });
  }

  async function refreshState() {
    try {
      const state = await Api.getState();
      window.__afState = state;
    } catch {
      // ignore, detail panel will just show node ids
    }
  }

  function nodeName(nodeId) {
    const state = window.__afState;
    if (!state) return nodeId;
    const n = state.nodes.find((n) => n.id === nodeId);
    return n ? n.name : nodeId;
  }

  function renderDetail() {
    const panel = document.getElementById('alert-detail');
    const alert = allEvents.find((e) => e.id === selectedId);
    if (!alert) {
      panel.innerHTML = '<div class="text-sm text-muted">Select an alert to see details.</div>';
      return;
    }

    panel.innerHTML = `
      <div class="flex items-start justify-between mb-3">
        <div>
          <div class="text-xs text-muted uppercase tracking-wide">${UI.escapeHtml(alert.type)}</div>
          <h2 class="font-head text-lg font-semibold mt-1">${UI.escapeHtml(alert.title)}</h2>
        </div>
        <span class="badge" style="color:${statusBadgeColor(alert.status)}; border:1px solid ${statusBadgeColor(alert.status)};">${UI.escapeHtml(alert.status)}</span>
      </div>
      <p class="text-sm text-muted mb-4">${UI.escapeHtml(alert.summary)}</p>

      <div class="grid grid-cols-2 gap-3 mb-4">
        <div class="card p-3"><div class="text-xs text-muted">Confidence</div><div class="font-mono-num text-lg mt-1">${Math.round(alert.confidence * 100)}%</div></div>
        <div class="card p-3"><div class="text-xs text-muted">Detected</div><div class="font-mono-num text-sm mt-1">${UI.timeAgo(alert.timestamp)}</div></div>
      </div>

      <div class="mb-4">
        <div class="text-xs text-muted uppercase tracking-wide mb-2">Affected Entities</div>
        <div class="flex flex-wrap gap-1.5">
          ${(alert.relatedNodeIds && alert.relatedNodeIds.length)
            ? alert.relatedNodeIds.map((id) => `<span class="badge border border-border text-ink">${UI.escapeHtml(nodeName(id))}</span>`).join('')
            : '<span class="text-sm text-muted">No specific entities linked.</span>'}
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <a href="scenarios.html${alert.relatedNodeIds && alert.relatedNodeIds[0] ? `?nodeId=${encodeURIComponent(alert.relatedNodeIds[0])}` : ''}" class="btn-ghost">Run in Scenarios</a>
        <button id="ack-btn" class="btn-ghost" ${alert.status !== 'new' ? 'disabled' : ''}>Acknowledge</button>
        <button id="resolve-btn" class="btn-primary" ${alert.status === 'resolved' ? 'disabled' : ''}>Resolve</button>
      </div>
    `;

    const ackBtn = document.getElementById('ack-btn');
    const resolveBtn = document.getElementById('resolve-btn');
    if (ackBtn) ackBtn.addEventListener('click', () => updateAlertStatus(alert.id, 'ack'));
    if (resolveBtn) resolveBtn.addEventListener('click', () => updateAlertStatus(alert.id, 'resolve'));
  }

  async function updateAlertStatus(id, action) {
    try {
      const res = action === 'ack' ? await Api.ackAlert(id) : await Api.resolveAlert(id);
      const idx = allEvents.findIndex((e) => e.id === id);
      if (idx >= 0) allEvents[idx] = res.event;
      renderTable();
      renderDetail();
      UI.toast(`Alert ${action === 'ack' ? 'acknowledged' : 'resolved'}.`, 'success');
    } catch (err) {
      UI.toast(err.message || 'Failed to update alert', 'error');
    }
  }

  async function refreshEvents() {
    try {
      const { events } = await Api.getEvents();
      allEvents = events;
      renderTable();
      if (selectedId) renderDetail();
    } catch (err) {
      UI.toast('Failed to load alerts', 'error');
    }
  }

  async function init() {
    await UI.initPage();
    refreshState();
    refreshEvents();
    setInterval(refreshEvents, 5000);

    ['filter-severity', 'filter-status', 'filter-type'].forEach((id) => {
      document.getElementById(id).addEventListener('change', renderTable);
    });
    document.getElementById('filter-search').addEventListener('input', renderTable);

    document.querySelectorAll('.sortable').forEach((th) => {
      th.addEventListener('click', () => {
        const col = th.dataset.sort;
        if (sortCol === col) {
          sortDir = sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          sortCol = col;
          sortDir = 'asc';
        }
        renderTable();
      });
    });
  }

  init();
})();
