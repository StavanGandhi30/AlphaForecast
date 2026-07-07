// One-off generator for data/seed.json. Run manually with `node scripts/generate-seed.js`.
// Not part of the npm build pipeline — seed.json is committed/checked-in as static fixture data.
const fs = require('fs');
const path = require('path');
const { project } = require('./lib/project');

function withXY(node) {
  const [x, y] = project(node.lon, node.lat);
  return { ...node, x, y };
}

// Facility pairs in the same metro area (Chicago plant/DC, Mexico City
// plant/supplier) project to nearly identical points at world-map scale.
// renderDx/renderDy nudge only the on-screen dot a few units apart for
// legibility; lat/lon (and the resulting x/y) stay the true geographic values.
const nodes = [
  { id: 'port-rotterdam', name: 'Rotterdam', type: 'port', tier: null, region: 'Europe', lat: 51.92, lon: 4.48, status: 'operational', utilizationPct: 78, otifPct: 96.2 },
  { id: 'port-shanghai', name: 'Shanghai', type: 'port', tier: null, region: 'Asia', lat: 31.23, lon: 121.47, status: 'operational', utilizationPct: 91, otifPct: 94.8, labelAnchor: 'above' },
  { id: 'port-la', name: 'Los Angeles', type: 'port', tier: null, region: 'North America', lat: 34.05, lon: -118.24, status: 'operational', utilizationPct: 83, otifPct: 95.5 },
  { id: 'plant-chicago', name: 'Chicago Plant', type: 'plant', tier: null, region: 'North America', lat: 41.88, lon: -87.63, status: 'operational', utilizationPct: 74, otifPct: 97.1, renderDx: -10, renderDy: -8, labelAnchor: 'above-left' },
  { id: 'plant-mexico', name: 'Mexico City Plant', type: 'plant', tier: null, region: 'North America', lat: 19.43, lon: -99.13, status: 'operational', utilizationPct: 69, otifPct: 96.6, renderDx: -10, renderDy: 8, labelAnchor: 'above-left' },
  { id: 'dc-hamburg', name: 'Hamburg DC', type: 'dc', tier: null, region: 'Europe', lat: 53.55, lon: 10.0, status: 'operational', utilizationPct: 61, otifPct: 98.0 },
  { id: 'dc-chicago', name: 'Chicago DC', type: 'dc', tier: null, region: 'North America', lat: 41.75, lon: -87.85, status: 'operational', utilizationPct: 66, otifPct: 97.8, renderDx: 10, renderDy: 8, labelAnchor: 'below-right' },
  { id: 'supplier-shenzhen', name: 'Shenzhen Electronics Co.', type: 'supplier', tier: 1, region: 'Asia', lat: 22.54, lon: 114.06, status: 'operational', utilizationPct: 88, otifPct: 93.4, labelAnchor: 'below' },
  { id: 'supplier-mexico', name: 'Mexico City Components SA', type: 'supplier', tier: 1, region: 'North America', lat: 19.53, lon: -99.23, status: 'operational', utilizationPct: 72, otifPct: 95.9, renderDx: 10, renderDy: -8, labelAnchor: 'below-right' },
  { id: 'supplier-taipei', name: 'Taipei Semi Assembly', type: 'supplier', tier: 2, region: 'Asia', lat: 25.03, lon: 121.57, status: 'operational', utilizationPct: 85, otifPct: 94.1, labelAnchor: 'right' },
  { id: 'supplier-mumbai', name: 'Mumbai Precision Parts', type: 'supplier', tier: 2, region: 'Asia', lat: 19.08, lon: 72.88, status: 'operational', utilizationPct: 63, otifPct: 96.0 },
  { id: 'hub-singapore', name: 'Singapore', type: 'hub', tier: null, region: 'Asia', lat: 1.35, lon: 103.82, status: 'operational', utilizationPct: 70, otifPct: 97.4 }
].map(withXY);

