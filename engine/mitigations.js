const { isTariffExposed } = require('./whatif');
const { DEFAULT_DISRUPTION_DURATION_DAYS } = require('./constants');

function round(n) {
  return Math.round(n);
}

function rankAndTrim(list) {
  return list
    .sort((a, b) => (b.avertedUsd - b.costUsd) - (a.avertedUsd - a.costUsd))
    .slice(0, 4)
    .map((m, i) => ({ ...m, rank: i + 1 }));
}

// Shared building blocks — both the live-disruption flow (generateMitigations,
// driven by propagate()'s BlastRadius) and the what-if flow (generateWhatifMitigations,
// driven by whatif()'s shock params) generate the same underlying action types
// from the same graph, so the search logic for each lives in exactly one place.

function findAlternateLane(lane, excludedNodeIds, state) {
  return state.lanes.find((l) => l.id !== lane.id && l.to === lane.to && !excludedNodeIds.has(l.from));
}

function rerouteMitigation(lane, alt, delayDays, revenueAtRisk) {
  const premiumPerUnit = Math.max(0, alt.costPerUnit - lane.costPerUnit);
  const costUsd = round(premiumPerUnit * lane.weeklyVolumeUnits * (delayDays / 7));
  const avertedUsd = round(revenueAtRisk * 0.6);
  return {
    id: `mit-reroute-${lane.id}`,
    type: 'reroute',
    title: `Reroute via ${alt.from} → ${alt.to} (${alt.mode})`,
    description: `Shift volume from the ${lane.from} → ${lane.to} lane onto the alternate ${alt.mode} lane through ${alt.from}, bypassing the disruption.`,
    costUsd,
    avertedUsd,
    confidence: 0.78,
    leadTimeDays: alt.transitDays
  };
}

function safetyStockMitigation(skus, delayDays) {
  const buffered = skus.filter((s) => s && s.daysSafetyStock >= 7);
  if (!buffered.length) return null;
  const avertedUsd = round(
    buffered.reduce((sum, s) => sum + s.revenuePerWeek * (Math.min(s.daysSafetyStock, delayDays) / 7), 0)
  );
  return {
    id: 'mit-safety-stock',
    type: 'safety_stock',
    title: 'Release safety stock buffer',
    description: `Draw down existing safety stock for ${buffered.length} affected SKU${buffered.length > 1 ? 's' : ''} to bridge the disruption window.`,
    costUsd: round(avertedUsd * 0.04),
    avertedUsd,
    confidence: 0.9,
    leadTimeDays: 0
  };
}

function expediteAirMitigation(lanes, delayDays, revenueAtRisk) {
  const nonAirLanes = lanes.filter((l) => l.mode !== 'air');
  if (!nonAirLanes.length) return null;
  const totalVolume = nonAirLanes.reduce((sum, l) => sum + l.weeklyVolumeUnits, 0);
  const avgCost = nonAirLanes.reduce((sum, l) => sum + l.costPerUnit, 0) / nonAirLanes.length;
  const airCostPerUnit = avgCost * 3.5;
  const costUsd = round((airCostPerUnit - avgCost) * totalVolume * (delayDays / 7));
  const avertedUsd = round(revenueAtRisk * 0.8);
  return {
    id: 'mit-expedite-air',
    type: 'expedite_air',
    title: 'Expedite via air freight',
    description: 'Convert the highest-priority in-transit and queued orders to air freight to bypass the delay.',
    costUsd,
    avertedUsd,
    confidence: 0.72,
    leadTimeDays: 2
  };
}

