(function () {
  let appState = null;
  let suppliers = [];
  let selectedId = null;

  function computeSpend(node) {
    const lanes = appState.lanes.filter((l) => l.from === node.id);
    let annual = 0;
    for (const lane of lanes) {
      const skus = lane.skuIds.map((id) => appState.skus.find((s) => s.id === id)).filter(Boolean);
      const avgUnitCost = skus.length ? skus.reduce((s, sku) => s + sku.unitCost, 0) / skus.length : 0;
      annual += lane.weeklyVolumeUnits * avgUnitCost * 52;
    }
    return Math.round(annual);
  }

  function singleSourcedSkus(node) {
    return appState.skus.filter((s) => s.bomSuppliers.length === 1 && s.bomSuppliers[0] === node.id);
  }

  function openAlertCount(node) {
    return appState.events.filter((e) => e.status !== 'resolved' && e.relatedNodeIds && e.relatedNodeIds.includes(node.id)).length;
  }

  function computeRisk(node) {
    const alerts = openAlertCount(node);
    const otifGap = 100 - node.otifPct;
    const singleSource = singleSourcedSkus(node).length;
    const raw = alerts * 8 + otifGap * 1.2 + singleSource * 10;
    return {
      score: Math.max(0, Math.min(100, Math.round(raw))),
      alerts,
      otifGap: Math.round(otifGap * 10) / 10,
      singleSource
    };
  }

  function riskColor(score) {
    if (score >= 55) return '#F0554D';
    if (score >= 30) return '#F5A524';
    return '#3ECF8E';
  }

  function buildSuppliers() {
    suppliers = appState.nodes
      .filter((n) => n.type === 'supplier')
      .map((n) => ({ node: n, spend: computeSpend(n), risk: computeRisk(n) }))
      .sort((a, b) => b.risk.score - a.risk.score);
  }

  function renderTable() {
    const tbody = document.getElementById('suppliers-tbody');
    tbody.innerHTML = suppliers
      .map(
        (s) => `
      <tr class="hover:bg-white/5 cursor-pointer transition-colors ${s.node.id === selectedId ? 'bg-cyan/10' : ''}" data-id="${UI.escapeHtml(s.node.id)}">
        <td class="px-4 py-3">${UI.escapeHtml(s.node.name)}${s.risk.singleSource > 0 ? ' <span class=\"badge border border-critical/50 text-critical ml-1\">SPOF</span>' : ''}</td>
        <td class="px-4 py-3 text-muted">${UI.escapeHtml(s.node.region)}</td>
        <td class="px-4 py-3 text-muted">Tier ${s.node.tier}</td>
        <td class="px-4 py-3 text-right font-mono-num">${UI.formatUsd(s.spend)}</td>
        <td class="px-4 py-3 text-right font-mono-num">${s.node.otifPct}%</td>
        <td class="px-4 py-3 text-right"><span class="badge" style="color:${riskColor(s.risk.score)}; border:1px solid ${riskColor(s.risk.score)};">${s.risk.score}</span></td>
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

  function renderDetail() {
    const panel = document.getElementById('supplier-detail');
    const entry = suppliers.find((s) => s.node.id === selectedId);
    if (!entry) {
      panel.innerHTML = '<div class="text-sm text-muted">Select a supplier to see its risk breakdown.</div>';
      return;
    }
    const { node, risk, spend } = entry;
    const lanes = appState.lanes.filter((l) => l.from === node.id || l.to === node.id);
    const skus = appState.skus.filter((s) => s.bomSuppliers.includes(node.id));
    const events = appState.events.filter((e) => e.relatedNodeIds && e.relatedNodeIds.includes(node.id)).slice(0, 6);

    panel.innerHTML = `
      <div class="flex items-start justify-between mb-4">
        <div>
          <div class="text-xs text-muted uppercase tracking-wide">Tier ${node.tier} · ${UI.escapeHtml(node.region)}</div>
          <h2 class="font-head text-lg font-semibold mt-1">${UI.escapeHtml(node.name)}</h2>
        </div>
        <span class="badge" style="color:${riskColor(risk.score)}; border:1px solid ${riskColor(risk.score)};">Risk ${risk.score}</span>
      </div>

      ${risk.singleSource > 0 ? `<div class="card p-3 border-critical/40 mb-4 text-sm text-critical">⚠ Single point of failure for ${risk.singleSource} SKU${risk.singleSource > 1 ? 's' : ''}.</div>` : ''}

      <div class="mb-4">
        <div class="text-xs text-muted uppercase tracking-wide mb-2">Risk Score Breakdown</div>
        <div class="space-y-1.5 text-sm">
          <div class="flex justify-between border border-border rounded-lg px-3 py-2"><span>Open alerts</span><span class="font-mono-num">${risk.alerts} × 8</span></div>
          <div class="flex justify-between border border-border rounded-lg px-3 py-2"><span>OTIF gap</span><span class="font-mono-num">${risk.otifGap} × 1.2</span></div>
          <div class="flex justify-between border border-border rounded-lg px-3 py-2"><span>Single-sourced SKUs</span><span class="font-mono-num">${risk.singleSource} × 10</span></div>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-3 mb-4">
        <div class="card p-3"><div class="text-xs text-muted">Annual Spend</div><div class="font-mono-num text-lg mt-1">${UI.formatUsd(spend)}</div></div>
        <div class="card p-3"><div class="text-xs text-muted">Utilization</div><div class="font-mono-num text-lg mt-1">${node.utilizationPct}%</div></div>
      </div>

      <div class="mb-4">
        <div class="text-xs text-muted uppercase tracking-wide mb-2">Connected SKUs (${skus.length})</div>
        <div class="flex flex-wrap gap-1.5">
          ${skus.map((s) => `<span class="badge border border-border text-ink">${UI.escapeHtml(s.name)}</span>`).join('') || '<span class="text-sm text-muted">None</span>'}
        </div>
      </div>

      <div class="mb-4">
        <div class="text-xs text-muted uppercase tracking-wide mb-2">Connected Lanes (${lanes.length})</div>
        <div class="space-y-1.5">
          ${lanes.map((l) => `<div class="text-sm border border-border rounded-lg px-3 py-2 flex justify-between"><span>${UI.escapeHtml(l.from)} → ${UI.escapeHtml(l.to)}</span><span class="text-xs text-muted font-mono-num">${l.mode}</span></div>`).join('')}
        </div>
      </div>

      <div>
        <div class="text-xs text-muted uppercase tracking-wide mb-2">Event History</div>
        <div class="space-y-1.5">
          ${events.map((e) => `<div class="text-sm border border-border rounded-lg px-3 py-2">${UI.escapeHtml(e.title)}<div class="text-xs text-muted mt-1">${UI.timeAgo(e.timestamp)}</div></div>`).join('') || '<div class="text-sm text-muted">No recorded events.</div>'}
        </div>
      </div>
    `;
  }

  async function init() {
    await UI.initPage();
    try {
      appState = await Api.getState();
      buildSuppliers();
      renderTable();
    } catch (err) {
      UI.toast('Failed to load supplier data', 'error');
    }
  }

  init();
})();