const lanes = [
  { id: 'lane-taipei-shenzhen', from: 'supplier-taipei', to: 'supplier-shenzhen', mode: 'air', transitDays: 1, weeklyVolumeUnits: 8000, costPerUnit: 4.2, skuIds: ['sku-wear-101', 'sku-iot-201'] },
  { id: 'lane-mumbai-singapore', from: 'supplier-mumbai', to: 'hub-singapore', mode: 'ocean', transitDays: 6, weeklyVolumeUnits: 5000, costPerUnit: 1.1, skuIds: ['sku-pwr-301', 'sku-net-401'] },
  { id: 'lane-shenzhen-shanghai', from: 'supplier-shenzhen', to: 'port-shanghai', mode: 'rail', transitDays: 1, weeklyVolumeUnits: 12000, costPerUnit: 0.6, skuIds: ['sku-wear-101', 'sku-wear-102', 'sku-iot-201'] },
  { id: 'lane-singapore-shanghai', from: 'hub-singapore', to: 'port-shanghai', mode: 'ocean', transitDays: 3, weeklyVolumeUnits: 6000, costPerUnit: 1.0, skuIds: ['sku-pwr-301', 'sku-net-401'] },
  { id: 'lane-shanghai-la', from: 'port-shanghai', to: 'port-la', mode: 'ocean', transitDays: 16, weeklyVolumeUnits: 15000, costPerUnit: 1.3, skuIds: ['sku-wear-101', 'sku-wear-102', 'sku-iot-201', 'sku-iot-202', 'sku-pwr-301', 'sku-net-401'] },
  { id: 'lane-singapore-rotterdam', from: 'hub-singapore', to: 'port-rotterdam', mode: 'ocean', transitDays: 22, weeklyVolumeUnits: 4000, costPerUnit: 1.4, skuIds: ['sku-pwr-302', 'sku-net-402'] },
  { id: 'lane-singapore-hamburg', from: 'hub-singapore', to: 'dc-hamburg', mode: 'ocean', transitDays: 25, weeklyVolumeUnits: 3000, costPerUnit: 1.6, skuIds: ['sku-pwr-302', 'sku-net-402'] },
  { id: 'lane-la-chicago', from: 'port-la', to: 'plant-chicago', mode: 'rail', transitDays: 5, weeklyVolumeUnits: 14000, costPerUnit: 0.4, skuIds: ['sku-wear-101', 'sku-wear-102', 'sku-iot-201', 'sku-iot-202', 'sku-pwr-301', 'sku-net-401'] },
  { id: 'lane-rotterdam-hamburg', from: 'port-rotterdam', to: 'dc-hamburg', mode: 'rail', transitDays: 1, weeklyVolumeUnits: 4000, costPerUnit: 0.3, skuIds: ['sku-pwr-302', 'sku-net-402'] },
  { id: 'lane-mexsupplier-mexplant', from: 'supplier-mexico', to: 'plant-mexico', mode: 'truck', transitDays: 1, weeklyVolumeUnits: 9000, costPerUnit: 0.2, skuIds: ['sku-wear-103', 'sku-iot-203', 'sku-pwr-303'] },
  { id: 'lane-mexplant-chicagodc', from: 'plant-mexico', to: 'dc-chicago', mode: 'truck', transitDays: 3, weeklyVolumeUnits: 8000, costPerUnit: 0.35, skuIds: ['sku-wear-103', 'sku-iot-203', 'sku-pwr-303', 'sku-net-403'] },
  { id: 'lane-chicagoplant-chicagodc', from: 'plant-chicago', to: 'dc-chicago', mode: 'truck', transitDays: 1, weeklyVolumeUnits: 13000, costPerUnit: 0.15, skuIds: ['sku-wear-101', 'sku-wear-102', 'sku-iot-201', 'sku-iot-202', 'sku-pwr-301', 'sku-net-401'] }
];

