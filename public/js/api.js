(function () {
  async function postJson(url, body) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || 'Request failed');
    }
    return res.json();
  }

  async function getJson(url) {
    const res = await fetch(url);
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || 'Request failed');
    }
    return res.json();
  }

  window.Api = {
    getState: () => getJson('/api/state'),
    getEvents: () => getJson('/api/events'),
    disrupt: (scenarioId) => postJson('/api/disrupt', { scenarioId }),
    mitigate: (mitigationId) => postJson('/api/mitigate', { mitigationId }),
    whatif: (params) => postJson('/api/whatif', params),
    getScenarios: () => getJson('/api/scenarios'),
    saveScenario: (name, params) => postJson('/api/scenarios', { name, params }),
    ackAlert: (id) => postJson(`/api/alerts/${encodeURIComponent(id)}/ack`, {}),
    resolveAlert: (id) => postJson(`/api/alerts/${encodeURIComponent(id)}/resolve`, {}),
    reset: () => postJson('/api/reset', {}),
    getSettings: () => getJson('/api/settings'),
    saveSettings: (payload) => postJson('/api/settings', payload),
    getAccount: () => getJson('/api/account'),
    saveAccount: (payload) => postJson('/api/account', payload)
  };
})();
