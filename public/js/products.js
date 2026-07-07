(function () {
  let appState = null;
  let selectedId = null;
  let sortCol = null;
  let sortDir = 'asc';

  function supplierName(id) {
    const n = appState.nodes.find((n) => n.id === id);
    return n ? n.name : id;
  }

  function connectedLanes(sku) {
    return appState.lanes.filter((l) => l.skuIds.includes(sku.id));
  }

  function connectedPOs(sku) {
    return appState.purchaseOrders.filter((po) => po.skuId === sku.id);
  }

  function populateLineFilter() {
    const lines = Array.from(new Set(appState.skus.map((s) => s.productLine))).sort();
    const sel = document.getElementById('filter-line');
    lines.forEach((line) => {
      const opt = document.createElement('option');
      opt.value = line;
      opt.textContent = line;
      sel.appendChild(opt);
    });
  }

  function applyFiltersAndSort() {
    const line = document.getElementById('filter-line').value;
    const search = document.getElementById('filter-search').value.trim().toLowerCase();

    let rows = appState.skus.filter((s) => {
      if (line && s.productLine !== line) return false;
      if (search && !s.name.toLowerCase().includes(search)) return false;
      return true;
    });

    if (sortCol) {
      rows.sort((a, b) => {
        let av = a[sortCol];
        let bv = b[sortCol];
        if (typeof av === 'string') {
          av = av.toLowerCase();
          bv = bv.toLowerCase();
        }
        if (av < bv) return sortDir === 'asc' ? -1 : 1;
        if (av > bv) return sortDir === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return rows;
  }

  function renderTable() {
    const rows = applyFiltersAndSort();
    const tbody = document.getElementById('products-tbody');
    const empty = document.getElementById('products-empty');

    if (!rows.length) {
      tbody.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }
    empty.classList.add('hidden');

    tbody.innerHTML = rows
      .map((s) => {
        const singleSourced = s.bomSuppliers.length === 1;
        return `
      <tr class="hover:bg-white/5 cursor-pointer transition-colors ${s.id === selectedId ? 'bg-cyan/10' : ''}" data-id="${UI.escapeHtml(s.id)}">
        <td class="px-4 py-3">${UI.escapeHtml(s.name)}${singleSourced ? ' <span class="badge border border-critical/50 text-critical ml-1">Single-sourced</span>' : ''}</td>
        <td class="px-4 py-3 text-muted">${UI.escapeHtml(s.productLine)}</td>
        <td class="px-4 py-3 text-right font-mono-num">${UI.formatUsd(s.unitCost)}</td>
        <td class="px-4 py-3 text-right font-mono-num">${UI.formatUsd(s.revenuePerWeek)}</td>
        <td class="px-4 py-3 text-right font-mono-num">${s.daysSafetyStock}d</td>
        <td class="px-4 py-3 text-muted">${s.bomSuppliers.map((id) => UI.escapeHtml(supplierName(id))).join(', ')}</td>
      </tr>`;
      })
      .join('');

    tbody.querySelectorAll('tr').forEach((tr) => {
      tr.addEventListener('click', () => {
        selectedId = tr.dataset.id;
        renderTable();
        renderDetail();
      });
    });
  }

  function exposureBar(label, pct) {
    return `
      <div>
        <div class="flex justify-between text-xs text-muted mb-1"><span>${UI.escapeHtml(label)}</span><span class="font-mono-num text-ink">${pct}%</span></div>
        <div class="h-1.5 w-full rounded-full bg-bg border border-border overflow-hidden">
          <div class="h-full bg-cyan" style="width: ${pct}%"></div>
        </div>
      </div>`;
  }

  function poStatusColor(status) {
    const map = { in_transit: '#38C8DE', at_port: '#F5A524', delayed: '#F0554D', delivered: '#3ECF8E' };
    return map[status] || '#8FA1BF';
  }

  function renderDetail() {
    const panel = document.getElementById('product-detail');
    const sku = appState.skus.find((s) => s.id === selectedId);
    if (!sku) {
      panel.innerHTML = '<div class="text-sm text-muted">Select a product to see its full breakdown.</div>';
      return;
    }

    const singleSourced = sku.bomSuppliers.length === 1;
    const lanes = connectedLanes(sku);
    const pos = connectedPOs(sku);
    const openValue = pos.filter((p) => p.status !== 'delivered').reduce((sum, p) => sum + p.valueUsd, 0);
    const exposure = sku.commodityExposure || { lithiumPct: 0, copperPct: 0 };

    panel.innerHTML = `
      <div class="flex items-start justify-between mb-4">
        <div>
          <div class="text-xs text-muted uppercase tracking-wide">${UI.escapeHtml(sku.productLine)}</div>
          <h2 class="font-head text-lg font-semibold mt-1">${UI.escapeHtml(sku.name)}</h2>
        </div>
        ${singleSourced ? '<span class="badge border border-critical/50 text-critical">Single-sourced</span>' : ''}
      </div>

      <div class="grid grid-cols-3 gap-3 mb-4">
        <div class="card p-3"><div class="text-xs text-muted">Unit Cost</div><div class="font-mono-num text-lg mt-1">${UI.formatUsd(sku.unitCost)}</div></div>
        <div class="card p-3"><div class="text-xs text-muted">Revenue/Week</div><div class="font-mono-num text-lg mt-1">${UI.formatUsd(sku.revenuePerWeek)}</div></div>
        <div class="card p-3"><div class="text-xs text-muted">Safety Stock</div><div class="font-mono-num text-lg mt-1">${sku.daysSafetyStock}d</div></div>
      </div>

      <div class="mb-4 space-y-2">
        <div class="text-xs text-muted uppercase tracking-wide mb-1">Commodity Exposure</div>
        ${exposureBar('Lithium', exposure.lithiumPct)}
        ${exposureBar('Copper', exposure.copperPct)}
      </div>

      <div class="mb-4">
        <div class="text-xs text-muted uppercase tracking-wide mb-2">BOM Suppliers (${sku.bomSuppliers.length})</div>
        <div class="flex flex-wrap gap-1.5">
          ${sku.bomSuppliers.map((id) => `<span class="badge border border-border text-ink">${UI.escapeHtml(supplierName(id))}</span>`).join('')}
        </div>
      </div>

      <div class="mb-4">
        <div class="text-xs text-muted uppercase tracking-wide mb-2">Connected Lanes (${lanes.length})</div>
        <div class="space-y-1.5">
          ${lanes.map((l) => `<div class="text-sm border border-border rounded-lg px-3 py-2 flex justify-between"><span>${UI.escapeHtml(l.from)} → ${UI.escapeHtml(l.to)}</span><span class="text-xs text-muted font-mono-num">${l.mode} · ${l.transitDays}d</span></div>`).join('') || '<div class="text-sm text-muted">No connected lanes.</div>'}
        </div>
      </div>

      <div>
        <div class="flex items-center justify-between mb-2">
          <div class="text-xs text-muted uppercase tracking-wide">Purchase Orders (${pos.length})</div>
          <span class="text-xs text-muted">Open value: <span class="font-mono-num text-ink">${UI.formatUsd(openValue)}</span></span>
        </div>
        <div class="space-y-1.5">
          ${pos.map((p) => `<div class="text-sm border border-border rounded-lg px-3 py-2 flex items-center justify-between"><span class="font-mono-num">${UI.escapeHtml(p.id)}</span><span class="badge" style="color:${poStatusColor(p.status)}; border:1px solid ${poStatusColor(p.status)};">${UI.escapeHtml(p.status)}</span></div>`).join('') || '<div class="text-sm text-muted">No purchase orders for this product.</div>'}
        </div>
      </div>
    `;
  }

  async function init() {
    await UI.initPage();
    try {
      appState = await Api.getState();
      populateLineFilter();
      renderTable();
    } catch (err) {
      UI.toast('Failed to load product data', 'error');
    }

    document.getElementById('filter-line').addEventListener('change', renderTable);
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