const skus = [
  { id: 'sku-wear-101', name: 'Meridian Pulse Watch', productLine: 'Wearables', unitCost: 42, revenuePerWeek: 310000, bomSuppliers: ['supplier-shenzhen', 'supplier-taipei'], daysSafetyStock: 12, commodityExposure: { lithiumPct: 35, copperPct: 5 }, laborSharePct: 20 },
  { id: 'sku-wear-102', name: 'Meridian Pulse Watch SE', productLine: 'Wearables', unitCost: 36, revenuePerWeek: 210000, bomSuppliers: ['supplier-shenzhen'], daysSafetyStock: 9, commodityExposure: { lithiumPct: 30, copperPct: 5 }, laborSharePct: 18 },
  { id: 'sku-wear-103', name: 'Meridian Band Fit', productLine: 'Wearables', unitCost: 18, revenuePerWeek: 95000, bomSuppliers: ['supplier-mexico'], daysSafetyStock: 15, commodityExposure: { lithiumPct: 25, copperPct: 5 }, laborSharePct: 22 },
  { id: 'sku-iot-201', name: 'Meridian Sensor Hub', productLine: 'IoT Sensors', unitCost: 27, revenuePerWeek: 168000, bomSuppliers: ['supplier-shenzhen', 'supplier-taipei'], daysSafetyStock: 10, commodityExposure: { lithiumPct: 15, copperPct: 20 }, laborSharePct: 16 },
  { id: 'sku-iot-202', name: 'Meridian EnviroSense', productLine: 'IoT Sensors', unitCost: 22, revenuePerWeek: 124000, bomSuppliers: ['supplier-shenzhen'], daysSafetyStock: 8, commodityExposure: { lithiumPct: 10, copperPct: 25 }, laborSharePct: 15 },
  { id: 'sku-iot-203', name: 'Meridian EnviroSense Mini', productLine: 'IoT Sensors', unitCost: 15, revenuePerWeek: 72000, bomSuppliers: ['supplier-mexico'], daysSafetyStock: 14, commodityExposure: { lithiumPct: 10, copperPct: 20 }, laborSharePct: 18 },
  { id: 'sku-pwr-301', name: 'Meridian PowerCell 5K', productLine: 'Power Modules', unitCost: 19, revenuePerWeek: 145000, bomSuppliers: ['supplier-mumbai'], daysSafetyStock: 11, commodityExposure: { lithiumPct: 45, copperPct: 15 }, laborSharePct: 10 },
  { id: 'sku-pwr-302', name: 'Meridian PowerCell 10K', productLine: 'Power Modules', unitCost: 31, revenuePerWeek: 198000, bomSuppliers: ['supplier-mumbai'], daysSafetyStock: 7, commodityExposure: { lithiumPct: 50, copperPct: 15 }, laborSharePct: 10 },
  { id: 'sku-pwr-303', name: 'Meridian PowerCell Mini', productLine: 'Power Modules', unitCost: 12, revenuePerWeek: 61000, bomSuppliers: ['supplier-mexico'], daysSafetyStock: 18, commodityExposure: { lithiumPct: 40, copperPct: 15 }, laborSharePct: 12 },
  { id: 'sku-net-401', name: 'Meridian MeshLink Router', productLine: 'Networking', unitCost: 48, revenuePerWeek: 233000, bomSuppliers: ['supplier-mumbai', 'supplier-shenzhen'], daysSafetyStock: 9, commodityExposure: { lithiumPct: 5, copperPct: 35 }, laborSharePct: 14 },
  { id: 'sku-net-402', name: 'Meridian MeshLink Pro', productLine: 'Networking', unitCost: 63, revenuePerWeek: 187000, bomSuppliers: ['supplier-mumbai'], daysSafetyStock: 6, commodityExposure: { lithiumPct: 5, copperPct: 40 }, laborSharePct: 13 },
  { id: 'sku-net-403', name: 'Meridian MeshLink Lite', productLine: 'Networking', unitCost: 24, revenuePerWeek: 88000, bomSuppliers: ['supplier-mexico'], daysSafetyStock: 16, commodityExposure: { lithiumPct: 5, copperPct: 30 }, laborSharePct: 15 }
];

const laneBySku = (skuId) => lanes.filter((l) => l.skuIds.includes(skuId));

const poStatuses = ['in_transit', 'at_port', 'delayed', 'delivered'];
const purchaseOrders = [];
let poCounter = 1;
const poDates = ['2026-06-08', '2026-06-12', '2026-06-15', '2026-06-18', '2026-06-21', '2026-06-24', '2026-06-27', '2026-06-30', '2026-07-02', '2026-07-04'];

skus.forEach((sku, skuIdx) => {
  const candidateLanes = laneBySku(sku.id);
  const numPOs = skuIdx < 8 ? 2 : 1;
  for (let i = 0; i < numPOs; i++) {
    const lane = candidateLanes[i % candidateLanes.length];
    const status = poStatuses[(skuIdx + i) % poStatuses.length];
    const date = poDates[(poCounter - 1) % poDates.length];
    purchaseOrders.push({
      id: `PO-${String(1000 + poCounter).padStart(5, '0')}`,
      skuId: sku.id,
      laneId: lane.id,
      originNodeId: lane.from,
      destNodeId: lane.to,
      qty: 500 + (poCounter * 137) % 4000,
      status,
      createdDate: date,
      etaDate: date,
      valueUsd: Math.round((500 + (poCounter * 137) % 4000) * sku.unitCost)
    });
    poCounter++;
  }
});

