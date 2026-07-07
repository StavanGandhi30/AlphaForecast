const http = require('http');
const fs = require('fs');
const path = require('path');

const { Router } = require('./lib/router');
const { serveStatic } = require('./lib/serve-static');
const { readJsonBody } = require('./lib/body');
const { send } = require('./lib/send');
const state = require('./lib/state');
const { generateAmbientEvent } = require('./lib/ambient-events');
const { buildExecutiveBrief } = require('./lib/report');
const { propagate } = require('./engine/propagate');
const { whatif } = require('./engine/whatif');
const { generateMitigations, generateWhatifMitigations } = require('./engine/mitigations');

function runWhatif(params, s) {
  const result = whatif(params || {}, s);
  result.recommendations = generateWhatifMitigations(result.params, result, s);
  return result;
}

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const CSS_PATH = path.join(PUBLIC_DIR, 'css', 'styles.css');
if (!fs.existsSync(CSS_PATH)) {
  console.warn('\n[alphaforecast] public/css/styles.css is missing.');
  console.warn('[alphaforecast] Run `npm run build` before `npm start`.\n');
}

let nextId = 1;
function genId(prefix) {
  return `${prefix}-${Date.now()}-${nextId++}`;
}

const router = new Router();

router.get('/api/state', (req, res) => {
  send(res, 200, state.get());
});

router.get('/api/events', (req, res) => {
  const s = state.get();
  const events = [...s.events].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  send(res, 200, { events });
});

router.post('/api/disrupt', async (req, res) => {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return send(res, err.statusCode || 400, { error: err.message });
  }
  const { scenarioId } = body;
  if (!scenarioId) return send(res, 400, { error: 'scenarioId is required' });

  const s = state.get();
  let blastRadius;
  try {
    blastRadius = propagate(scenarioId, s);
  } catch (err) {
    return send(res, err.statusCode || 400, { error: err.message });
  }
  const mitigations = generateMitigations(blastRadius, s);

  state.mutate((st) => {
    st.lastBlastRadius = blastRadius;
    st.lastMitigations = mitigations;

    for (const nodeId of blastRadius.affectedNodeIds) {
      const node = st.nodes.find((n) => n.id === nodeId);
      if (!node) continue;
      node.status = nodeId === blastRadius.targetNodeId ? 'disrupted' : 'watch';
    }
    for (const laneId of blastRadius.affectedLaneIds) {
      const lane = st.lanes.find((l) => l.id === laneId);
      if (lane) lane.status = 'disrupted';
    }
    if (blastRadius.type === 'node') {
      for (const poId of blastRadius.affectedPOIds) {
        const po = st.purchaseOrders.find((p) => p.id === poId);
        if (po && po.status !== 'delivered') po.status = 'delayed';
      }
    }

    st.events.unshift({
      id: genId('EVT-INJ'),
      type: blastRadius.type === 'tariff' ? 'tariff' : 'news',
      title: `Disruption injected: ${blastRadius.scenarioName}`,
      summary: `A ${blastRadius.scenarioName} scenario was injected. Estimated revenue at risk: $${blastRadius.revenueAtRisk.toLocaleString('en-US')}.`,
      source: 'AlphaForecast Simulation',
      severity: blastRadius.severity,
      confidence: 1,
      relatedNodeIds: blastRadius.targetNodeId ? [blastRadius.targetNodeId] : [],
      timestamp: new Date().toISOString(),
      status: 'new'
    });

    st.kpis.disruptionsHandled += 1;
  });

  send(res, 200, { blastRadius, mitigations, state: state.get() });
});

router.post('/api/mitigate', async (req, res) => {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return send(res, err.statusCode || 400, { error: err.message });
  }
  const { mitigationId } = body;
  const s = state.get();
  const mitigation = (s.lastMitigations || []).find((m) => m.id === mitigationId);
  if (!mitigation) return send(res, 404, { error: 'Mitigation not found. Inject a disruption first.' });

  state.mutate((st) => {
    st.kpis.costsAvertedYtd += mitigation.avertedUsd - mitigation.costUsd;

    st.auditLog.unshift({
      id: genId('AUD'),
      mitigationId: mitigation.id,
      type: mitigation.type,
      title: mitigation.title,
      costUsd: mitigation.costUsd,
      avertedUsd: mitigation.avertedUsd,
      scenarioId: st.lastBlastRadius ? st.lastBlastRadius.scenarioId : null,
      appliedAt: new Date().toISOString()
    });

    if (st.lastBlastRadius) {
      for (const nodeId of st.lastBlastRadius.affectedNodeIds) {
        const node = st.nodes.find((n) => n.id === nodeId);
        if (node) node.status = 'operational';
      }
      for (const laneId of st.lastBlastRadius.affectedLaneIds) {
        const lane = st.lanes.find((l) => l.id === laneId);
        if (lane) lane.status = mitigation.type === 'reroute' ? 'rerouted' : 'operational';
      }
      for (const poId of st.lastBlastRadius.affectedPOIds) {
        const po = st.purchaseOrders.find((p) => p.id === poId);
        if (po && po.status === 'delayed') po.status = 'in_transit';
      }
    }

    st.lastMitigations = st.lastMitigations.filter((m) => m.id !== mitigationId);

    st.events.unshift({
      id: genId('EVT-MIT'),
      type: 'news',
      title: `Mitigation applied: ${mitigation.title}`,
      summary: `${mitigation.title} was applied, averting an estimated $${mitigation.avertedUsd.toLocaleString('en-US')} at a cost of $${mitigation.costUsd.toLocaleString('en-US')}.`,
      source: 'AlphaForecast Simulation',
      severity: 'info',
      confidence: 1,
      relatedNodeIds: [],
      timestamp: new Date().toISOString(),
      status: 'resolved'
    });
  });

  send(res, 200, { appliedMitigation: mitigation, state: state.get() });
});

