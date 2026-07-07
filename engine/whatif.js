const { SELL_PRICE_MULTIPLE, EXPEDITE_AIR_PREMIUM, REROUTE_PREMIUM, INVENTORY_CARRY_RATE, SHUTDOWN_BUFFER_RATE, WHATIF_HORIZON_WEEKS, DEFAULT_DISRUPTION_DURATION_DAYS } = require('./constants');

function weeklyUnits(sku) {
  return sku.revenuePerWeek / (sku.unitCost * SELL_PRICE_MULTIPLE);
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

// supplier-mexico sits inside the USMCA bloc and is treated as tariff-exempt;
// tariff shocks only hit SKUs sourced from suppliers outside that bloc.
const TARIFF_EXEMPT_SUPPLIER_IDS = new Set(['supplier-mexico']);

function isTariffExposed(sku) {
  return sku.bomSuppliers.some((id) => !TARIFF_EXEMPT_SUPPLIER_IDS.has(id));
}

function avgLaneCostPerUnit(sku, lanes) {
  const carrying = lanes.filter((l) => l.skuIds.includes(sku.id));
  if (!carrying.length) return 0;
  return carrying.reduce((sum, l) => sum + l.costPerUnit, 0) / carrying.length;
}

// Computes cost impact by category (COGS, logistics, inventory carry, margin points)
// per SKU and per product line, for a given set of what-if shocks.
function whatif(params, state) {
  const {
    tariffPct = 0,
    lithiumPct = 0,
    copperPct = 0,
    laborPct = 0,
    freightSurchargePct = 0,
    supplierShutdowns = [],
    laneClosures = [],
    demandSpikePct = 0,
    horizonWeeks = WHATIF_HORIZON_WEEKS,
    disruptionDurationDays = DEFAULT_DISRUPTION_DURATION_DAYS
  } = params;

  const closedLanes = state.lanes.filter((l) => laneClosures.includes(l.id));

  const skuResults = state.skus.map((sku) => {
    const exposure = sku.commodityExposure || { lithiumPct: 0, copperPct: 0 };
    const laborSharePct = sku.laborSharePct || 0;
    const units = weeklyUnits(sku) * (1 + demandSpikePct / 100);

    const tariffCostDelta = isTariffExposed(sku) ? sku.unitCost * (tariffPct / 100) : 0;
    const lithiumCostDelta = sku.unitCost * (exposure.lithiumPct / 100) * (lithiumPct / 100);
    const copperCostDelta = sku.unitCost * (exposure.copperPct / 100) * (copperPct / 100);
    const laborCostDelta = sku.unitCost * (laborSharePct / 100) * (laborPct / 100);
    const cogsImpactWeekly = (tariffCostDelta + lithiumCostDelta + copperCostDelta + laborCostDelta) * units;

    const isShutdownExposed = supplierShutdowns.some((id) => sku.bomSuppliers.includes(id));
    const isLaneExposed = closedLanes.some((l) => l.skuIds.includes(sku.id));
    const freightCostDelta = avgLaneCostPerUnit(sku, state.lanes) * (freightSurchargePct / 100);

    let logisticsImpactWeekly = freightCostDelta * units;
    if (isShutdownExposed) {
      logisticsImpactWeekly += units * sku.unitCost * EXPEDITE_AIR_PREMIUM;
    }
    if (isLaneExposed) {
      logisticsImpactWeekly += units * sku.unitCost * REROUTE_PREMIUM;
    }

    let inventoryCarryImpactWeekly = units * sku.unitCost * INVENTORY_CARRY_RATE * (Math.abs(demandSpikePct) / 100);
    if (isShutdownExposed) {
      inventoryCarryImpactWeekly += units * sku.unitCost * SHUTDOWN_BUFFER_RATE;
    }

    const totalWeekly = cogsImpactWeekly + logisticsImpactWeekly + inventoryCarryImpactWeekly;
    const marginPointsImpact = sku.revenuePerWeek > 0 ? round2((totalWeekly / sku.revenuePerWeek) * 100) : 0;

    return {
      skuId: sku.id,
      name: sku.name,
      productLine: sku.productLine,
      tariffImpact: Math.round(tariffCostDelta * units * horizonWeeks),
      lithiumImpact: Math.round(lithiumCostDelta * units * horizonWeeks),
      copperImpact: Math.round(copperCostDelta * units * horizonWeeks),
      laborImpact: Math.round(laborCostDelta * units * horizonWeeks),
      freightSurchargeImpact: Math.round(freightCostDelta * units * horizonWeeks),
      cogsImpact: Math.round(cogsImpactWeekly * horizonWeeks),
      logisticsImpact: Math.round(logisticsImpactWeekly * horizonWeeks),
      inventoryCarryImpact: Math.round(inventoryCarryImpactWeekly * horizonWeeks),
      totalImpact: Math.round(totalWeekly * horizonWeeks),
      marginPointsImpact
    };
  });

  skuResults.sort((a, b) => b.totalImpact - a.totalImpact);

  const totals = skuResults.reduce(
    (acc, r) => {
      acc.tariffImpact += r.tariffImpact;
      acc.lithiumImpact += r.lithiumImpact;
      acc.copperImpact += r.copperImpact;
      acc.laborImpact += r.laborImpact;
      acc.freightSurchargeImpact += r.freightSurchargeImpact;
      acc.cogsImpact += r.cogsImpact;
      acc.logisticsImpact += r.logisticsImpact;
      acc.inventoryCarryImpact += r.inventoryCarryImpact;
      acc.totalImpact += r.totalImpact;
      return acc;
    },
    { tariffImpact: 0, lithiumImpact: 0, copperImpact: 0, laborImpact: 0, freightSurchargeImpact: 0, cogsImpact: 0, logisticsImpact: 0, inventoryCarryImpact: 0, totalImpact: 0 }
  );

  const totalRevenue = state.skus.reduce((sum, s) => sum + s.revenuePerWeek * horizonWeeks, 0);
  totals.marginPointsImpact = totalRevenue > 0 ? round2((totals.totalImpact / totalRevenue) * 100) : 0;

  const byProductLine = {};
  for (const r of skuResults) {
    if (!byProductLine[r.productLine]) {
      byProductLine[r.productLine] = { productLine: r.productLine, cogsImpact: 0, logisticsImpact: 0, inventoryCarryImpact: 0, totalImpact: 0 };
    }
    const bucket = byProductLine[r.productLine];
    bucket.cogsImpact += r.cogsImpact;
    bucket.logisticsImpact += r.logisticsImpact;
    bucket.inventoryCarryImpact += r.inventoryCarryImpact;
    bucket.totalImpact += r.totalImpact;
  }

  return {
    params: {
      tariffPct,
      lithiumPct,
      copperPct,
      laborPct,
      freightSurchargePct,
      supplierShutdowns,
      laneClosures,
      demandSpikePct,
      horizonWeeks,
      disruptionDurationDays
    },
    horizonWeeks,
    totals,
    byProductLine: Object.values(byProductLine).sort((a, b) => b.totalImpact - a.totalImpact),
    topSkus: skuResults.slice(0, 10),
    generatedAt: new Date().toISOString()
  };
}

module.exports = { whatif, weeklyUnits, isTariffExposed };