const eventTypes = ['weather', 'commodity', 'tariff', 'labor', 'geopolitical', 'news'];
const severities = ['info', 'watch', 'warning', 'critical'];
const eventTemplates = [
  { type: 'weather', title: 'Tropical storm watch issued near Taiwan Strait', relatedNodeIds: ['supplier-taipei', 'supplier-shenzhen'], severity: 'watch' },
  { type: 'weather', title: 'Winter storm forecast for US Midwest rail corridors', relatedNodeIds: ['plant-chicago', 'dc-chicago'], severity: 'watch' },
  { type: 'weather', title: 'Monsoon flooding reported near Mumbai industrial zone', relatedNodeIds: ['supplier-mumbai'], severity: 'warning' },
  { type: 'weather', title: 'North Sea gale warning affecting Rotterdam approach', relatedNodeIds: ['port-rotterdam'], severity: 'info' },
  { type: 'commodity', title: 'Lithium carbonate spot price up 6% week-over-week', relatedNodeIds: [], severity: 'watch' },
  { type: 'commodity', title: 'Copper futures rally on supply concerns', relatedNodeIds: [], severity: 'watch' },
  { type: 'commodity', title: 'Rare earth export quotas tightened by regulator', relatedNodeIds: ['supplier-shenzhen'], severity: 'warning' },
  { type: 'commodity', title: 'Ocean freight spot rates ease on Asia-Europe lane', relatedNodeIds: ['port-shanghai', 'port-rotterdam'], severity: 'info' },
  { type: 'tariff', title: 'New tariff docket filed on electronics imports', relatedNodeIds: ['port-la'], severity: 'warning' },
  { type: 'tariff', title: 'Section 301 review extended for consumer electronics', relatedNodeIds: ['port-la'], severity: 'info' },
  { type: 'tariff', title: 'EU proposes carbon border tariff adjustment', relatedNodeIds: ['port-rotterdam'], severity: 'info' },
  { type: 'labor', title: 'Dockworkers union authorizes strike vote at Rotterdam', relatedNodeIds: ['port-rotterdam'], severity: 'critical' },
  { type: 'labor', title: 'Wage negotiations stall at Shenzhen electronics cluster', relatedNodeIds: ['supplier-shenzhen'], severity: 'warning' },
  { type: 'labor', title: 'Rail workers threaten limited action in US Midwest', relatedNodeIds: ['plant-chicago'], severity: 'watch' },
  { type: 'labor', title: 'Port of LA labor talks resume after brief pause', relatedNodeIds: ['port-la'], severity: 'info' },
  { type: 'geopolitical', title: 'New export control rules proposed for semiconductor equipment', relatedNodeIds: ['supplier-taipei', 'supplier-shenzhen'], severity: 'warning' },
  { type: 'geopolitical', title: 'Shipping insurers flag elevated risk in South China Sea routes', relatedNodeIds: ['hub-singapore', 'port-shanghai'], severity: 'watch' },
  { type: 'geopolitical', title: 'Bilateral trade talks announced between US and Mexico', relatedNodeIds: ['plant-mexico', 'supplier-mexico'], severity: 'info' },
  { type: 'geopolitical', title: 'Red Sea shipping lane risk advisory reissued', relatedNodeIds: ['port-rotterdam'], severity: 'watch' },
  { type: 'news', title: 'Meridian Devices named in industry supply resilience report', relatedNodeIds: [], severity: 'info' },
  { type: 'news', title: 'Competitor announces new plant in Vietnam', relatedNodeIds: [], severity: 'info' },
  { type: 'news', title: 'Electronics demand forecast revised upward for Q3', relatedNodeIds: [], severity: 'info' },
  { type: 'news', title: 'Semiconductor lead times shorten industry-wide', relatedNodeIds: ['supplier-shenzhen', 'supplier-taipei'], severity: 'info' },
  { type: 'weather', title: 'Heatwave strains power grid near Shenzhen industrial park', relatedNodeIds: ['supplier-shenzhen'], severity: 'watch' },
  { type: 'commodity', title: 'Aluminum prices stabilize after two-week climb', relatedNodeIds: [], severity: 'info' },
  { type: 'labor', title: 'Trucking capacity crunch reported in Mexico City corridor', relatedNodeIds: ['plant-mexico', 'supplier-mexico'], severity: 'watch' },
  { type: 'geopolitical', title: 'New free trade agreement talks progress in Southeast Asia', relatedNodeIds: ['hub-singapore'], severity: 'info' },
  { type: 'weather', title: 'Typhoon tracking models diverge on Taiwan landfall', relatedNodeIds: ['supplier-taipei'], severity: 'watch' },
  { type: 'commodity', title: 'Cobalt supply tightens as major mine reduces output', relatedNodeIds: [], severity: 'warning' },
  { type: 'tariff', title: 'India announces incentive scheme for electronics component exports', relatedNodeIds: ['supplier-mumbai'], severity: 'info' }
];

