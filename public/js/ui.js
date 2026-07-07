(function () {
  const NAV_PAGES = [
    { href: 'index.html', label: 'Digital Twin' },
    { href: 'scenarios.html', label: 'Scenarios' },
    { href: 'suppliers.html', label: 'Suppliers' },
    { href: 'products.html', label: 'Products' },
    { href: 'reports.html', label: 'Reports' }
  ];

  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));
  }

  const CURRENCY_SYMBOLS = { USD: '$', EUR: '€', GBP: '£' };

  function formatUsd(n) {
    const v = Number(n) || 0;
    const sign = v < 0 ? '-' : '';
    const symbol = CURRENCY_SYMBOLS[window.__afCurrency] || '$';
    return `${sign}${symbol}${Math.round(Math.abs(v)).toLocaleString('en-US')}`;
  }

  async function loadCurrencyPreference() {
    try {
      const settings = await Api.getSettings();
      window.__afCurrency = settings.currency || 'USD';
    } catch {
      window.__afCurrency = 'USD';
    }
  }

  function formatNum(n, digits = 0) {
    return Number(n).toLocaleString('en-US', { maximumFractionDigits: digits });
  }

  function timeAgo(iso) {
    const diffMs = Date.now() - new Date(iso).getTime();
    const s = Math.max(0, Math.floor(diffMs / 1000));
    if (s < 60) return `${s}s ago`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    const d = Math.floor(h / 24);
    return `${d}d ago`;
  }

  function currentPage() {
    const parts = window.location.pathname.split('/');
    const last = parts[parts.length - 1] || 'index.html';
    return last === '' ? 'index.html' : last;
  }

  const DEFAULT_ACCOUNT = { name: 'Sam Chen', email: 'sam.chen@meridiandevices.com', role: 'Operations Lead' };

  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    return (parts[0][0] + (parts[1] ? parts[1][0] : '')).toUpperCase();
  }

  async function loadAccountPreference() {
    try {
      const account = await Api.getAccount();
      window.__afAccount = account;
    } catch {
      window.__afAccount = DEFAULT_ACCOUNT;
    }
  }

  function updateAccountDisplay(account) {
    window.__afAccount = account;
    const el = document.querySelector('#topbar-root a[href="settings.html"]');
    if (!el) return;
    el.textContent = initials(account.name);
    el.title = `${account.name} · ${account.role} · Settings`;
  }

  function renderTopBar() {
    const root = document.getElementById('topbar-root');
    if (!root) return;
    const active = currentPage();
    const account = window.__afAccount || DEFAULT_ACCOUNT;

    const navHtml = NAV_PAGES.map((p) => {
      const cls = p.href === active ? 'nav-link-active' : 'nav-link';
      return `<a href="${p.href}" class="${cls}">${p.label}</a>`;
    }).join('');

    root.innerHTML = `
      <header class="sticky top-0 z-40 border-b border-border bg-bg/95 backdrop-blur">
        <div class="mx-auto max-w-[1600px] px-6 py-3 flex items-center justify-between gap-6">
          <div class="flex items-center gap-3 shrink-0">
            <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
              <circle cx="14" cy="14" r="12" stroke="#38C8DE" stroke-width="1.5" opacity="0.5"/>
              <circle cx="14" cy="14" r="7.5" stroke="#38C8DE" stroke-width="1.5" opacity="0.8"/>
              <circle cx="14" cy="14" r="2.5" fill="#38C8DE"/>
            </svg>
            <span class="font-head text-lg font-semibold tracking-tight text-ink">AlphaForecast</span>
          </div>
          <nav class="hidden md:flex items-center gap-1 overflow-x-auto">${navHtml}</nav>
          <div class="flex items-center gap-4 shrink-0">
            <div class="hidden lg:flex items-center gap-2 rounded-full border border-border px-3 py-1">
              <span class="relative flex h-2 w-2">
                <span class="absolute inline-flex h-full w-full rounded-full bg-success opacity-75 animate-ping"></span>
                <span class="relative inline-flex h-2 w-2 rounded-full bg-success"></span>
              </span>
              <span id="live-indicator" class="font-mono-num text-xs text-muted">LIVE · &mdash;</span>
            </div>
            <span id="topbar-clock" class="font-mono-num text-sm text-muted hidden sm:inline"></span>
            <a href="settings.html" class="flex h-8 w-8 items-center justify-center rounded-full bg-cyan/20 text-cyan text-xs font-semibold font-head border border-cyan/40 hover:bg-cyan/30 transition-colors" title="${escapeHtml(account.name)} · ${escapeHtml(account.role)} · Settings">${escapeHtml(initials(account.name))}</a>
          </div>
        </div>
        <nav class="md:hidden flex items-center gap-1 overflow-x-auto px-4 pb-2">${navHtml}</nav>
      </header>
    `;
  }

  function startClock() {
    const el = document.getElementById('topbar-clock');
    if (!el) return;
    function tick() {
      const now = new Date();
      el.textContent = now.toLocaleTimeString('en-US', { hour12: false }) + ' UTC-local';
    }
    tick();
    setInterval(tick, 1000);
  }

  async function refreshLiveIndicator() {
    const el = document.getElementById('live-indicator');
    if (!el) return;
    try {
      const { events } = await Api.getEvents();
      const cutoff = Date.now() - 60000;
      const recent = events.filter((e) => new Date(e.timestamp).getTime() >= cutoff).length;
      const rate = Math.max(recent, events.length ? 1 : 0);
      el.textContent = `LIVE DEMO · ${rate} signal${rate === 1 ? '' : 's'}/min`;
    } catch {
      el.textContent = 'LIVE DEMO · —';
    }
  }

  function startLiveIndicator() {
    refreshLiveIndicator();
    setInterval(refreshLiveIndicator, 5000);
  }

  function ensureToastContainer() {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'fixed bottom-5 right-5 z-50 flex flex-col gap-2 w-[360px]';
      document.body.appendChild(container);
    }
    return container;
  }

  const TOAST_STYLES = {
    success: { border: 'border-success/50', dot: 'bg-success' },
    error: { border: 'border-critical/50', dot: 'bg-critical' },
    warning: { border: 'border-warning/50', dot: 'bg-warning' },
    info: { border: 'border-cyan/50', dot: 'bg-cyan' }
  };

  function toast(message, type = 'info') {
    const container = ensureToastContainer();
    const style = TOAST_STYLES[type] || TOAST_STYLES.info;
    const el = document.createElement('div');
    el.className = `card ${style.border} px-4 py-3 shadow-lg flex items-start gap-2.5 animate-countIn`;
    el.innerHTML = `
      <span class="mt-1 h-2 w-2 rounded-full ${style.dot} shrink-0"></span>
      <span class="text-sm text-ink leading-snug">${escapeHtml(message)}</span>
    `;
    container.appendChild(el);
    setTimeout(() => {
      el.style.transition = 'opacity 0.3s ease';
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 300);
    }, 4200);
  }

  async function initPage() {
    await loadAccountPreference();
    renderTopBar();
    startClock();
    startLiveIndicator();
    await loadCurrencyPreference();
  }

  const AI_SPARK_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 2l1.9 5.1L19 9l-5.1 1.9L12 16l-1.9-5.1L5 9l5.1-1.9L12 2z" fill="currentColor"/>
    <path d="M19.5 14l1 2.5L23 17.5l-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1 1-2.5z" fill="currentColor" opacity="0.65"/>
  </svg>`;

  function aiBadge(label) {
    return `<span class="inline-flex items-center gap-1.5 text-cyan">${AI_SPARK_SVG}<span class="text-xs uppercase tracking-wide font-semibold">${escapeHtml(label)}</span></span>`;
  }

  window.UI = {
    escapeHtml,
    formatUsd,
    formatNum,
    timeAgo,
    toast,
    aiBadge,
    initPage,
    updateAccountDisplay,
    initials,
    NAV_PAGES
  };
})();