function qualifyBackupMitigation(supplierNode, state) {
  const singleSourced = state.skus.filter((s) => s.bomSuppliers.length === 1 && s.bomSuppliers[0] === supplierNode.id);
  if (!singleSourced.length) return null;
  return {
    id: `mit-qualify-backup-${supplierNode.id}`,
    type: 'qualify_supplier',
    title: 'Qualify backup supplier',
    description: `Begin qualification of a backup source for ${singleSourced.length} single-sourced SKU${singleSourced.length > 1 ? 's' : ''} currently dependent on ${supplierNode.name}.`,
    costUsd: 45000 * singleSourced.length,
    avertedUsd: round(singleSourced.reduce((sum, s) => sum + s.revenuePerWeek, 0) * 2),
    confidence: 0.55,
    leadTimeDays: 30
  };
}

function tariffMitigations(affectedSkuIds, revenueAtRisk, state) {
  const mitigations = [];
  const affectedSkus = state.skus.filter((s) => affectedSkuIds.includes(s.id));
  const domesticSourcedLines = new Set(
    state.skus.filter((s) => s.bomSuppliers.includes('supplier-mexico')).map((s) => s.productLine)
  );
  const shiftCandidates = affectedSkus.filter((s) => domesticSourcedLines.has(s.productLine));
  if (shiftCandidates.length) {
    const avertedUsd = round(shiftCandidates.reduce((sum, s) => sum + s.revenuePerWeek, 0) * 4 * 0.5);
    mitigations.push({
      id: 'mit-shift-domestic',
      type: 'shift_sourcing',
      title: 'Shift sourcing to Mexico City Components SA',
      description: `Move ${shiftCandidates.length} tariff-exposed SKU${shiftCandidates.length > 1 ? 's' : ''} in overlapping product lines to the existing USMCA-exempt supplier.`,
      costUsd: 30000 * shiftCandidates.length,
      avertedUsd,
      confidence: 0.6,
      leadTimeDays: 21
    });
  }

  mitigations.push({
    id: 'mit-cost-sharing',
    type: 'cost_sharing',
    title: 'Negotiate supplier cost-sharing',
    description: 'Negotiate partial tariff absorption with international suppliers to protect landed cost.',
    costUsd: 0,
    avertedUsd: round(revenueAtRisk * 0.3),
    confidence: 0.5,
    leadTimeDays: 14
  });

  mitigations.push({
    id: 'mit-reprice',
    type: 'reprice',
    title: 'Reprice affected SKUs',
    description: 'Pass through a portion of the tariff cost via targeted price increases on the most exposed SKUs.',
    costUsd: round(revenueAtRisk * 0.4 * 0.1),
    avertedUsd: round(revenueAtRisk * 0.4),
    confidence: 0.65,
    leadTimeDays: 7
  });

  return mitigations;
}

function commodityHedgeMitigation(commodity, exposureField, impactUsd, state) {
  if (impactUsd <= 0) return null;
  const mostExposedSku = [...state.skus]
    .filter((s) => (s.commodityExposure || {})[exposureField] > 0)
    .sort((a, b) => (b.commodityExposure[exposureField] || 0) - (a.commodityExposure[exposureField] || 0))[0];
  return {
    id: `mit-hedge-${commodity}`,
    type: 'commodity_hedge',
    title: `Hedge ${commodity} exposure via forward contract`,
    description: `Lock in current ${commodity} pricing with a forward contract to shield COGS from further volatility${mostExposedSku ? `, most valuable for ${mostExposedSku.name} (${mostExposedSku.commodityExposure[exposureField]}% exposure)` : ''}.`,
    costUsd: round(impactUsd * 0.08),
    avertedUsd: round(impactUsd * 0.85),
    confidence: 0.68,
    leadTimeDays: 10
  };
}

function demandSpikeMitigation(demandSpikePct, whatifResult, state) {
  if (demandSpikePct <= 0) return null;
  const horizon = whatifResult.horizonWeeks;
  const upsideUsd = round(
    state.skus.reduce((sum, s) => sum + s.revenuePerWeek * (demandSpikePct / 100) * horizon, 0)
  );
  return {
    id: 'mit-increase-safety-stock',
    type: 'safety_stock',
    title: 'Increase safety stock buffer',
    description: `Raise target safety stock ahead of the ${demandSpikePct}% demand increase to capture the extra sales instead of losing them to stockouts.`,
    costUsd: whatifResult.totals.inventoryCarryImpact,
    avertedUsd: upsideUsd,
    confidence: 0.7,
    leadTimeDays: 7
  };
}

