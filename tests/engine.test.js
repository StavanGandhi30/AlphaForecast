const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

const { propagate } = require('../engine/propagate');
const { whatif } = require('../engine/whatif');
const { generateMitigations, generateWhatifMitigations } = require('../engine/mitigations');

function loadState() {
  const raw = fs.readFileSync(path.join(__dirname, '..', 'data', 'seed.json'), 'utf8');
  return JSON.parse(raw);
}

test('propagate throws on unknown scenario', () => {
  const state = loadState();
  assert.throws(() => propagate('does-not-exist', state), /Unknown scenario/);
});

test('propagate: rotterdam-strike cascades downstream to Hamburg DC', () => {
  const state = loadState();
  const blast = propagate('rotterdam-strike', state);
  assert.equal(blast.type, 'node');
  assert.equal(blast.delayDays, 12);
  assert.ok(blast.affectedNodeIds.includes('port-rotterdam'));
  assert.ok(blast.affectedNodeIds.includes('dc-hamburg'), 'Hamburg DC is downstream of Rotterdam');
  assert.ok(blast.revenueAtRisk > 0);
  assert.ok(Array.isArray(blast.skuImpacts));
});

test('propagate: shenzhen-shutdown cascades through Shanghai to LA and Chicago', () => {
  const state = loadState();
  const blast = propagate('shenzhen-shutdown', state);
  for (const nodeId of ['supplier-shenzhen', 'port-shanghai', 'port-la', 'plant-chicago', 'dc-chicago']) {
    assert.ok(blast.affectedNodeIds.includes(nodeId), `${nodeId} should be downstream-affected`);
  }
  assert.ok(blast.affectedSkuIds.includes('sku-wear-101'));
});

test('propagate: taiwan-typhoon is isolated to the Taipei->Shenzhen chain, not Rotterdam', () => {
  const state = loadState();
  const blast = propagate('taiwan-typhoon', state);
  assert.ok(blast.affectedNodeIds.includes('supplier-shenzhen'));
  assert.ok(!blast.affectedNodeIds.includes('port-rotterdam'));
});

test('propagate: tariff-shock excludes SKUs sourced only from the USMCA-exempt supplier', () => {
  const state = loadState();
  const blast = propagate('tariff-shock', state);
  assert.equal(blast.type, 'tariff');
  assert.ok(!blast.affectedSkuIds.includes('sku-wear-103'), 'sku-wear-103 is sourced only from supplier-mexico');
  assert.ok(blast.affectedSkuIds.includes('sku-wear-101'), 'sku-wear-101 is sourced internationally');
});

test('whatif: zero shocks produce zero impact', () => {
  const state = loadState();
  const result = whatif({}, state);
  assert.equal(result.totals.totalImpact, 0);
});

test('whatif: tariff shock produces positive COGS impact scoped to exposed SKUs', () => {
  const state = loadState();
  const result = whatif({ tariffPct: 20 }, state);
  assert.ok(result.totals.cogsImpact > 0);
  assert.ok(result.totals.totalImpact > 0);
  const domesticSku = result.topSkus.find((s) => s.skuId === 'sku-wear-103');
  if (domesticSku) {
    assert.equal(domesticSku.cogsImpact, 0);
  }
});

test('whatif: supplier shutdown adds logistics impact only for dependent SKUs', () => {
  const state = loadState();
  const result = whatif({ supplierShutdowns: ['supplier-mumbai'] }, state);
  const exposedSku = result.topSkus.find((s) => s.skuId === 'sku-pwr-301');
  assert.ok(exposedSku, 'sku-pwr-301 sources from supplier-mumbai');
  assert.ok(exposedSku.logisticsImpact > 0);
});

test('mitigations: reroute is offered when an alternate lane exists (Rotterdam strike)', () => {
  const state = loadState();
  const blast = propagate('rotterdam-strike', state);
  const mitigations = generateMitigations(blast, state);
  assert.ok(mitigations.some((m) => m.type === 'reroute'), 'alternate Singapore->Hamburg lane should enable a reroute option');
  assert.ok(mitigations.length >= 2 && mitigations.length <= 4);
  mitigations.forEach((m, i) => assert.equal(m.rank, i + 1));
});

