// FocusTube – content.js v3.0
//
// Architecture:
//   • Home feed  → JavaScript polling (because page-subtype="home" is set async by YT's JS)
//   • Everything else → CSS class toggling on <html> (instant, no timing issues)
//   • Real-time updates → chrome.storage.onChanged (no message passing needed)

const DEFAULTS = {
  paused:            false,
  homeFeed:          true,
  shorts:            true,
  recommendations:   true,
  comments:          true,
  trending:          true,
  endScreens:        true,
  cards:             true,
  notifications:     false,
  searchSuggestions: false,
  exploreMenu:       false,
  live:              false,
  disableAutoplay:   false,
};

// ─────────────────────────────────────────────────────────────────────────────
// CSS — everything EXCEPT homeFeed (that's handled by JS below)
// All rules are gated on ft-hide-* classes we set on <html>
// ─────────────────────────────────────────────────────────────────────────────

const CSS = `
/* Shorts — shelf containers */
html.ft-hide-shorts ytd-rich-shelf-renderer[is-shorts],
html.ft-hide-shorts ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts]),
html.ft-hide-shorts ytd-reel-shelf-renderer,
html.ft-hide-shorts ytd-reel-item-renderer
{ display: none !important; }

/* Shorts — sidebar nav link */
html.ft-hide-shorts ytd-guide-entry-renderer:has([title='Shorts']),
html.ft-hide-shorts ytd-mini-guide-entry-renderer:has([title='Shorts'])
{ display: none !important; }

/* Shorts — channel page tab */
html.ft-hide-shorts yt-tab-shape[tab-title='Shorts']
{ display: none !important; }

/* Shorts — /shorts/ URL page */
html.ft-page-shorts.ft-hide-shorts ytd-browse
{ display: none !important; }

/* Recommendations (right sidebar on watch page) */
html.ft-hide-recommendations #secondary.ytd-watch-flexy,
html.ft-hide-recommendations ytd-watch-next-secondary-results-renderer
{ display: none !important; }

/* Comments */
html.ft-hide-comments #comments,
html.ft-hide-comments ytd-comments
{ display: none !important; }

/* Trending */
html.ft-hide-trending ytd-guide-entry-renderer:has([href='/feed/trending']),
html.ft-hide-trending ytd-browse[page-subtype='trending']
{ display: none !important; }

/* End screens */
html.ft-hide-endScreens .ytp-ce-element,
html.ft-hide-endScreens .ytp-endscreen-content
{ display: none !important; }

/* Cards */
html.ft-hide-cards .ytp-cards-teaser,
html.ft-hide-cards .ytp-cards-button,
html.ft-hide-cards .ytp-card-ui
{ display: none !important; }

/* Notification bell */
html.ft-hide-notifications ytd-notification-topbar-button-renderer
{ display: none !important; }

/* Search suggestions dropdown */
html.ft-hide-searchSuggestions ytd-searchbox ytd-search-suggestions
{ display: none !important; }

/* Explore section in sidebar */
html.ft-hide-exploreMenu #sections.ytd-guide-renderer > ytd-guide-section-renderer:nth-child(2)
{ display: none !important; }

/* Live shelves */
html.ft-hide-live ytd-rich-shelf-renderer[is-live]
{ display: none !important; }

/* Autoplay toggle button */
html.ft-hide-disableAutoplay .ytp-autonav-toggle-button-container
{ display: none !important; }
`;

// ─────────────────────────────────────────────────────────────────────────────
// State
// ─────────────────────────────────────────────────────────────────────────────

let S = { ...DEFAULTS }; // current settings
const html = document.documentElement;
let homeFeedTimer = null;

// ─────────────────────────────────────────────────────────────────────────────
// CSS injection — once, never re-injected (toggling is done via classes)
// ─────────────────────────────────────────────────────────────────────────────

function injectCSS() {
  if (document.getElementById('ft')) return;
  const el = document.createElement('style');
  el.id = 'ft';
  el.textContent = CSS;
  (document.head || html).appendChild(el);
}

// ─────────────────────────────────────────────────────────────────────────────
// Page-type class — set from URL, never depends on YouTube's async attributes
// ─────────────────────────────────────────────────────────────────────────────

function setPageClass() {
  const p = location.pathname;
  html.classList.remove('ft-page-home', 'ft-page-watch', 'ft-page-shorts', 'ft-page-search');
  if (p === '/')                html.classList.add('ft-page-home');
  if (p.startsWith('/watch'))   html.classList.add('ft-page-watch');
  if (p.startsWith('/shorts'))  html.classList.add('ft-page-shorts');
  if (p.startsWith('/results')) html.classList.add('ft-page-search');
}

