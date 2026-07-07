const TEMPLATES = [
  { type: 'weather', title: 'Storm system tracking toward {node}', severity: 'watch' },
  { type: 'weather', title: 'Extreme heat advisory issued near {node}', severity: 'info' },
  { type: 'commodity', title: 'Lithium spot price ticks up on regional demand', severity: 'info', nodeless: true },
  { type: 'commodity', title: 'Copper futures volatility increases', severity: 'watch', nodeless: true },
  { type: 'tariff', title: 'New customs inspection rules affecting {node}', severity: 'info' },
  { type: 'labor', title: 'Labor union files grievance near {node}', severity: 'watch' },
  { type: 'geopolitical', title: 'Regional trade advisory updated for {node}', severity: 'info' },
  { type: 'news', title: 'Industry analysts note capacity shift near {node}', severity: 'info' },
  { type: 'weather', title: 'Port congestion easing at {node}', severity: 'info' },
  { type: 'labor', title: 'Shift schedule change reported at {node}', severity: 'info' }
];

const SOURCES = ['Reuters Wire', 'AP Global', 'Bloomberg Terminal', 'GDACS Alert', 'NOAA Feed', 'Freightwaves', 'Customs Docket Tracker'];

let counter = 1;

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function generateAmbientEvent(state) {
  const template = pick(TEMPLATES);
  const node = template.nodeless ? null : pick(state.nodes);
  const title = node ? template.title.replace('{node}', node.name) : template.title;
  const confidence = Math.round((0.5 + Math.random() * 0.45) * 100) / 100;

  const id = `EVT-AMB-${Date.now()}-${counter++}`;

  return {
    id,
    type: template.type,
    title,
    summary: `${title}. Detected by continuous ambient monitoring across live source feeds.`,
    source: pick(SOURCES),
    severity: template.severity,
    confidence,
    relatedNodeIds: node ? [node.id] : [],
    timestamp: new Date().toISOString(),
    status: 'new'
  };
}

module.exports = { generateAmbientEvent };