function demandContractionMitigation(demandSpikePct, whatifResult, state) {
  if (demandSpikePct >= 0) return null;
  const horizon = whatifResult.horizonWeeks;
  const foregoneUsd = round(
    state.skus.reduce((sum, s) => sum + s.revenuePerWeek * (Math.abs(demandSpikePct) / 100) * horizon, 0)
  );
  return {
    id: 'mit-rightsize-production',
    type: 'production_rightsizing',
    title: 'Right-size production plan',
    description: `Scale down production and inbound purchase orders to match the ${Math.abs(demandSpikePct)}% demand contraction, avoiding excess inventory write-downs.`,
    costUsd: 0,
    avertedUsd: round(foregoneUsd * 0.15),
    confidence: 0.6,
    leadTimeDays: 14
  };
}

function laborCostMitigation(impactUsd) {
  if (impactUsd <= 0) return null;
  return {
    id: 'mit-labor-contract',
    type: 'labor_contract',
    title: 'Renegotiate labor contract',
    description: 'Lock in a fixed-rate labor contract with assembly partners to shield COGS from further wage inflation.',
    costUsd: 0,
    avertedUsd: round(impactUsd * 0.4),
    confidence: 0.5,
    leadTimeDays: 21
  };
}

function freightSurchargeMitigation(impactUsd) {
  if (impactUsd <= 0) return null;
  return {
    id: 'mit-freight-contract',
    type: 'freight_contract',
    title: 'Lock in freight & insurance contract rate',
    description: 'Negotiate a fixed-rate freight and war-risk insurance contract to shield logistics costs from further surcharges.',
    costUsd: 5000,
    avertedUsd: round(impactUsd * 0.7),
    confidence: 0.6,
    leadTimeDays: 10
  };
}

function generateMitigations(blastRadius, state) {
  if (blastRadius.type === 'tariff') {
    return rankAndTrim(tariffMitigations(blastRadius.affectedSkuIds, blastRadius.revenueAtRisk, state));
  }

  const mitigations = [];
  const affectedNodeSet = new Set(blastRadius.affectedNodeIds);
  const affectedLanes = state.lanes.filter((l) => blastRadius.affectedLaneIds.includes(l.id));
  const skusById = new Map(state.skus.map((s) => [s.id, s]));

  const rerouteCandidate = affectedLanes
    .map((lane) => ({ lane, alt: findAlternateLane(lane, affectedNodeSet, state) }))
    .find((c) => c.alt);
  if (rerouteCandidate) {
    mitigations.push(rerouteMitigation(rerouteCandidate.lane, rerouteCandidate.alt, blastRadius.delayDays, blastRadius.revenueAtRisk));
  }

  const safetyStock = safetyStockMitigation(
    Array.from(blastRadius.affectedSkuIds).map((id) => skusById.get(id)),
    blastRadius.delayDays
  );
  if (safetyStock) mitigations.push(safetyStock);

  const expediteAir = expediteAirMitigation(affectedLanes, blastRadius.delayDays, blastRadius.revenueAtRisk);
  if (expediteAir) mitigations.push(expediteAir);

  const targetNode = state.nodes.find((n) => n.id === blastRadius.targetNodeId);
  if (targetNode && targetNode.type === 'supplier') {
    const qualifyBackup = qualifyBackupMitigation(targetNode, state);
    if (qualifyBackup) mitigations.push(qualifyBackup);
  }

  return rankAndTrim(mitigations);
}

