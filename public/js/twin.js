(function () {
  let appState = null;
  let currentBlast = null;
  let currentMitigations = [];

  const STATUS_STROKE = {
    operational: '#38C8DE',
    watch: '#F5A524',
    disrupted: '#F0554D',
    recovering: '#3ECF8E'
  };

  const NODE_RADIUS = { port: 9, hub: 9, plant: 8, dc: 7, supplier: 6 };

  const LANE_MODE_DASH = { ocean: '7,5', air: '3,5', rail: '9,3', truck: '5,5' };

  function laneColor(lane) {
    if (lane.status === 'disrupted') return '#F0554D';
    if (lane.status === 'rerouted') return '#3ECF8E';
    return '#8FA1BF';
  }

  function nodeColor(node) {
    return STATUS_STROKE[node.status] || STATUS_STROKE.operational;
  }

  function svgEl(tag, attrs) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
    return el;
  }

  // Most nodes render at their true projected lat/lon. A couple of same-metro
  // facility pairs (Chicago plant/DC, Mexico City plant/supplier) carry a
  // small renderDx/renderDy nudge so they don't sit exactly on top of each
  // other at world-map scale — see the comment in generate-seed.js.
  function renderX(node) {
    return node.x + (node.renderDx || 0);
  }
  function renderY(node) {
    return node.y + (node.renderDy || 0);
  }

  const LABEL_ANCHORS = {
    below: (r) => ({ dx: 0, dy: r + 13, textAnchor: 'middle' }),
    above: (r) => ({ dx: 0, dy: -(r + 6), textAnchor: 'middle' }),
    left: (r) => ({ dx: -(r + 5), dy: 3, textAnchor: 'end' }),
    right: (r) => ({ dx: r + 5, dy: 3, textAnchor: 'start' }),
    'above-left': (r) => ({ dx: -(r + 4), dy: -(r + 4), textAnchor: 'end' }),
    'below-right': (r) => ({ dx: r + 4, dy: r + 13, textAnchor: 'start' })
  };

  function labelPlacement(node, r) {
    const fn = LABEL_ANCHORS[node.labelAnchor] || LABEL_ANCHORS.below;
    return fn(r);
  }

  function renderMap() {
    const container = document.getElementById('map-container');
    if (!container || !appState) return;

    const svg = svgEl('svg', {
      viewBox: '0 0 1000 500',
      class: 'w-full h-full',
      preserveAspectRatio: 'xMidYMid meet'
    });

    const defs = svgEl('defs', {});
    const glow = svgEl('filter', { id: 'glow', x: '-100%', y: '-100%', width: '300%', height: '300%' });
    glow.innerHTML = '<feGaussianBlur stdDeviation="4" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>';
    defs.appendChild(glow);
    svg.appendChild(defs);

    const ocean = svgEl('rect', { x: 0, y: 0, width: 1000, height: 500, fill: '#0B1220' });
    svg.appendChild(ocean);

    if (window.WORLD_MAP_PATH) {
      const land = svgEl('path', {
        d: window.WORLD_MAP_PATH,
        fill: '#16223A',
        stroke: '#233150',
        'stroke-width': 0.75
      });
      svg.appendChild(land);
    }

    const nodesById = new Map(appState.nodes.map((n) => [n.id, n]));
    const laneGroup = svgEl('g', { id: 'lane-group' });
    for (const lane of appState.lanes) {
      const from = nodesById.get(lane.from);
      const to = nodesById.get(lane.to);
      if (!from || !to) continue;
      const line = svgEl('line', {
        id: `lane-${lane.id}`,
        x1: renderX(from), y1: renderY(from), x2: renderX(to), y2: renderY(to),
        stroke: laneColor(lane),
        'stroke-width': lane.status === 'disrupted' ? 2.4 : 1.6,
        'stroke-dasharray': LANE_MODE_DASH[lane.mode] || '6,4',
        opacity: '0.75',
        class: 'animate-dash'
      });
      laneGroup.appendChild(line);
    }
    svg.appendChild(laneGroup);

    const nodeGroup = svgEl('g', { id: 'node-group' });
    for (const node of appState.nodes) {
      const g = svgEl('g', { id: `node-${node.id}`, class: 'cursor-pointer node-group-el', 'data-node-id': node.id });
      const r = NODE_RADIUS[node.type] || 7;
      const cx = renderX(node);
      const cy = renderY(node);

      if (node.status === 'disrupted') {
        const ring = svgEl('circle', {
          cx, cy, r: r,
          fill: 'none', stroke: '#F0554D', 'stroke-width': 2,
          class: 'animate-pulseRing', style: 'transform-origin: center; transform-box: fill-box;'
        });
        g.appendChild(ring);
      }

      const circle = svgEl('circle', {
        cx, cy, r: r,
        fill: '#111A2C',
        stroke: nodeColor(node),
        'stroke-width': 2,
        filter: node.status === 'disrupted' ? 'url(#glow)' : ''
      });
      g.appendChild(circle);

      const dot = svgEl('circle', { cx, cy, r: r * 0.35, fill: nodeColor(node) });
      g.appendChild(dot);

      const { dx, dy, textAnchor } = labelPlacement(node, r);
      const label = svgEl('text', {
        x: cx + dx, y: cy + dy,
        'text-anchor': textAnchor,
        class: 'font-mono-num',
        fill: '#8FA1BF',
        style: 'font-size: 9px;'
      });
      label.textContent = node.name;
      g.appendChild(label);

      g.addEventListener('click', () => openNodeDrawer(node.id));
      nodeGroup.appendChild(g);
    }
    svg.appendChild(nodeGroup);

    container.innerHTML = '';
    container.appendChild(svg);
  }

  function updateKpis() {
    if (!appState) return;
    document.getElementById('kpi-costs-averted').textContent = UI.formatUsd(appState.kpis.costsAvertedYtd);
    const activeAlerts = appState.events.filter((e) => e.status !== 'resolved').length;
    document.getElementById('kpi-active-alerts').textContent = UI.formatNum(activeAlerts);
    document.getElementById('kpi-suppliers').textContent = UI.formatNum(
      appState.nodes.filter((n) => n.type === 'supplier').length
    );
    document.getElementById('kpi-disruptions').textContent = UI.formatNum(appState.kpis.disruptionsHandled);

    const avgOtif = appState.nodes.reduce((s, n) => s + n.otifPct, 0) / appState.nodes.length;
    const disruptedCount = appState.nodes.filter((n) => n.status === 'disrupted').length;
    const health = Math.max(0, Math.min(100, Math.round(avgOtif - disruptedCount * 12)));
    document.getElementById('network-health-pct').textContent = `${health}%`;
    const bar = document.getElementById('network-health-bar');
    bar.style.width = `${health}%`;
    bar.className = `h-full transition-all duration-700 ${health > 80 ? 'bg-success' : health > 55 ? 'bg-warning' : 'bg-critical'}`;
  }

  function severityDot(sev) {
    const map = { info: 'bg-cyan', watch: 'bg-warning', warning: 'bg-warning', critical: 'bg-critical' };
    return map[sev] || 'bg-muted';
  }

  async function refreshEventFeed() {
    const feedEl = document.getElementById('event-feed');
    if (!feedEl) return;
    try {
      const { events } = await Api.getEvents();
      const recent = events.slice(0, 25);
      feedEl.innerHTML = recent
        .map(
          (e) => `
        <div class="border border-border rounded-lg p-2.5 hover:border-cyan/50 transition-colors">
          <div class="flex items-start gap-2">
            <span class="mt-1 h-2 w-2 rounded-full ${severityDot(e.severity)} shrink-0"></span>
            <div class="flex-1 min-w-0">
              <div class="text-sm text-ink leading-snug">${UI.escapeHtml(e.title)}</div>
              <div class="text-xs text-muted mt-0.5 font-mono-num">${UI.escapeHtml(e.source)} · ${UI.timeAgo(e.timestamp)}</div>
            </div>
          </div>
        </div>`
        )
        .join('');
      if (appState) {
        appState.events = events;
        updateKpis();
      }
    } catch (err) {
      feedEl.innerHTML = `<div class="text-sm text-critical">Failed to load signals.</div>`;
    }
  }

  function poNode(po) {
    if (!appState) return '';
    const origin = appState.nodes.find((n) => n.id === po.originNodeId);
    const dest = appState.nodes.find((n) => n.id === po.destNodeId);
    return `${origin ? origin.name : po.originNodeId} → ${dest ? dest.name : po.destNodeId}`;
  }

  function openNodeDrawer(nodeId) {
    const node = appState.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    const lanes = appState.lanes.filter((l) => l.from === nodeId || l.to === nodeId);
    const pos = appState.purchaseOrders.filter((p) => p.originNodeId === nodeId || p.destNodeId === nodeId);
    const events = appState.events.filter((e) => e.relatedNodeIds && e.relatedNodeIds.includes(nodeId)).slice(0, 5);

    const content = document.getElementById('node-drawer-content');
    content.innerHTML = `
      <div class="flex items-start justify-between mb-4">
        <div>
          <div class="text-xs text-muted uppercase tracking-wide">${UI.escapeHtml(node.type)}${node.tier ? ` · Tier ${node.tier}` : ''}</div>
          <h2 class="font-head text-xl font-semibold mt-1">${UI.escapeHtml(node.name)}</h2>
          <span class="badge mt-2" style="color:${nodeColor(node)}; border:1px solid ${nodeColor(node)};">${UI.escapeHtml(node.status)}</span>
        </div>
        <button id="close-drawer" class="btn-ghost px-2 py-1">✕</button>
      </div>

      <div class="grid grid-cols-2 gap-3 mb-5">
        <div class="card p-3"><div class="text-xs text-muted">Utilization</div><div class="font-mono-num text-lg mt-1">${node.utilizationPct}%</div></div>
        <div class="card p-3"><div class="text-xs text-muted">OTIF</div><div class="font-mono-num text-lg mt-1">${node.otifPct}%</div></div>
      </div>

      <div class="mb-5">
        <div class="text-xs text-muted uppercase tracking-wide mb-2">Connected Lanes (${lanes.length})</div>
        <div class="space-y-1.5">
          ${lanes.map((l) => `<div class="text-sm border border-border rounded-lg px-3 py-2 flex items-center justify-between"><span>${UI.escapeHtml(l.from)} → ${UI.escapeHtml(l.to)}</span><span class="text-xs text-muted font-mono-num">${l.mode} · ${l.transitDays}d</span></div>`).join('') || '<div class="text-sm text-muted">No connected lanes.</div>'}
        </div>
      </div>

      <div class="mb-5">
        <div class="text-xs text-muted uppercase tracking-wide mb-2">Purchase Orders (${pos.length})</div>
        <div class="space-y-1.5">
          ${pos.slice(0, 8).map((p) => `<div class="text-sm border border-border rounded-lg px-3 py-2"><div class="flex justify-between"><span class="font-mono-num">${UI.escapeHtml(p.id)}</span><span class="badge text-xs" style="color:${p.status === 'delayed' ? '#F0554D' : '#8FA1BF'}">${UI.escapeHtml(p.status)}</span></div><div class="text-xs text-muted mt-1">${UI.escapeHtml(poNode(p))}</div></div>`).join('') || '<div class="text-sm text-muted">No purchase orders at this node.</div>'}
        </div>
      </div>

      <div>
        <div class="text-xs text-muted uppercase tracking-wide mb-2">Recent Events</div>
        <div class="space-y-1.5">
          ${events.map((e) => `<div class="text-sm border border-border rounded-lg px-3 py-2">${UI.escapeHtml(e.title)}<div class="text-xs text-muted mt-1">${UI.timeAgo(e.timestamp)}</div></div>`).join('') || '<div class="text-sm text-muted">No recent events for this node.</div>'}
        </div>
      </div>
    `;
    document.getElementById('close-drawer').addEventListener('click', closeNodeDrawer);
    document.getElementById('node-drawer').classList.remove('translate-x-full');
    document.getElementById('drawer-backdrop').classList.remove('opacity-0', 'pointer-events-none');
  }

  function closeNodeDrawer() {
    document.getElementById('node-drawer').classList.add('translate-x-full');
    document.getElementById('drawer-backdrop').classList.add('opacity-0', 'pointer-events-none');
  }

  function animateCount(el, to, formatFn, duration = 900) {
    const from = 0;
    const start = performance.now();
    function step(now) {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = from + (to - from) * eased;
      el.textContent = formatFn(value);
      if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function mitigationCardHtml(m) {
    return `
      <div class="card p-3.5" data-mitigation-id="${UI.escapeHtml(m.id)}">
        <div class="flex items-center justify-between mb-1.5">
          <span class="font-head font-semibold text-sm">${UI.escapeHtml(m.title)}</span>
          <span class="badge border border-cyan/40 text-cyan">#${m.rank}</span>
        </div>
        <p class="text-xs text-muted mb-3">${UI.escapeHtml(m.description)}</p>
        <div class="grid grid-cols-3 gap-2 mb-3 text-center">
          <div><div class="text-[10px] text-muted uppercase">Cost</div><div class="font-mono-num text-sm text-warning">${UI.formatUsd(m.costUsd)}</div></div>
          <div><div class="text-[10px] text-muted uppercase">Averted</div><div class="font-mono-num text-sm text-success">${UI.formatUsd(m.avertedUsd)}</div></div>
          <div><div class="text-[10px] text-muted uppercase">Lead Time</div><div class="font-mono-num text-sm">${m.leadTimeDays}d</div></div>
        </div>
        <div class="flex items-center justify-between">
          <span class="text-xs text-muted">Confidence: <span class="font-mono-num text-ink">${Math.round(m.confidence * 100)}%</span></span>
          <button class="btn-primary apply-mitigation-btn" data-mitigation-id="${UI.escapeHtml(m.id)}">Apply</button>
        </div>
      </div>
    `;
  }

  function renderImpactPanel() {
    const content = document.getElementById('impact-panel-content');
    if (!currentBlast) {
      content.innerHTML = '';
      return;
    }
    content.innerHTML = `
      <div class="flex items-start justify-between mb-4">
        <div>
          <div class="text-xs text-muted uppercase tracking-wide">Blast Radius</div>
          <h2 class="font-head text-xl font-semibold mt-1">${UI.escapeHtml(currentBlast.scenarioName)}</h2>
        </div>
        <button id="close-impact" class="btn-ghost px-2 py-1">✕</button>
      </div>

      <div class="grid grid-cols-2 gap-3 mb-5">
        <div class="card p-3"><div class="text-xs text-muted">Revenue at Risk</div><div id="impact-revenue" class="font-mono-num text-lg text-critical mt-1">$0</div></div>
        <div class="card p-3"><div class="text-xs text-muted">Orders Delayed</div><div id="impact-orders" class="font-mono-num text-lg mt-1">0</div></div>
        <div class="card p-3"><div class="text-xs text-muted">Est. Delay</div><div class="font-mono-num text-lg mt-1">${currentBlast.delayDays}d</div></div>
        <div class="card p-3"><div class="text-xs text-muted">SKUs Affected</div><div class="font-mono-num text-lg mt-1">${currentBlast.affectedSkuIds.length}</div></div>
      </div>

      <div class="mb-5">
        <div class="text-xs text-muted uppercase tracking-wide mb-2">Top Impacted SKUs</div>
        <div class="space-y-1.5">
          ${currentBlast.skuImpacts.slice(0, 5).map((s) => `<div class="text-sm border border-border rounded-lg px-3 py-2 flex justify-between"><span>${UI.escapeHtml(s.name)}</span><span class="font-mono-num text-critical">${UI.formatUsd(s.revenueAtRisk)}</span></div>`).join('')}
        </div>
      </div>

      <div>
        <div class="mb-2">${UI.aiBadge('AI Recommended Actions')}</div>
        <div id="mitigation-cards" class="space-y-3">
          ${currentMitigations.length ? currentMitigations.map(mitigationCardHtml).join('') : '<div class="text-sm text-muted">All recommended actions have been applied.</div>'}
        </div>
      </div>
    `;
    document.getElementById('close-impact').addEventListener('click', closeImpactPanel);
    content.querySelectorAll('.apply-mitigation-btn').forEach((btn) => {
      btn.addEventListener('click', () => applyMitigation(btn.dataset.mitigationId));
    });

    animateCount(document.getElementById('impact-revenue'), currentBlast.revenueAtRisk, (v) => UI.formatUsd(v));
    animateCount(document.getElementById('impact-orders'), currentBlast.ordersDelayed, (v) => Math.round(v).toString());
  }

  function openImpactPanel() {
    document.getElementById('impact-panel').classList.remove('translate-x-full');
  }
  function closeImpactPanel() {
    document.getElementById('impact-panel').classList.add('translate-x-full');
  }

  async function injectDisruption(scenarioId) {
    const injectBtn = document.getElementById('inject-btn');
    injectBtn.disabled = true;
    try {
      const res = await Api.disrupt(scenarioId);
      appState = res.state;
      currentBlast = res.blastRadius;
      currentMitigations = res.mitigations;
      UI.toast(`${res.blastRadius.scenarioName} injected — $${UI.formatNum(res.blastRadius.revenueAtRisk)} revenue at risk.`, 'error');
      renderMap();
      updateKpis();
      renderImpactPanel();
      openImpactPanel();
      const targetEl = document.getElementById(`node-${res.blastRadius.targetNodeId}`);
      if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (err) {
      UI.toast(err.message || 'Failed to inject disruption', 'error');
    } finally {
      injectBtn.disabled = false;
    }
  }

  async function applyMitigation(mitigationId) {
    try {
      const res = await Api.mitigate(mitigationId);
      appState = res.state;
      currentMitigations = currentMitigations.filter((m) => m.id !== mitigationId);
      UI.toast(`${res.appliedMitigation.title} applied — ${UI.formatUsd(res.appliedMitigation.avertedUsd)} averted.`, 'success');
      renderMap();
      updateKpis();
      renderImpactPanel();
    } catch (err) {
      UI.toast(err.message || 'Failed to apply mitigation', 'error');
    }
  }

  async function resetDemo() {
    try {
      appState = await Api.reset();
      currentBlast = null;
      currentMitigations = [];
      closeImpactPanel();
      closeNodeDrawer();
      renderMap();
      updateKpis();
      await refreshEventFeed();
      UI.toast('Demo data reset to seed state.', 'info');
    } catch (err) {
      UI.toast(err.message || 'Failed to reset', 'error');
    }
  }

  async function init() {
    await UI.initPage();
    try {
      appState = await Api.getState();
      renderMap();
      updateKpis();
    } catch (err) {
      UI.toast('Failed to load supply chain state.', 'error');
    }
    await refreshEventFeed();
    setInterval(refreshEventFeed, 5000);

    document.getElementById('inject-btn').addEventListener('click', () => {
      const scenarioId = document.getElementById('disrupt-select').value;
      injectDisruption(scenarioId);
    });
    document.getElementById('reset-btn').addEventListener('click', resetDemo);
    document.getElementById('drawer-backdrop').addEventListener('click', () => {
      closeNodeDrawer();
    });

    document.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === '1') injectDisruption('rotterdam-strike');
      if (e.key === '0') resetDemo();
    });
  }

  init();
})();
