const { whatif, isTariffExposed } = require('./whatif');

function propagate(scenarioId, state) {
  const scenario = state.scenarios.find((s) => s.id === scenarioId);
  if (!scenario) {
    throw Object.assign(new Error(`Unknown scenario: ${scenarioId}`), { statusCode: 400 });
  }

  return scenario.tariffPct != null
    ? propagateTariff(scenario, state)
    : propagateNodeDisruption(scenario, state);
}

// BFS forward from the disrupted node across outbound lanes, marking every
// downstream node/lane/PO/SKU reachable from it as affected by the disruption.
function propagateNodeDisruption(scenario, state) {
  const { targetNodeId, delayDays, severity } = scenario;

  if (!state.nodes.some((n) => n.id === targetNodeId)) {
    throw Object.assign(new Error(`Unknown node: ${targetNodeId}`), { statusCode: 400 });
  }

  const lanesByFrom = new Map();
  for (const lane of state.lanes) {
    if (!lanesByFrom.has(lane.from)) lanesByFrom.set(lane.from, []);
    lanesByFrom.get(lane.from).push(lane);
  }

  const affectedNodeIds = new Set([targetNodeId]);
  const affectedLaneIds = new Set();
  const queue = [targetNodeId];
  while (queue.length) {
    const current = queue.shift();
    for (const lane of lanesByFrom.get(current) || []) {
      affectedLaneIds.add(lane.id);
      if (!affectedNodeIds.has(lane.to)) {
        affectedNodeIds.add(lane.to);
        queue.push(lane.to);
      }
    }
  }

  const affectedPOs = state.purchaseOrders.filter(
    (po) =>
      po.status !== 'delivered' &&
      (affectedLaneIds.has(po.laneId) || affectedNodeIds.has(po.originNodeId) || affectedNodeIds.has(po.destNodeId))
  );

  const affectedSkuIds = new Set();
  for (const lane of state.lanes) {
    if (affectedLaneIds.has(lane.id)) lane.skuIds.forEach((id) => affectedSkuIds.add(id));
  }
  for (const po of affectedPOs) affectedSkuIds.add(po.skuId);

  const skusById = new Map(state.skus.map((s) => [s.id, s]));
  let revenueAtRisk = 0;
  const skuImpacts = [];
  for (const skuId of affectedSkuIds) {
    const sku = skusById.get(skuId);
    if (!sku) continue;
    const atRisk = Math.round(sku.revenuePerWeek * (delayDays / 7));
    revenueAtRisk += atRisk;
    skuImpacts.push({ skuId, name: sku.name, productLine: sku.productLine, revenueAtRisk: atRisk });
  }
  skuImpacts.sort((a, b) => b.revenueAtRisk - a.revenueAtRisk);

  return {
    scenarioId: scenario.id,
    scenarioName: scenario.name,
    type: 'node',
    targetNodeId,
    severity,
    delayDays,
    affectedNodeIds: Array.from(affectedNodeIds),
    affectedLaneIds: Array.from(affectedLaneIds),
    affectedSkuIds: Array.from(affectedSkuIds),
    affectedPOIds: affectedPOs.map((po) => po.id),
    ordersDelayed: affectedPOs.length,
    revenueAtRisk,
    skuImpacts,
    generatedAt: new Date().toISOString()
  };
}

// Tariff shocks aren't node failures — they compress margin across every lane
// carrying internationally-sourced SKUs. Reuse the what-if cost model rather
// than re-deriving unit economics here.
function propagateTariff(scenario, state) {
  const { tariffPct, severity } = scenario;
  const whatifResult = whatif({ tariffPct }, state);

  const affectedSkuIds = state.skus.filter(isTariffExposed).map((s) => s.id);

  const affectedLaneIds = new Set();
  const affectedNodeIds = new Set();
  for (const lane of state.lanes) {
    if (lane.skuIds.some((id) => affectedSkuIds.includes(id))) {
      affectedLaneIds.add(lane.id);
      affectedNodeIds.add(lane.from);
      affectedNodeIds.add(lane.to);
    }
  }

  const affectedPOs = state.purchaseOrders.filter(
    (po) => po.status !== 'delivered' && affectedSkuIds.includes(po.skuId)
  );

  const skuImpacts = whatifResult.topSkus.map((r) => ({
    skuId: r.skuId,
    name: r.name,
    productLine: r.productLine,
    revenueAtRisk: r.totalImpact
  }));

  return {
    scenarioId: scenario.id,
    scenarioName: scenario.name,
    type: 'tariff',
    targetNodeId: null,
    severity,
    delayDays: 0,
    tariffPct,
    affectedNodeIds: Array.from(affectedNodeIds),
    affectedLaneIds: Array.from(affectedLaneIds),
    affectedSkuIds,
    affectedPOIds: affectedPOs.map((po) => po.id),
    ordersDelayed: affectedPOs.length,
    revenueAtRisk: whatifResult.totals.totalImpact,
    skuImpacts,
    whatif: whatifResult,
    generatedAt: new Date().toISOString()
  };
}

module.exports = { propagate };