// ─────────────────────────────────────────────────────────────────────────────
// Home feed — JavaScript approach because page-subtype is async
//
// Strategy: poll for ytd-browse[page-subtype="home"] up to 3s.
// Hide/show the element itself (not a child) — same as uBlock Origin.
// ytd-browse is safe to hide entirely: header + sidebar are siblings, not children.
// ─────────────────────────────────────────────────────────────────────────────

function applyHomeFeed() {
  clearTimeout(homeFeedTimer);

  // Only relevant on home page
  if (location.pathname !== '/') return;

  const shouldHide = !S.paused && S.homeFeed;
  let attempts = 0;

  const tryApply = () => {
    // Try attribute selector first
    let browse = document.querySelector("ytd-browse[page-subtype='home']");

    // Fallback during initial load: find any ytd-browse on '/' that has no
    // conflicting page-subtype (subscriptions, trending etc.)
    if (!browse) {
      const all = document.querySelectorAll('ytd-browse');
      for (const b of all) {
        const sub = b.getAttribute('page-subtype');
        if (!sub || sub === 'home') { browse = b; break; }
      }
    }

    if (browse) {
      browse.style.setProperty('display', shouldHide ? 'none' : '', 'important');
      return; // done
    }

    // Not found yet — retry up to 3 seconds
    if (++attempts < 30) {
      homeFeedTimer = setTimeout(tryApply, 100);
    }
  };

  tryApply();
}

function resetHomeFeed() {
  // Unhide any browse element we may have hidden
  document.querySelectorAll('ytd-browse').forEach(b => {
    b.style.removeProperty('display');
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Apply all settings
// ─────────────────────────────────────────────────────────────────────────────

function applyAll(settings) {
  S = { ...DEFAULTS, ...settings };
  const paused = S.paused;

  // CSS feature classes
  for (const key of Object.keys(DEFAULTS)) {
    if (key === 'paused') continue;
    html.classList.toggle(`ft-hide-${key}`, !paused && !!S[key]);
  }

  // Home feed via JS
  if (!paused && S.homeFeed) {
    applyHomeFeed();
  } else {
    resetHomeFeed();
  }

  // Autoplay button click
  if (!paused && S.disableAutoplay) {
    const btn = document.querySelector('.ytp-autonav-toggle-button');
    if (btn && btn.getAttribute('aria-checked') === 'true') btn.click();
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Boot
// ─────────────────────────────────────────────────────────────────────────────

injectCSS();
setPageClass();
chrome.storage.sync.get(DEFAULTS, applyAll);

// ─────────────────────────────────────────────────────────────────────────────
// Real-time — storage.onChanged fires whenever popup changes anything
// Works even if tab was open before extension was installed
// ─────────────────────────────────────────────────────────────────────────────

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync') return;
  const updated = { ...S };
  for (const [key, { newValue }] of Object.entries(changes)) updated[key] = newValue;
  applyAll(updated);
});

// ─────────────────────────────────────────────────────────────────────────────
// SPA navigation — YouTube never does full reloads
// ─────────────────────────────────────────────────────────────────────────────

let lastPath = location.pathname;

function onNav() {
  setPageClass();
  applyHomeFeed(); // re-poll on every navigation
}

const _push = history.pushState.bind(history);
history.pushState = function (...a) {
  _push(...a);
  if (location.pathname !== lastPath) { lastPath = location.pathname; onNav(); }
};
window.addEventListener('popstate', () => {
  if (location.pathname !== lastPath) { lastPath = location.pathname; onNav(); }
});

// ─────────────────────────────────────────────────────────────────────────────
// MutationObserver — re-apply home feed when YouTube injects page content
// (YouTube renders page-subtype attribute after a DOM mutation)
// ─────────────────────────────────────────────────────────────────────────────

let moLocked = false;
let moTimer = null;

const mo = new MutationObserver(() => {
  if (moLocked) return;
  clearTimeout(moTimer);
  moTimer = setTimeout(() => {
    moLocked = true;
    if (location.pathname === '/' && !S.paused && S.homeFeed) applyHomeFeed();
    moLocked = false;
  }, 200);
});

function attachObserver() {
  mo.observe(document.querySelector('ytd-app') || document.body,
    { childList: true, subtree: true });
}

if (document.body) attachObserver();
else document.addEventListener('DOMContentLoaded', attachObserver);
