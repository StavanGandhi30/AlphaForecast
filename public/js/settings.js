(function () {
  let settings = null;
  let account = null;

  function renderAccount() {
    document.getElementById('account-avatar').textContent = UI.initials(account.name);
    document.getElementById('ctl-account-name').value = account.name;
    document.getElementById('ctl-account-email').value = account.email;
    document.getElementById('ctl-account-role').value = account.role;
  }

  async function saveAccount() {
    const btn = document.getElementById('save-account-btn');
    const name = document.getElementById('ctl-account-name').value.trim();
    const email = document.getElementById('ctl-account-email').value.trim();
    const role = document.getElementById('ctl-account-role').value;
    if (!name || !email) {
      UI.toast('Name and email are required.', 'warning');
      return;
    }
    btn.disabled = true;
    try {
      account = await Api.saveAccount({ name, email, role });
      renderAccount();
      UI.updateAccountDisplay(account);
      UI.toast('Account saved.', 'success');
    } catch (err) {
      UI.toast(err.message || 'Failed to save account', 'error');
    } finally {
      btn.disabled = false;
    }
  }

  function renderToggle() {
    const btn = document.getElementById('toggle-ambient');
    const on = settings.ambientEnabled;
    btn.textContent = on ? 'On' : 'Off';
    btn.setAttribute('aria-checked', String(on));
    btn.className = on ? 'btn-primary w-24' : 'btn-ghost w-24';
  }

  function renderControls() {
    renderToggle();
    document.getElementById('ctl-speed').value = settings.ambientIntervalMs;
    document.getElementById('val-speed').textContent = `${(settings.ambientIntervalMs / 1000).toFixed(0)}s`;
    document.getElementById('ctl-threshold').value = settings.alertSeverityThreshold;
    document.getElementById('ctl-currency').value = settings.currency;
  }

  async function saveSettings() {
    const btn = document.getElementById('save-settings-btn');
    btn.disabled = true;
    try {
      const payload = {
        ambientEnabled: settings.ambientEnabled,
        ambientIntervalMs: Number(document.getElementById('ctl-speed').value),
        alertSeverityThreshold: document.getElementById('ctl-threshold').value,
        currency: document.getElementById('ctl-currency').value
      };
      settings = await Api.saveSettings(payload);
      window.__afCurrency = settings.currency;
      renderControls();
      UI.toast('Settings saved.', 'success');
    } catch (err) {
      UI.toast(err.message || 'Failed to save settings', 'error');
    } finally {
      btn.disabled = false;
    }
  }

  async function toggleAmbient() {
    settings.ambientEnabled = !settings.ambientEnabled;
    renderToggle();
    try {
      settings = await Api.saveSettings({ ambientEnabled: settings.ambientEnabled });
      UI.toast(`Ambient feed ${settings.ambientEnabled ? 'enabled' : 'disabled'}.`, 'info');
      renderControls();
    } catch (err) {
      UI.toast(err.message || 'Failed to update setting', 'error');
    }
  }

  async function resetDemo() {
    if (!window.confirm('This will restore all nodes, lanes, purchase orders, events, and the audit log to the original seed data. Continue?')) {
      return;
    }
    const btn = document.getElementById('reset-btn');
    btn.disabled = true;
    try {
      await Api.reset();
      UI.toast('Demo data has been reset.', 'success');
    } catch (err) {
      UI.toast(err.message || 'Failed to reset demo data', 'error');
    } finally {
      btn.disabled = false;
    }
  }

  async function init() {
    await UI.initPage();
    try {
      settings = await Api.getSettings();
      renderControls();
    } catch (err) {
      UI.toast('Failed to load settings', 'error');
    }

    try {
      account = await Api.getAccount();
      renderAccount();
    } catch (err) {
      UI.toast('Failed to load account', 'error');
    }

    try {
      const state = await Api.getState();
      document.getElementById('account-org').textContent = state.meta.company;
    } catch (err) {
      // non-fatal
    }

    document.getElementById('toggle-ambient').addEventListener('click', toggleAmbient);
    document.getElementById('ctl-speed').addEventListener('input', () => {
      document.getElementById('val-speed').textContent = `${(document.getElementById('ctl-speed').value / 1000).toFixed(0)}s`;
    });
    document.getElementById('save-settings-btn').addEventListener('click', saveSettings);
    document.getElementById('save-account-btn').addEventListener('click', saveAccount);
    document.getElementById('reset-btn').addEventListener('click', resetDemo);
  }

  init();
})();
