(function () {
  function typeColor(type) {
    const map = {
      weather: '#38C8DE',
      commodity: '#F5A524',
      tariff: '#F0554D',
      labor: '#3ECF8E',
      geopolitical: '#8FA1BF',
      news: '#6E7FA3'
    };
    return map[type] || '#8FA1BF';
  }

  function renderStats(state) {
    document.getElementById('stat-averted').textContent = UI.formatUsd(state.kpis.costsAvertedYtd);
    document.getElementById('stat-disruptions').textContent = UI.formatNum(state.kpis.disruptionsHandled);
    document.getElementById('stat-mttd').textContent = `${state.kpis.meanTimeToDetectHours}h`;
    document.getElementById('stat-mttm').textContent = `${state.kpis.meanTimeToMitigateHours}h`;
  }

  function renderAvertedChart(state) {
    const ctx = document.getElementById('chart-averted');
    const chronological = [...state.auditLog].reverse();
    const hint = document.getElementById('averted-hint');

    let labels, values;
    if (chronological.length === 0) {
      hint.classList.remove('hidden');
      labels = ['Start of session'];
      values = [state.kpis.costsAvertedYtd];
    } else {
      hint.classList.add('hidden');
      const net = chronological.reduce((sum, e) => sum + (e.avertedUsd - e.costUsd), 0);
      let running = state.kpis.costsAvertedYtd - net;
      labels = ['Baseline'];
      values = [running];
      for (const entry of chronological) {
        running += entry.avertedUsd - entry.costUsd;
        labels.push(new Date(entry.appliedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
        values.push(running);
      }
    }

    new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Costs averted (USD)',
            data: values,
            borderColor: '#3ECF8E',
            backgroundColor: 'rgba(62,207,142,0.15)',
            fill: true,
            tension: 0.35,
            pointRadius: 3
          }
        ]
      },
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

  function renderByTypeChart(state) {
    const ctx = document.getElementById('chart-by-type');
    const counts = {};
    for (const e of state.events) counts[e.type] = (counts[e.type] || 0) + 1;
    const labels = Object.keys(counts);
    const values = labels.map((l) => counts[l]);
    const colors = labels.map(typeColor);

    new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{ label: 'Events', data: values, backgroundColor: colors, borderRadius: 6 }]
      },
      options: {
        animation: { duration: 700, easing: 'easeOutCubic' },
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: '#8FA1BF' }, grid: { display: false } },
          y: { ticks: { color: '#8FA1BF' }, grid: { color: '#1E2A44' } }
        }
      }
    });
  }

  function renderAuditLog(state) {
    const tbody = document.getElementById('audit-tbody');
    const empty = document.getElementById('audit-empty');
    if (!state.auditLog.length) {
      tbody.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }
    empty.classList.add('hidden');
    tbody.innerHTML = state.auditLog
      .map(
        (e) => `
      <tr>
        <td class="py-2 font-mono-num text-xs text-muted">${new Date(e.appliedAt).toLocaleString()}</td>
        <td class="py-2">${UI.escapeHtml(e.title)}</td>
        <td class="py-2 text-muted">${UI.escapeHtml(e.type)}</td>
        <td class="py-2 text-right font-mono-num text-warning">${UI.formatUsd(e.costUsd)}</td>
        <td class="py-2 text-right font-mono-num text-success">${UI.formatUsd(e.avertedUsd)}</td>
      </tr>`
      )
      .join('');
  }

  async function init() {
    await UI.initPage();
    try {
      const state = await Api.getState();
      renderStats(state);
      renderAvertedChart(state);
      renderByTypeChart(state);
      renderAuditLog(state);
    } catch (err) {
      UI.toast('Failed to load report data', 'error');
    }

    document.getElementById('export-btn').addEventListener('click', () => {
      window.location.href = '/api/report/export';
      UI.toast('Preparing executive brief download…', 'info');
    });
  }

  init();
})();
