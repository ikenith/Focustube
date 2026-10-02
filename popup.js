// FocusTube – popup.js v2.0
// No more message broadcasting — content.js listens to storage.onChanged directly.
// Popup just reads/writes storage. That's it.

const DEFAULTS = {
  paused: false,
  homeFeed: false,
  shorts: false,
  recommendations: false,
  comments: false,
  trending: false,
  endScreens: false,
  cards: false,
  notifications: false,
  searchSuggestions: false,
  exploreMenu: false,
  live: false,
  disableAutoplay: false,
};

const FEATURE_KEYS = Object.keys(DEFAULTS).filter(k => k !== 'paused');
let cached = { ...DEFAULTS };

// ── Render UI from settings ───────────────────────────────────────────────────

function render(s) {
  const paused = s.paused;

  // Master button
  const btn = document.getElementById('masterBtn');
  btn.textContent = paused ? 'Turn On' : 'Turn Off';
  btn.className = 'master-btn ' + (paused ? 'btn-on' : 'btn-off');

  // Status badge
  const badge = document.getElementById('globalStatus');
  badge.textContent = paused ? 'Paused' : 'Active';
  badge.className = 'status ' + (paused ? 'off' : 'on');

  // Each toggle
  FEATURE_KEYS.forEach(key => {
    const el = document.getElementById(key);
    if (!el) return;
    el.checked = !!s[key];
    el.disabled = paused;
    const row = el.closest('.toggle-row');
    if (row) {
      row.classList.toggle('active', !!s[key] && !paused);
      row.classList.toggle('dimmed', paused);
    }
  });
}

// ── Load ──────────────────────────────────────────────────────────────────────

chrome.storage.sync.get(DEFAULTS, s => {
  cached = s;
  render(s);
});

// ── Master button ─────────────────────────────────────────────────────────────

document.getElementById('masterBtn').addEventListener('click', () => {
  cached.paused = !cached.paused;
  render(cached);
  chrome.storage.sync.set(cached); // storage.onChanged in content.js handles the rest
});

// ── Individual toggles ────────────────────────────────────────────────────────

FEATURE_KEYS.forEach(key => {
  const el = document.getElementById(key);
  if (!el) return;
  el.addEventListener('change', () => {
    cached[key] = el.checked;
    const row = el.closest('.toggle-row');
    if (row) row.classList.toggle('active', el.checked);
    chrome.storage.sync.set(cached);
  });
});

// ── Reset ─────────────────────────────────────────────────────────────────────

document.getElementById('resetBtn').addEventListener('click', () => {
  cached = { ...DEFAULTS };
  render(cached);
  chrome.storage.sync.set(cached);
});