router.post('/api/whatif', async (req, res) => {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return send(res, err.statusCode || 400, { error: err.message });
  }
  const s = state.get();
  const result = runWhatif(body, s);
  send(res, 200, result);
});

router.get('/api/scenarios', (req, res) => {
  send(res, 200, { scenarios: state.get().savedScenarios });
});

router.post('/api/scenarios', async (req, res) => {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return send(res, err.statusCode || 400, { error: err.message });
  }
  const name = (body.name || '').trim();
  if (!name) return send(res, 400, { error: 'name is required' });
  const params = body.params || {};

  const s = state.get();
  const result = runWhatif(params, s);

  const saved = {
    id: genId('SCN'),
    name,
    params,
    result,
    createdAt: new Date().toISOString()
  };

  state.mutate((st) => {
    st.savedScenarios.unshift(saved);
  });

  send(res, 201, { scenario: saved, scenarios: state.get().savedScenarios });
});

router.post('/api/alerts/:id/ack', async (req, res, params) => {
  const s = state.get();
  const event = s.events.find((e) => e.id === params.id);
  if (!event) return send(res, 404, { error: 'Alert not found' });
  state.mutate(() => {
    event.status = 'ack';
  });
  send(res, 200, { event });
});

router.post('/api/alerts/:id/resolve', async (req, res, params) => {
  const s = state.get();
  const event = s.events.find((e) => e.id === params.id);
  if (!event) return send(res, 404, { error: 'Alert not found' });
  state.mutate(() => {
    event.status = 'resolved';
  });
  send(res, 200, { event });
});

router.post('/api/reset', (req, res) => {
  const fresh = state.reset();
  send(res, 200, fresh);
});

router.get('/api/report/export', (req, res) => {
  const s = state.get();
  const markdown = buildExecutiveBrief(s);
  res.writeHead(200, {
    'Content-Type': 'text/markdown; charset=utf-8',
    'Content-Disposition': 'attachment; filename="alphaforecast-executive-brief.md"'
  });
  res.end(markdown);
});

router.get('/api/settings', (req, res) => {
  send(res, 200, state.get().settings);
});

router.post('/api/settings', async (req, res) => {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return send(res, err.statusCode || 400, { error: err.message });
  }
  state.mutate((st) => {
    st.settings = { ...st.settings, ...body };
  });
  send(res, 200, state.get().settings);
});

router.get('/api/account', (req, res) => {
  send(res, 200, state.get().account);
});

router.post('/api/account', async (req, res) => {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return send(res, err.statusCode || 400, { error: err.message });
  }
  const name = (body.name || '').trim();
  const email = (body.email || '').trim();
  const role = (body.role || '').trim();
  if (!name) return send(res, 400, { error: 'name is required' });
  if (!email) return send(res, 400, { error: 'email is required' });
  if (!role) return send(res, 400, { error: 'role is required' });

  state.mutate((st) => {
    st.account = { name, email, role };
  });
  send(res, 200, state.get().account);
});

const staticHandler = serveStatic(PUBLIC_DIR);

const server = http.createServer(async (req, res) => {
  const parsed = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(parsed.pathname);

  if (pathname.startsWith('/api/')) {
    const match = router.match(req.method, pathname);
    if (!match) {
      return send(res, 404, { error: `No API route for ${req.method} ${pathname}` });
    }
    try {
      await match.handler(req, res, match.params);
    } catch (err) {
      console.error(err);
      send(res, 500, { error: 'Internal server error' });
    }
    return;
  }

  const served = staticHandler(req, res, pathname);
  if (served) return;

  const fallback = staticHandler(req, res, '/index.html');
  if (!fallback) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  }
});

function scheduleAmbientEvents() {
  const s = state.get();
  const delay = (s.settings && s.settings.ambientIntervalMs) || 7000;
  setTimeout(() => {
    const current = state.get();
    if (current.settings && current.settings.ambientEnabled) {
      state.mutate((st) => {
        st.events.unshift(generateAmbientEvent(st));
        if (st.events.length > 300) st.events.length = 300;
      });
    }
    scheduleAmbientEvents();
  }, delay);
}

server.listen(PORT, () => {
  console.log(`AlphaForecast running at http://localhost:${PORT}`);
  scheduleAmbientEvents();
});