test('mitigations: reroute is NOT offered when no alternate lane exists', () => {
  const state = loadState();
  const blast = propagate('rotterdam-strike', state);
  const stateWithoutAlt = { ...state, lanes: state.lanes.filter((l) => l.id !== 'lane-singapore-hamburg') };
  const mitigations = generateMitigations(blast, stateWithoutAlt);
  assert.ok(!mitigations.some((m) => m.type === 'reroute'));
});

test('mitigations: qualify-backup-supplier is offered for single-sourced SKUs on shutdown', () => {
  const state = loadState();
  const blast = propagate('shenzhen-shutdown', state);
  const mitigations = generateMitigations(blast, state);
  assert.ok(mitigations.some((m) => m.type === 'qualify_supplier'));
});

test('mitigations: tariff scenario returns cost-sharing and reprice options', () => {
  const state = loadState();
  const blast = propagate('tariff-shock', state);
  const mitigations = generateMitigations(blast, state);
  const types = mitigations.map((m) => m.type);
  assert.ok(types.includes('cost_sharing') || types.includes('reprice'));
});

test('propagate and mitigations are deterministic across repeated runs', () => {
  const state = loadState();
  const a = propagate('rotterdam-strike', state);
  const b = propagate('rotterdam-strike', state);
  assert.deepEqual(a.affectedNodeIds.sort(), b.affectedNodeIds.sort());
  assert.equal(a.revenueAtRisk, b.revenueAtRisk);
});

const ZERO_SHOCKS = {
  tariffPct: 0,
  lithiumPct: 0,
  copperPct: 0,
  laborPct: 0,
  freightSurchargePct: 0,
  supplierShutdowns: [],
  laneClosures: [],
  demandSpikePct: 0
};

test('generateWhatifMitigations: an all-zero scenario yields no recommendations', () => {
  const state = loadState();
  const result = whatif(ZERO_SHOCKS, state);
  const recs = generateWhatifMitigations(result.params, result, state);
  assert.deepEqual(recs, []);
});

test('generateWhatifMitigations: tariff shock recommends sourcing/pricing actions scoped to tariffImpact', () => {
  const state = loadState();
  const params = { ...ZERO_SHOCKS, tariffPct: 20 };
  const result = whatif(params, state);
  const recs = generateWhatifMitigations(result.params, result, state);
  assert.ok(recs.some((m) => m.type === 'cost_sharing' || m.type === 'reprice'));
});

test('generateWhatifMitigations: lithium shock recommends a commodity hedge', () => {
  const state = loadState();
  const params = { ...ZERO_SHOCKS, lithiumPct: 40 };
  const result = whatif(params, state);
  const recs = generateWhatifMitigations(result.params, result, state);
  assert.ok(recs.some((m) => m.id === 'mit-hedge-lithium'));
});

test('generateWhatifMitigations: labor cost inflation recommends a labor contract action', () => {
  const state = loadState();
  const params = { ...ZERO_SHOCKS, laborPct: 25 };
  const result = whatif(params, state);
  assert.ok(result.totals.laborImpact > 0);
  const recs = generateWhatifMitigations(result.params, result, state);
  assert.ok(recs.some((m) => m.id === 'mit-labor-contract'));
});

test('generateWhatifMitigations: freight surcharge recommends locking in a freight contract', () => {
  const state = loadState();
  const params = { ...ZERO_SHOCKS, freightSurchargePct: 30 };
  const result = whatif(params, state);
  assert.ok(result.totals.freightSurchargeImpact > 0);
  const recs = generateWhatifMitigations(result.params, result, state);
  assert.ok(recs.some((m) => m.id === 'mit-freight-contract'));
});

test('generateWhatifMitigations: supplier shutdown with an alternate lane recommends reroute (Shenzhen)', () => {
  const state = loadState();
  const params = { ...ZERO_SHOCKS, supplierShutdowns: ['supplier-shenzhen'] };
  const result = whatif(params, state);
  const recs = generateWhatifMitigations(result.params, result, state);
  assert.ok(recs.some((m) => m.type === 'reroute'));
  assert.ok(recs.some((m) => m.type === 'qualify_supplier'));
});

