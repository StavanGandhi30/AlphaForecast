function fmtUsd(n) {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

function buildExecutiveBrief(state) {
  const disruptionsByType = {};
  for (const entry of state.auditLog) {
    disruptionsByType[entry.type] = (disruptionsByType[entry.type] || 0) + 1;
  }

  const lines = [];
  lines.push('# AlphaForecast — Executive Brief');
  lines.push('');
  lines.push(`_Generated ${new Date().toISOString()} for ${state.meta.company} (${state.meta.revenue} revenue)_`);
  lines.push('');
  lines.push('## Key Metrics');
  lines.push('');
  lines.push(`- Simulated costs averted (YTD): ${fmtUsd(state.kpis.costsAvertedYtd)}`);
  lines.push(`- Disruptions handled: ${state.kpis.disruptionsHandled}`);
  lines.push(`- Mean time to detect: ${state.kpis.meanTimeToDetectHours} hours`);
  lines.push(`- Mean time to mitigate: ${state.kpis.meanTimeToMitigateHours} hours`);
  lines.push('');
  lines.push('## Active Alerts');
  lines.push('');
  const activeAlerts = state.events.filter((e) => e.status !== 'resolved').slice(0, 10);
  if (activeAlerts.length === 0) {
    lines.push('_No active alerts._');
  } else {
    lines.push('| Severity | Type | Title | Source | Confidence |');
    lines.push('|---|---|---|---|---|');
    for (const e of activeAlerts) {
      lines.push(`| ${e.severity} | ${e.type} | ${e.title} | ${e.source} | ${Math.round(e.confidence * 100)}% |`);
    }
  }
  lines.push('');
  lines.push('## Mitigation Audit Log');
  lines.push('');
  if (state.auditLog.length === 0) {
    lines.push('_No mitigations have been applied yet._');
  } else {
    lines.push('| Applied At | Mitigation | Cost | Averted |');
    lines.push('|---|---|---|---|');
    for (const entry of state.auditLog.slice(0, 20)) {
      lines.push(`| ${entry.appliedAt} | ${entry.title} | ${fmtUsd(entry.costUsd)} | ${fmtUsd(entry.avertedUsd)} |`);
    }
  }
  lines.push('');
  lines.push('## Network Snapshot');
  lines.push('');
  lines.push('| Node | Type | Status | Utilization | OTIF |');
  lines.push('|---|---|---|---|---|');
  for (const n of state.nodes) {
    lines.push(`| ${n.name} | ${n.type} | ${n.status} | ${n.utilizationPct}% | ${n.otifPct}% |`);
  }
  lines.push('');

  return lines.join('\n');
}

module.exports = { buildExecutiveBrief };
