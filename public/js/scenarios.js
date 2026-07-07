(function () {
  let appState = null;
  let chart = null;
  let savedScenarios = [];
  let compareSelection = [];
  let lastResult = null;

  function checkedValues(containerId) {
    return Array.from(document.querySelectorAll(`#${containerId} input[type="checkbox"]:checked`)).map((el) => el.value);
  }

  function currentParams() {
    return {
      tariffPct: Number(document.getElementById('ctl-tariff').value),
      lithiumPct: Number(document.getElementById('ctl-lithium').value),
      copperPct: Number(document.getElementById('ctl-copper').value),
      laborPct: Number(document.getElementById('ctl-labor').value),
      freightSurchargePct: Number(document.getElementById('ctl-freight').value),
      demandSpikePct: Number(document.getElementById('ctl-demand').value),
      supplierShutdowns: checkedValues('ctl-suppliers'),
      laneClosures: checkedValues('ctl-lanes'),
      disruptionDurationDays: Number(document.getElementById('ctl-duration').value),
      horizonWeeks: Number(document.getElementById('ctl-horizon').value)
    };
  }

  function syncSliderLabels() {
    document.getElementById('val-tariff').textContent = `${document.getElementById('ctl-tariff').value}%`;
    document.getElementById('val-lithium').textContent = `${document.getElementById('ctl-lithium').value}%`;
    document.getElementById('val-copper').textContent = `${document.getElementById('ctl-copper').value}%`;
    document.getElementById('val-labor').textContent = `${document.getElementById('ctl-labor').value}%`;
    document.getElementById('val-freight').textContent = `${document.getElementById('ctl-freight').value}%`;
    document.getElementById('val-duration').textContent = `${document.getElementById('ctl-duration').value}d`;

    const demand = Number(document.getElementById('ctl-demand').value);
    document.getElementById('val-demand').textContent = `${demand > 0 ? '+' : ''}${demand}%`;
    document.getElementById('label-demand').textContent = demand < 0 ? 'Demand contraction' : demand > 0 ? 'Demand spike' : 'Demand change';
  }

  function populateSelectors() {
    const supplierContainer = document.getElementById('ctl-suppliers');
    appState.nodes
      .filter((n) => n.type === 'supplier')
      .forEach((n) => {
        const label = document.createElement('label');
        label.className = 'flex items-center gap-2 text-sm cursor-pointer';
        label.innerHTML = `<input type="checkbox" value="${UI.escapeHtml(n.id)}" class="accent-cyan" /> ${UI.escapeHtml(n.name)}`;
        supplierContainer.appendChild(label);
      });

    const laneContainer = document.getElementById('ctl-lanes');
    appState.lanes.forEach((l) => {
      const label = document.createElement('label');
      label.className = 'flex items-center gap-2 text-sm cursor-pointer';
      label.innerHTML = `<input type="checkbox" value="${UI.escapeHtml(l.id)}" class="accent-cyan" /> ${UI.escapeHtml(l.from)} → ${UI.escapeHtml(l.to)} <span class="text-muted">(${UI.escapeHtml(l.mode)})</span>`;
      laneContainer.appendChild(label);
    });
  }

  function renderChart(totals) {
    const ctx = document.getElementById('impact-chart');
    const data = {
      labels: ['COGS', 'Logistics', 'Inventory Carry'],
      datasets: [
        {
          label: 'Cost impact (USD)',
          data: [totals.cogsImpact, totals.logisticsImpact, totals.inventoryCarryImpact],
          backgroundColor: ['#F0554D', '#F5A524', '#38C8DE'],
          borderRadius: 6
        }
      ]
    };
    if (chart) {
      chart.data = data;
      chart.update();
      return;
    }
    chart = new Chart(ctx, {
      type: 'bar',
      data,
      options: {
        animation: { duration: 700, easing: 'easeOutCubic' },
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: '#8FA1BF' }, grid: { color: '#1E2A44' } },
          y: { ticks: { color: '#8FA1BF' }, grid: { color: '#1E2A44' } }
        }
      }
    });
  }

  function renderSummary(result) {
    document.getElementById('sum-total').textContent = UI.formatUsd(result.totals.totalImpact);
    document.getElementById('sum-cogs').textContent = UI.formatUsd(result.totals.cogsImpact);
    document.getElementById('sum-logistics').textContent = UI.formatUsd(result.totals.logisticsImpact);
    document.getElementById('sum-margin').textContent = `${result.totals.marginPointsImpact} pts`;
    document.getElementById('chart-horizon-label').textContent = `Cost Impact by Category (${result.horizonWeeks}-week horizon)`;
  }

  function renderSkuTable(result) {
    const tbody = document.getElementById('sku-tbody');
    tbody.innerHTML = result.topSkus
      .map(
        (s) => `
      <tr>
        <td class="py-2">${UI.escapeHtml(s.name)}</td>
        <td class="py-2 text-muted">${UI.escapeHtml(s.productLine)}</td>
        <td class="py-2 text-right font-mono-num">${UI.formatUsd(s.cogsImpact)}</td>
        <td class="py-2 text-right font-mono-num">${UI.formatUsd(s.logisticsImpact)}</td>
        <td class="py-2 text-right font-mono-num">${UI.formatUsd(s.inventoryCarryImpact)}</td>
        <td class="py-2 text-right font-mono-num text-critical">${UI.formatUsd(s.totalImpact)}</td>
      </tr>`
      )
      .join('') || `<tr><td colspan="6" class="py-4 text-center text-muted">No impact for the current parameters.</td></tr>`;
  }

  function recommendationCardHtml(m) {
    return `
      <div class="card p-3.5">
        <div class="flex items-center justify-between mb-1.5">
          <span class="font-head font-semibold text-sm">${UI.escapeHtml(m.title)}</span>
          <span class="badge border border-cyan/40 text-cyan">#${m.rank}</span>
        </div>
        <p class="text-xs text-muted mb-3">${UI.escapeHtml(m.description)}</p>
        <div class="grid grid-cols-3 gap-2 text-center">
          <div><div class="text-[10px] text-muted uppercase">Cost</div><div class="font-mono-num text-sm text-warning">${UI.formatUsd(m.costUsd)}</div></div>
          <div><div class="text-[10px] text-muted uppercase">Averted</div><div class="font-mono-num text-sm text-success">${UI.formatUsd(m.avertedUsd)}</div></div>
          <div><div class="text-[10px] text-muted uppercase">Lead Time</div><div class="font-mono-num text-sm">${m.leadTimeDays}d</div></div>
        </div>
        <div class="text-xs text-muted mt-2">Confidence: <span class="font-mono-num text-ink">${Math.round(m.confidence * 100)}%</span></div>
      </div>
    `;
  }

  function renderRecommendations(result) {
    const list = document.getElementById('recommendations-list');
    const recs = result.recommendations || [];
    list.innerHTML = recs.length
      ? recs.map(recommendationCardHtml).join('')
      : '<div class="text-sm text-muted">This combination of shocks has no material impact — no actions recommended.</div>';
  }

  async function runSimulation() {
    const btn = document.getElementById('run-btn');
    btn.disabled = true;
    try {
      const params = currentParams();
      const result = await Api.whatif(params);
      lastResult = result;
      renderChart(result.totals);
      renderSummary(result);
      renderSkuTable(result);
      renderRecommendations(result);
      UI.toast('Simulation complete.', 'success');
    } catch (err) {
      UI.toast(err.message || 'Simulation failed', 'error');
    } finally {
      btn.disabled = false;
    }
  }

  function setCheckedValues(containerId, values) {
    const set = new Set(values || []);
    document.querySelectorAll(`#${containerId} input[type="checkbox"]`).forEach((el) => {
      el.checked = set.has(el.value);
    });
  }

  function loadParamsIntoControls(params) {
    document.getElementById('ctl-tariff').value = params.tariffPct || 0;
    document.getElementById('ctl-lithium').value = params.lithiumPct || 0;
    document.getElementById('ctl-copper').value = params.copperPct || 0;
    document.getElementById('ctl-labor').value = params.laborPct || 0;
    document.getElementById('ctl-freight').value = params.freightSurchargePct || 0;
    document.getElementById('ctl-demand').value = params.demandSpikePct || 0;
    document.getElementById('ctl-duration').value = params.disruptionDurationDays || 14;
    document.getElementById('ctl-horizon').value = params.horizonWeeks || 4;
    setCheckedValues('ctl-suppliers', params.supplierShutdowns);
    setCheckedValues('ctl-lanes', params.laneClosures);
    syncSliderLabels();
  }

  function renderSavedList() {
    const list = document.getElementById('saved-list');
    if (!savedScenarios.length) {
      list.innerHTML = '<div class="text-sm text-muted">No saved scenarios yet.</div>';
      return;
    }
    list.innerHTML = savedScenarios
      .map(
        (s) => `
      <div class="flex items-center justify-between border border-border rounded-lg px-3 py-2.5">
        <label class="flex items-center gap-3 flex-1 cursor-pointer">
          <input type="checkbox" class="compare-check" data-id="${UI.escapeHtml(s.id)}" ${compareSelection.includes(s.id) ? 'checked' : ''} />
          <div>
            <div class="text-sm">${UI.escapeHtml(s.name)}</div>
            <div class="text-xs text-muted font-mono-num">${new Date(s.createdAt).toLocaleString()} · ${UI.formatUsd(s.result.totals.totalImpact)} impact</div>
          </div>
        </label>
        <button class="btn-ghost rerun-btn" data-id="${UI.escapeHtml(s.id)}">Re-run</button>
      </div>`
      )
      .join('');

    list.querySelectorAll('.rerun-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const scenario = savedScenarios.find((s) => s.id === btn.dataset.id);
        if (scenario) {
          loadParamsIntoControls(scenario.params);
          runSimulation();
        }
      });
    });
    list.querySelectorAll('.compare-check').forEach((chk) => {
      chk.addEventListener('change', () => {
        const id = chk.dataset.id;
        if (chk.checked) {
          if (compareSelection.length >= 2) {
            chk.checked = false;
            UI.toast('You can compare up to two scenarios at a time.', 'warning');
            return;
          }
          compareSelection.push(id);
        } else {
          compareSelection = compareSelection.filter((x) => x !== id);
        }
        renderCompare();
      });
    });
  }

  function renderCompare() {
    const view = document.getElementById('compare-view');
    if (compareSelection.length !== 2) {
      view.classList.add('hidden');
      view.innerHTML = '';
      return;
    }
    const [a, b] = compareSelection.map((id) => savedScenarios.find((s) => s.id === id));
    view.classList.remove('hidden');
    const rows = [
      ['COGS', a.result.totals.cogsImpact, b.result.totals.cogsImpact],
      ['Logistics', a.result.totals.logisticsImpact, b.result.totals.logisticsImpact],
      ['Inventory Carry', a.result.totals.inventoryCarryImpact, b.result.totals.inventoryCarryImpact],
      ['Total Impact', a.result.totals.totalImpact, b.result.totals.totalImpact],
      ['Margin Hit (pts)', a.result.totals.marginPointsImpact, b.result.totals.marginPointsImpact]
    ];
    view.innerHTML = `
      <div class="border-t border-border pt-4">
        <table class="w-full text-sm">
          <thead class="text-muted text-xs uppercase">
            <tr><th class="text-left py-2">Metric</th><th class="text-right py-2">${UI.escapeHtml(a.name)}</th><th class="text-right py-2">${UI.escapeHtml(b.name)}</th></tr>
          </thead>
          <tbody class="divide-y divide-border">
            ${rows.map(([label, av, bv]) => `<tr><td class="py-2">${UI.escapeHtml(label)}</td><td class="py-2 text-right font-mono-num">${typeof av === 'number' && label.includes('pts') ? av + ' pts' : UI.formatUsd(av)}</td><td class="py-2 text-right font-mono-num">${typeof bv === 'number' && label.includes('pts') ? bv + ' pts' : UI.formatUsd(bv)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  async function saveScenario() {
    const nameInput = document.getElementById('scenario-name');
    const name = nameInput.value.trim();
    if (!name) {
      UI.toast('Give the scenario a name first.', 'warning');
      return;
    }
    try {
      const params = currentParams();
      const res = await Api.saveScenario(name, params);
      savedScenarios = res.scenarios;
      renderSavedList();
      nameInput.value = '';
      UI.toast(`Scenario "${name}" saved.`, 'success');
    } catch (err) {
      UI.toast(err.message || 'Failed to save scenario', 'error');
    }
  }

  function applyNodeIdFromQuery() {
    const params = new URLSearchParams(window.location.search);
    const nodeId = params.get('nodeId');
    if (!nodeId) return;
    const checkbox = document.querySelector(`#ctl-suppliers input[value="${CSS.escape(nodeId)}"]`);
    if (checkbox) {
      checkbox.checked = true;
      UI.toast('Pre-filled supplier shutdown from selected alert.', 'info');
    }
  }

  async function init() {
    await UI.initPage();
    document.getElementById('recommendations-header').innerHTML = UI.aiBadge('AI Recommended Actions');
    try {
      appState = await Api.getState();
      populateSelectors();
      applyNodeIdFromQuery();
    } catch (err) {
      UI.toast('Failed to load supply chain state', 'error');
    }

    try {
      const res = await Api.getScenarios();
      savedScenarios = res.scenarios;
      renderSavedList();
    } catch (err) {
      // non-fatal
    }

    ['ctl-tariff', 'ctl-lithium', 'ctl-copper', 'ctl-labor', 'ctl-freight', 'ctl-demand', 'ctl-duration'].forEach((id) => {
      document.getElementById(id).addEventListener('input', syncSliderLabels);
    });

    document.getElementById('run-btn').addEventListener('click', runSimulation);
    document.getElementById('save-btn').addEventListener('click', saveScenario);

    await runSimulation();
  }

  init();
})();