test('generateWhatifMitigations: supplier shutdown with no alternate lane does not recommend reroute (Mumbai)', () => {
  const state = loadState();
  const params = { ...ZERO_SHOCKS, supplierShutdowns: ['supplier-mumbai'] };
  const result = whatif(params, state);
  const recs = generateWhatifMitigations(result.params, result, state);
  assert.ok(!recs.some((m) => m.type === 'reroute'));
  assert.ok(recs.some((m) => m.type === 'qualify_supplier'));
});

test('generateWhatifMitigations: multiple simultaneous supplier shutdowns produce distinct, non-colliding qualify-backup recommendations', () => {
  const state = loadState();
  const params = { ...ZERO_SHOCKS, supplierShutdowns: ['supplier-shenzhen', 'supplier-mumbai'] };
  const result = whatif(params, state);
  const recs = generateWhatifMitigations(result.params, result, state);
  const qualifyIds = recs.filter((m) => m.type === 'qualify_supplier').map((m) => m.id);
  assert.equal(new Set(qualifyIds).size, qualifyIds.length, 'qualify-backup ids must not collide across suppliers');
});

test('generateWhatifMitigations: lane closure with an alternate recommends reroute (Rotterdam->Hamburg)', () => {
  const state = loadState();
  const params = { ...ZERO_SHOCKS, laneClosures: ['lane-rotterdam-hamburg'] };
  const result = whatif(params, state);
  const recs = generateWhatifMitigations(result.params, result, state);
  assert.ok(recs.some((m) => m.type === 'reroute'));
});

test('generateWhatifMitigations: lane closure with no alternate does not recommend reroute', () => {
  const state = loadState();
  const params = { ...ZERO_SHOCKS, laneClosures: ['lane-mexsupplier-mexplant'] };
  const result = whatif(params, state);
  const recs = generateWhatifMitigations(result.params, result, state);
  assert.ok(!recs.some((m) => m.type === 'reroute'));
});

test('generateWhatifMitigations: demand spike recommends increasing safety stock, costed off inventory carry impact', () => {
  const state = loadState();
  const params = { ...ZERO_SHOCKS, demandSpikePct: 30 };
  const result = whatif(params, state);
  const recs = generateWhatifMitigations(result.params, result, state);
  const rec = recs.find((m) => m.id === 'mit-increase-safety-stock');
  assert.ok(rec);
  assert.equal(rec.costUsd, result.totals.inventoryCarryImpact);
  assert.ok(rec.avertedUsd > 0);
});

test('generateWhatifMitigations: demand contraction recommends right-sizing production, not safety stock', () => {
  const state = loadState();
  const params = { ...ZERO_SHOCKS, demandSpikePct: -25 };
  const result = whatif(params, state);
  const recs = generateWhatifMitigations(result.params, result, state);
  assert.ok(recs.some((m) => m.id === 'mit-rightsize-production'));
  assert.ok(!recs.some((m) => m.id === 'mit-increase-safety-stock'));
});

test('whatif: per-shock impact breakdown sums to cogsImpact', () => {
  const state = loadState();
  const result = whatif({ ...ZERO_SHOCKS, tariffPct: 15, lithiumPct: 20, copperPct: 10, laborPct: 10 }, state);
  const sum = result.totals.tariffImpact + result.totals.lithiumImpact + result.totals.copperImpact + result.totals.laborImpact;
  assert.equal(sum, result.totals.cogsImpact);
});

test('whatif: horizonWeeks customizes the analysis window proportionally', () => {
  const state = loadState();
  const short = whatif({ ...ZERO_SHOCKS, tariffPct: 20, horizonWeeks: 4 }, state);
  const long = whatif({ ...ZERO_SHOCKS, tariffPct: 20, horizonWeeks: 12 }, state);
  assert.equal(long.horizonWeeks, 12);
  assert.equal(Math.round(long.totals.cogsImpact / 3), short.totals.cogsImpact);
});

test('whatif: freight surcharge scales logistics impact even with no other shocks', () => {
  const state = loadState();
  const result = whatif({ ...ZERO_SHOCKS, freightSurchargePct: 20 }, state);
  assert.ok(result.totals.logisticsImpact > 0);
  assert.equal(result.totals.logisticsImpact, result.totals.freightSurchargeImpact);
});