const eventTimestamps = [
  '2026-06-08T09:14:00Z', '2026-06-09T14:02:00Z', '2026-06-10T07:45:00Z', '2026-06-11T11:20:00Z',
  '2026-06-12T16:33:00Z', '2026-06-13T08:12:00Z', '2026-06-14T13:05:00Z', '2026-06-15T19:44:00Z',
  '2026-06-16T10:27:00Z', '2026-06-17T15:58:00Z', '2026-06-18T06:39:00Z', '2026-06-19T12:11:00Z',
  '2026-06-20T17:22:00Z', '2026-06-21T09:03:00Z', '2026-06-22T14:47:00Z', '2026-06-23T08:56:00Z',
  '2026-06-24T11:31:00Z', '2026-06-25T16:18:00Z', '2026-06-26T07:29:00Z', '2026-06-27T13:42:00Z',
  '2026-06-28T18:09:00Z', '2026-06-29T10:54:00Z', '2026-06-30T15:26:00Z', '2026-07-01T09:37:00Z',
  '2026-07-02T14:15:00Z', '2026-07-03T08:48:00Z', '2026-07-04T12:59:00Z', '2026-07-05T17:03:00Z',
  '2026-07-06T10:21:00Z', '2026-07-07T07:40:00Z'
];

const sources = ['Reuters Wire', 'AP Global', 'Bloomberg Terminal', 'GDACS Alert', 'NOAA Feed', 'Customs Docket Tracker', 'Freightwaves', 'Local Labor Bureau'];

const events = eventTemplates.map((tmpl, i) => ({
  id: `EVT-${String(2001 + i).padStart(5, '0')}`,
  type: tmpl.type,
  title: tmpl.title,
  summary: `${tmpl.title}. Automated monitoring detected this signal from open sources; impact assessment is being tracked against connected supply chain nodes.`,
  source: sources[i % sources.length],
  severity: tmpl.severity,
  confidence: Math.round((0.55 + ((i * 7) % 40) / 100) * 100) / 100,
  relatedNodeIds: tmpl.relatedNodeIds,
  timestamp: eventTimestamps[i % eventTimestamps.length],
  status: i % 6 === 0 ? 'resolved' : (i % 4 === 0 ? 'ack' : 'new')
}));

const scenarios = [
  {
    id: 'rotterdam-strike',
    name: 'Rotterdam Port Strike',
    description: 'Dockworkers strike halts all cargo movement through Rotterdam for an estimated 12 days.',
    targetNodeId: 'port-rotterdam',
    delayDays: 12,
    severity: 'critical'
  },
  {
    id: 'taiwan-typhoon',
    name: 'Taiwan Typhoon',
    description: 'A major typhoon makes landfall near Taipei, disrupting semiconductor assembly for an estimated 8 days.',
    targetNodeId: 'supplier-taipei',
    delayDays: 8,
    severity: 'critical'
  },
  {
    id: 'shenzhen-shutdown',
    name: 'Shenzhen Factory Shutdown',
    description: 'A regulatory shutdown halts production at the Shenzhen electronics cluster for an estimated 15 days.',
    targetNodeId: 'supplier-shenzhen',
    delayDays: 15,
    severity: 'critical'
  },
  {
    id: 'tariff-shock',
    name: 'Tariff Shock (+20%)',
    description: 'A new 20% tariff is imposed on electronics imports, compressing margin across internationally sourced SKUs.',
    tariffPct: 20,
    severity: 'warning'
  }
];