// Generates AI-recommended actions for an exploratory what-if scenario (as
// opposed to generateMitigations, which responds to a live injected
// disruption). Only reacts to the shock dimensions the user actually dialed
// up, so an all-zero scenario yields no recommendations. Supplier shutdowns
// and lane closures are arrays — a scenario can stack multiple simultaneous
// disruptions, each contributing its own reroute/qualify-backup candidates.
function generateWhatifMitigations(params, whatifResult, state) {
  const mitigations = [];
  const skusById = new Map(state.skus.map((s) => [s.id, s]));
  const duration = params.disruptionDurationDays || DEFAULT_DISRUPTION_DURATION_DAYS;

  if (params.tariffPct > 0) {
    const exposedSkuIds = state.skus.filter(isTariffExposed).map((s) => s.id);
    mitigations.push(...tariffMitigations(exposedSkuIds, whatifResult.totals.tariffImpact, state));
  }

  const lithiumHedge = commodityHedgeMitigation('lithium', 'lithiumPct', whatifResult.totals.lithiumImpact, state);
  if (lithiumHedge) mitigations.push(lithiumHedge);

  const copperHedge = commodityHedgeMitigation('copper', 'copperPct', whatifResult.totals.copperImpact, state);
  if (copperHedge) mitigations.push(copperHedge);

  const laborMitigation = laborCostMitigation(whatifResult.totals.laborImpact);
  if (laborMitigation) mitigations.push(laborMitigation);

  const freightMitigation = freightSurchargeMitigation(whatifResult.totals.freightSurchargeImpact);
  if (freightMitigation) mitigations.push(freightMitigation);

  const supplierShutdowns = params.supplierShutdowns || [];
  if (supplierShutdowns.length) {
    const excludedNodeIds = new Set(supplierShutdowns);
    const affectedSkus = state.skus.filter((s) => supplierShutdowns.some((id) => s.bomSuppliers.includes(id)));
    const affectedLanes = state.lanes.filter((l) => supplierShutdowns.includes(l.from));
    const revenueAtRisk = round(affectedSkus.reduce((sum, s) => sum + s.revenuePerWeek, 0) * (duration / 7));

    for (const lane of affectedLanes) {
      const alt = findAlternateLane(lane, excludedNodeIds, state);
      if (alt) mitigations.push(rerouteMitigation(lane, alt, duration, revenueAtRisk));
    }

    const safetyStock = safetyStockMitigation(affectedSkus, duration);
    if (safetyStock) mitigations.push(safetyStock);

    for (const supplierId of supplierShutdowns) {
      const supplierNode = state.nodes.find((n) => n.id === supplierId);
      if (!supplierNode) continue;
      const qualifyBackup = qualifyBackupMitigation(supplierNode, state);
      if (qualifyBackup) mitigations.push(qualifyBackup);
    }
  }

  const laneClosures = params.laneClosures || [];
  if (laneClosures.length) {
    const closedLanes = laneClosures.map((id) => state.lanes.find((l) => l.id === id)).filter(Boolean);
    const affectedSkus = Array.from(new Set(closedLanes.flatMap((l) => l.skuIds)))
      .map((id) => skusById.get(id))
      .filter(Boolean);
    const revenueAtRisk = round(affectedSkus.reduce((sum, s) => sum + s.revenuePerWeek, 0) * (duration / 7));

    for (const lane of closedLanes) {
      const alt = findAlternateLane(lane, new Set([lane.from]), state);
      if (alt) mitigations.push(rerouteMitigation(lane, alt, duration, revenueAtRisk));
    }

    const expediteAir = expediteAirMitigation(closedLanes, duration, revenueAtRisk);
    if (expediteAir) mitigations.push(expediteAir);
  }

  const demandSpike = demandSpikeMitigation(params.demandSpikePct, whatifResult, state);
  if (demandSpike) mitigations.push(demandSpike);

  const demandContraction = demandContractionMitigation(params.demandSpikePct, whatifResult, state);
  if (demandContraction) mitigations.push(demandContraction);

  return rankAndTrim(mitigations);
}

module.exports = { generateMitigations, generateWhatifMitigations };
