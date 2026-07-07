const fs = require('fs');
const path = require('path');

const SEED_PATH = path.join(__dirname, '..', 'data', 'seed.json');
const STATE_PATH = path.join(__dirname, '..', 'data', 'state.json');

const DEFAULT_SETTINGS = {
  ambientEnabled: true,
  ambientIntervalMs: 7000,
  alertSeverityThreshold: 'info',
  currency: 'USD'
};

const DEFAULT_ACCOUNT = {
  name: 'Sam Chen',
  email: 'sam.chen@meridiandevices.com',
  role: 'Operations Lead'
};

function loadSeed() {
  return JSON.parse(fs.readFileSync(SEED_PATH, 'utf8'));
}

function withDefaults(s) {
  if (!s.settings) s.settings = { ...DEFAULT_SETTINGS };
  if (!s.account) s.account = { ...DEFAULT_ACCOUNT };
  if (!s.savedScenarios) s.savedScenarios = [];
  if (!s.auditLog) s.auditLog = [];
  if (!s.lastMitigations) s.lastMitigations = [];
  if (s.lastBlastRadius === undefined) s.lastBlastRadius = null;
  return s;
}

function loadInitial() {
  if (fs.existsSync(STATE_PATH)) {
    try {
      return withDefaults(JSON.parse(fs.readFileSync(STATE_PATH, 'utf8')));
    } catch (err) {
      console.warn('[state] Failed to parse data/state.json, restoring from seed:', err.message);
    }
  }
  return withDefaults(loadSeed());
}

let state = loadInitial();

function get() {
  return state;
}

function save() {
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));
}

function reset() {
  state = withDefaults(loadSeed());
  save();
  return state;
}

function mutate(fn) {
  fn(state);
  save();
  return state;
}

module.exports = { get, save, reset, mutate, DEFAULT_SETTINGS, DEFAULT_ACCOUNT };