// Historical mitigations applied before the demo session starts, so Reports
// shows a real cost-averted trend and audit log instead of an empty state on
// first load. Net (avertedUsd - costUsd) across all entries sums to exactly
// kpis.costsAvertedYtd below, so the "Costs Averted Over Time" chart builds
// cleanly from $0 to that figure. Stored newest-first, matching the order
// server.js uses when it unshifts newly applied mitigations.
const auditLogChronological = [
  { type: 'reroute', title: 'Reroute via hub-singapore → dc-hamburg (ocean)', costUsd: 9200, avertedUsd: 210000, scenarioId: 'rotterdam-strike', appliedAt: '2026-05-25T09:14:00Z' },
  { type: 'safety_stock', title: 'Release safety stock buffer', costUsd: 5800, avertedUsd: 145000, scenarioId: 'rotterdam-strike', appliedAt: '2026-05-29T14:02:00Z' },
  { type: 'expedite_air', title: 'Expedite via air freight', costUsd: 61000, avertedUsd: 268000, scenarioId: 'taiwan-typhoon', appliedAt: '2026-06-02T08:45:00Z' },
  { type: 'qualify_supplier', title: 'Qualify backup supplier', costUsd: 90000, avertedUsd: 336000, scenarioId: 'shenzhen-shutdown', appliedAt: '2026-06-05T16:20:00Z' },
  { type: 'cost_sharing', title: 'Negotiate supplier cost-sharing', costUsd: 0, avertedUsd: 96000, scenarioId: 'tariff-shock', appliedAt: '2026-06-09T11:10:00Z' },
  { type: 'reprice', title: 'Reprice affected SKUs', costUsd: 11800, avertedUsd: 118000, scenarioId: 'tariff-shock', appliedAt: '2026-06-13T13:35:00Z' },
  { type: 'shift_sourcing', title: 'Shift sourcing to Mexico City Components SA', costUsd: 60000, avertedUsd: 152000, scenarioId: null, appliedAt: '2026-06-17T10:05:00Z' },
  { type: 'commodity_hedge', title: 'Hedge lithium exposure via forward contract', costUsd: 8200, avertedUsd: 87000, scenarioId: null, appliedAt: '2026-06-21T15:50:00Z' },
  { type: 'reroute', title: 'Reroute via hub-singapore → port-shanghai (ocean)', costUsd: 7400, avertedUsd: 195000, scenarioId: 'shenzhen-shutdown', appliedAt: '2026-06-25T09:25:00Z' },
  { type: 'safety_stock', title: 'Release safety stock buffer', costUsd: 4800, avertedUsd: 121000, scenarioId: 'taiwan-typhoon', appliedAt: '2026-06-29T12:40:00Z' },
  { type: 'expedite_air', title: 'Expedite via air freight', costUsd: 55000, avertedUsd: 244000, scenarioId: 'rotterdam-strike', appliedAt: '2026-07-02T14:15:00Z' },
  { type: 'qualify_supplier', title: 'Qualify backup supplier', costUsd: 45300, avertedUsd: 226500, scenarioId: null, appliedAt: '2026-07-05T10:30:00Z' }
];

const auditLog = auditLogChronological
  .map((entry, i) => ({
    id: `AUD-hist-${String(i + 1).padStart(2, '0')}`,
    mitigationId: `mit-hist-${String(i + 1).padStart(2, '0')}`,
    ...entry
  }))
  .reverse();

const seed = {
  meta: {
    company: 'Meridian Devices',
    revenue: '~$800M',
    generatedAt: '2026-07-07T08:00:00Z'
  },
  nodes,
  lanes,
  skus,
  purchaseOrders,
  events,
  scenarios,
  savedScenarios: [],
  auditLog,
  kpis: {
    costsAvertedYtd: 1840000,
    disruptionsHandled: 14,
    meanTimeToDetectHours: 2.4,
    meanTimeToMitigateHours: 6.1
  },
  account: {
    name: 'Sam Chen',
    email: 'sam.chen@meridiandevices.com',
    role: 'Operations Lead'
  }
};

fs.writeFileSync(path.join(__dirname, '..', 'data', 'seed.json'), JSON.stringify(seed, null, 2) + '\n');
console.log(`Seed written: ${nodes.length} nodes, ${lanes.length} lanes, ${skus.length} skus, ${purchaseOrders.length} POs, ${events.length} events.`);
