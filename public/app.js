// CyberPulse frontend — magazine bento grid with customization.

// ---------------------------------------------------------------------------
// Theme toggle — the initial theme is applied by the inline script in <head>.
// ---------------------------------------------------------------------------
const themeToggle = document.getElementById("theme-toggle");
if (themeToggle) {
  const syncLabel = () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    themeToggle.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
  };
  syncLabel();
  themeToggle.addEventListener("click", () => {
    const root = document.documentElement;
    const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    try { localStorage.setItem("theme", next); } catch (e) {}
    syncLabel();
  });
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const CATEGORY_COLORS = {
  "Ransomware": "#b3241a",
  "Vulnerabilities/Zero-days": "#9a6410",
  "Data Breaches": "#a03a5c",
  "Malware": "#6344ad",
  "Phishing/Social Engineering": "#0a6f78",
  "Cloud & Supply Chain": "#2f66a8",
  "AI & Security": "#367343",
  "Policy & Law": "#6b7030",
  "Other": "#6f7a71",
};

const SOURCE_DEFS = [
  { key: "bleepingcomputer", label: "BleepingComputer", type: "news" },
  { key: "thehackernews", label: "The Hacker News", type: "news" },
  { key: "krebs", label: "Krebs on Security", type: "news" },
  { key: "advisories", label: "GitHub Advisories", type: "cves" },
  { key: "reddit", label: "Reddit", type: "forums" },
  { key: "hackernews", label: "Hacker News (forum)", type: "forums" },
  { key: "lobsters", label: "Lobsters", type: "forums" },
];

const NEWS_SOURCE_KEY = {
  "BleepingComputer": "bleepingcomputer",
  "The Hacker News": "thehackernews",
  "Krebs on Security": "krebs",
};
const FORUM_PLATFORM_KEY = { "Reddit": "reddit", "Hacker News": "hackernews", "Lobsters": "lobsters" };

const DEFAULT_SETTINGS = {
  sources: {
    bleepingcomputer: true, thehackernews: true, krebs: true,
    advisories: true, reddit: true, hackernews: true, lobsters: true,
  },
  sections: { news: true, attacks: true, forums: true, learn: true, kev: true },
  widgetOrder: ["attacks", "forums", "learn", "kev"],
  favoriteCategories: [],
  mutedKeywords: [],
  density: "comfortable",
};

const WIDGET_SECTIONS = ["attacks", "forums", "learn", "kev"];

const VIEW_META = {
  news: {
    title: "News",
    desc: "The latest security headlines, ranked by recency.",
  },
  attacks: {
    title: "Attacks",
    desc: "Newly disclosed vulnerabilities, zero-days, and exploited flaws.",
  },
  forums: {
    title: "Forums",
    desc: "What practitioners are discussing on Reddit, Hacker News, and Lobsters.",
  },
  learn: {
    title: "Learn",
    desc: "Plain-language definitions and curated starting points for security fundamentals.",
  },
  kev: {
    title: "Actively Exploited",
    desc: "CISA-flagged vulnerabilities with confirmed exploitation in the wild.",
  },
};
const VIEW_IDS = Object.keys(VIEW_META);

const SETTINGS_KEY = "cyberpulse-settings";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function escapeHtml(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

function timeAgo(iso) {
  if (!iso) return "";
  const ms = new Date(iso).getTime();
  if (isNaN(ms)) return "";
  const s = Math.max(1, Math.floor((Date.now() - ms) / 1000));
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return `${mo}mo ago`;
  return `${Math.floor(mo / 12)}y ago`;
}

function categoryColor(category) {
  return CATEGORY_COLORS[category] || CATEGORY_COLORS["Other"];
}

function readingTime(snippet) {
  if (!snippet) return "";
  const words = snippet.trim().split(/\s+/).length;
  return `${Math.max(1, Math.round(words / 220))} min read`;
}

function truncate(s, n) {
  s = String(s || "").trim();
  return s.length > n ? s.slice(0, n).trimEnd() + "…" : s;
}

function status(text, action) {
  const p = document.createElement("p");
  p.className = "status";
  p.textContent = text;
  if (action) {
    const btn = el("button", "status__action", action.label);
    btn.type = "button";
    btn.addEventListener("click", action.onClick);
    p.appendChild(btn);
  }
  return p;
}

function scrollBehavior() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

function statusItem(text, action) {
  const li = document.createElement("li");
  li.className = "status";
  li.textContent = text;
  if (action) {
    const btn = el("button", "status__action", action.label);
    btn.type = "button";
    btn.addEventListener("click", action.onClick);
    li.appendChild(btn);
  }
  return li;
}

let announceTimer = null;
function announce(message) {
  const region = document.getElementById("live-region");
  if (!region) return;
  region.textContent = "";
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => { region.textContent = message; }, 30);
}

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

const ICON_ATTRS = 'class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
const ICONS = {
  bookmark: `<svg ${ICON_ATTRS}><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>`,
  arrow: `<svg ${ICON_ATTRS}><path d="M7 17 17 7"></path><path d="M7 7h10v10"></path></svg>`,
  grip: `<svg ${ICON_ATTRS}><circle cx="9" cy="6" r="1"></circle><circle cx="15" cy="6" r="1"></circle><circle cx="9" cy="12" r="1"></circle><circle cx="15" cy="12" r="1"></circle><circle cx="9" cy="18" r="1"></circle><circle cx="15" cy="18" r="1"></circle></svg>`,
  close: `<svg ${ICON_ATTRS}><path d="M18 6 6 18M6 6l12 12"></path></svg>`,
};

// ---------------------------------------------------------------------------
// Settings (persisted in localStorage)
// ---------------------------------------------------------------------------
function loadSettings() {
  let s = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      s = { ...s, ...p, sources: { ...s.sources, ...p.sources }, sections: { ...s.sections, ...p.sections } };
    }
  } catch (e) {}
  return s;
}

let settings = loadSettings();
function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {}
}

function loadBookmarks() {
  try { return JSON.parse(localStorage.getItem("cyberpulse-bookmarks") || "[]"); } catch (e) { return []; }
}
function saveBookmarks() {
  try { localStorage.setItem("cyberpulse-bookmarks", JSON.stringify(bookmarks)); } catch (e) {}
}
function isBookmarked(link) { return bookmarks.includes(link); }
function toggleBookmark(link) {
  if (bookmarks.includes(link)) bookmarks = bookmarks.filter((x) => x !== link);
  else bookmarks.push(link);
  saveBookmarks();
  renderBento();
  renderSavedToggle();
}

function loadRead() {
  try { return JSON.parse(localStorage.getItem("cyberpulse-read") || "[]"); } catch (e) { return []; }
}
function saveRead() {
  try { localStorage.setItem("cyberpulse-read", JSON.stringify(read)); } catch (e) {}
}
function isRead(link) { return read.includes(link); }
function markRead(link) {
  if (!link || read.includes(link)) return;
  read.push(link);
  saveRead();
  renderBento();
}
function markAllRead() {
  state.news.forEach((i) => { if (!read.includes(i.link)) read.push(i.link); });
  saveRead();
  renderBento();
}
function allNewsRead() {
  return state.news.length > 0 && state.news.every((i) => isRead(i.link));
}
function markAllUnread() {
  const newsLinks = new Set(state.news.map((i) => i.link));
  read = read.filter((link) => !newsLinks.has(link));
  saveRead();
  renderBento();
}
function syncMarkAllButton() {
  const btn = document.getElementById("mark-all-read");
  if (!btn) return;
  const allRead = allNewsRead();
  btn.textContent = allRead ? "Mark all unread" : "Mark all read";
  btn.setAttribute("aria-pressed", allRead ? "true" : "false");
}

// ---------------------------------------------------------------------------
// State + filters (transient, not persisted)
// ---------------------------------------------------------------------------
const state = { news: [], cves: [], forums: [], kev: [], categories: {}, learn: { glossary: [], learningPaths: [] } };
const filter = { source: "all", category: "all", severity: "all", time: "all" };
let currentView = "news";
let searchQuery = "";
let bookmarks = loadBookmarks();
let savedOnly = false;
let read = loadRead();

function hasActiveFilters() {
  return Boolean(searchQuery) || savedOnly ||
    [filter.source, filter.category, filter.severity, filter.time].some((v) => v !== "all");
}

function updateSectionCount(text) {
  const node = document.getElementById("section-count");
  if (node) node.textContent = text;
}

function updateSectionMeta() {
  const meta = VIEW_META[currentView] || VIEW_META.news;
  const title = document.getElementById("section-title");
  const desc = document.getElementById("section-desc");
  if (title) title.textContent = meta.title;
  if (desc) desc.textContent = meta.desc;
  document.title = currentView === "news"
    ? "CyberPulse — Security News & New Attacks"
    : `${meta.title} — CyberPulse`;
  const filterbar = document.getElementById("filterbar");
  if (filterbar) filterbar.hidden = currentView === "learn" || currentView === "kev";
}

function updateFilterUI() {
  const toggle = document.getElementById("filter-toggle");
  const badge = document.getElementById("filter-badge");
  const reset = document.getElementById("filter-reset");
  const count = [
    Boolean(searchQuery),
    savedOnly,
    filter.source !== "all",
    filter.category !== "all",
    filter.severity !== "all",
    filter.time !== "all",
  ].filter(Boolean).length;
  if (badge) {
    badge.hidden = count === 0;
    badge.textContent = count || "";
  }
  if (reset) reset.disabled = count === 0;
  if (toggle) {
    const bar = document.getElementById("filterbar");
    toggle.setAttribute("aria-expanded", bar && bar.classList.contains("filterbar--open") ? "true" : "false");
  }
}

// ---------------------------------------------------------------------------
// Filtering helpers
// ---------------------------------------------------------------------------
function isFavorite(cat) { return settings.favoriteCategories.includes(cat); }

function hasMutedKeyword(title) {
  const t = String(title || "").toLowerCase();
  return settings.mutedKeywords.some((k) => t.includes(k.toLowerCase()));
}

function inTimeRange(iso) {
  if (filter.time === "all" || !iso) return true;
  const ms = new Date(iso).getTime();
  if (isNaN(ms)) return true;
  const age = Date.now() - ms;
  if (filter.time === "today") return age < 86400000;
  if (filter.time === "7d") return age < 7 * 86400000;
  if (filter.time === "30d") return age < 30 * 86400000;
  return true;
}

function matchesSearch(text) {
  if (!searchQuery) return true;
  return String(text || "").toLowerCase().includes(searchQuery);
}

function newsSourceKey(i) { return NEWS_SOURCE_KEY[i.source]; }
function forumKey(p) { return FORUM_PLATFORM_KEY[p.platform]; }

function isNewsEnabled(i) {
  const key = newsSourceKey(i);
  return key ? settings.sources[key] !== false : true;
}
function isForumEnabled(p) {
  const key = forumKey(p);
  return key ? settings.sources[key] !== false : true;
}
function passesSourceFilter(key) {
  return filter.source === "all" || filter.source === key;
}

// ---------------------------------------------------------------------------
// Visible-content pipelines
// ---------------------------------------------------------------------------
function visibleNews() {
  const items = state.news.filter((i) => {
    if (!isNewsEnabled(i)) return false;
    if (!passesSourceFilter(newsSourceKey(i))) return false;
    if (hasMutedKeyword(i.title)) return false;
    if (filter.category !== "all" && i.category !== filter.category) return false;
    if (!inTimeRange(i.date)) return false;
    if (!matchesSearch(i.title)) return false;
    if (savedOnly && !isBookmarked(i.link)) return false;
    return true;
  });
  items.sort((a, b) => {
    const fa = isFavorite(a.category), fb = isFavorite(b.category);
    if (fa !== fb) return fa ? -1 : 1;
    return new Date(b.date || 0) - new Date(a.date || 0);
  });
  return items;
}

function visibleCves() {
  return state.cves.filter((cve) => {
    if (settings.sources.advisories === false) return false;
    if (!passesSourceFilter("advisories")) return false;
    if (filter.severity !== "all" && (cve.severity || "unknown").toLowerCase() !== filter.severity) return false;
    if (!inTimeRange(cve.published)) return false;
    if (!matchesSearch((cve.summary || "") + " " + (cve.cve || cve.id || ""))) return false;
    return true;
  });
}

function visibleForums() {
  return state.forums
    .filter((p) => {
      if (!isForumEnabled(p)) return false;
      if (!passesSourceFilter(forumKey(p))) return false;
      if (!inTimeRange(p.date)) return false;
      if (!matchesSearch(p.title)) return false;
      return true;
    })
    .sort((a, b) => (b.score || 0) - (a.score || 0));
}

function visibleLearn() {
  if (!searchQuery) return state.learn;
  return {
    glossary: state.learn.glossary.filter((g) => matchesSearch(g.term + " " + g.definition)),
    learningPaths: state.learn.learningPaths.filter((l) => matchesSearch(l.title)),
  };
}

function flattenForums(f) {
  const out = [];
  const labels = { reddit: "Reddit", hackernews: "Hacker News", lobsters: "Lobsters" };
  for (const [key, group] of Object.entries(f || {})) {
    if (!group || group.error || !group.items) continue;
    group.items.forEach((p) => out.push({ ...p, platform: p.platform || labels[key] || key }));
  }
  return out;
}

function setNews(news) {
  state.news = news
    .flatMap((src) => (src.items || []).map((item) => ({ ...item, source: src.source })))
    .filter((i) => i && i.title)
    .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
}

const lastUpdated = { news: 0, cves: 0, forums: 0, kev: 0 };

async function refreshSection(section) {
  const btn = document.querySelector(`.refresh-btn[data-section="${section}"]`);
  if (btn) btn.classList.add("spinning");
  try {
    if (section === "news") {
      const [news, cats] = await Promise.all([
        fetch("/api/news?refresh=1").then((r) => r.json()),
        fetch("/api/categories?refresh=1").then((r) => r.json()),
      ]);
      setNews(news);
      state.categories = cats || {};
      lastUpdated.news = Date.now();
      renderFilterBar();
    } else if (section === "cves") {
      const cves = await fetch("/api/cves?refresh=1").then((r) => r.json());
      state.cves = Array.isArray(cves) ? cves : [];
      lastUpdated.cves = Date.now();
    } else if (section === "forums") {
      const forums = await fetch("/api/forums?refresh=1").then((r) => r.json());
      state.forums = flattenForums(forums);
      lastUpdated.forums = Date.now();
    } else if (section === "kev") {
      const kev = await fetch("/api/kev?refresh=1").then((r) => r.json());
      state.kev = Array.isArray(kev) ? kev : [];
      lastUpdated.kev = Date.now();
    }
    renderBento(); renderCves(); renderForums(); renderKev(); renderTicker();
    updateUpdatedLabels();
    announce("Refreshed " + section);
  } catch (err) {
    console.error("Refresh failed:", err);
    announce(`Couldn't refresh ${section}. Please try again.`);
  } finally {
    if (btn) btn.classList.remove("spinning");
  }
}

function updateUpdatedLabels() {
  ["news", "cves", "forums", "kev"].forEach((section) => {
    const node = document.getElementById("updated-" + section);
    if (!node) return;
    node.textContent = lastUpdated[section] ? "Updated " + timeAgo(new Date(lastUpdated[section]).toISOString()) : "";
  });
}

// ---------------------------------------------------------------------------
// Renderers
// ---------------------------------------------------------------------------
function newsCard(item, cls) {
  const e = document.createElement("article");
  e.className = "card " + cls;
  e.dataset.category = item.category;
  e.style.setProperty("--cat-color", categoryColor(item.category));
  const fav = isFavorite(item.category);
  if (fav) e.classList.add("card--favorite");
  if (isRead(item.link)) e.classList.add("card--read");
  const saved = isBookmarked(item.link);
  const time = timeAgo(item.date);
  const metaTime = time ? `<span class="card__dot">·</span><span class="card__time">${time}</span>` : "";
  const read = readingTime(item.snippet);
  const metaRead = read ? `<span class="card__dot">·</span><span class="card__time">${read}</span>` : "";
  const showSnippet = item.snippet && (cls === "card--hero" || cls === "card--medium");
  const snippet = showSnippet ? `<p class="card__snippet">${escapeHtml(truncate(item.snippet, 140))}</p>` : "";
  e.innerHTML = `
    <button class="card__bookmark" data-link="${escapeHtml(item.link)}" aria-pressed="${saved}" aria-label="${saved ? "Remove bookmark" : "Bookmark"}" type="button">${ICONS.bookmark}</button>
    <a class="card__body" href="${escapeHtml(item.link)}" target="_blank" rel="noopener">
      <span class="card__tag" style="--cat-color:${categoryColor(item.category)}">${escapeHtml(item.category)}</span>
      <h3 class="card__title">${escapeHtml(item.title)}</h3>
      ${snippet}
      <div class="card__meta">
        <span class="card__source">${escapeHtml(item.source)}</span>
        ${metaTime}
        ${metaRead}
      </div>
    </a>`;
  return e;
}

function renderBento() {
  const bento = document.getElementById("bento");
  bento.innerHTML = "";
  const items = visibleNews();
  syncMarkAllButton();
  if (currentView === "news") {
    updateSectionCount(`${items.length} ${items.length === 1 ? "story" : "stories"}`);
  }
  if (!items.length) {
    const filtered = hasActiveFilters();
    bento.appendChild(status(
      filtered ? "Nothing matches these filters." : "No stories are available right now.",
      filtered ? { label: "Clear filters", onClick: resetFilters } : null
    ));
    return;
  }
  items.forEach((item, i) => {
    const cls = i === 0 ? "card--hero" : i <= 3 ? "card--medium" : "card--small";
    bento.appendChild(newsCard(item, cls));
  });
}

function renderCves() {
  const list = document.getElementById("cves");
  const countNode = document.getElementById("count-cves");
  const items = visibleCves();
  const limit = currentView === "attacks" ? items.length : 8;
  list.innerHTML = "";
  if (countNode) countNode.textContent = Math.min(items.length, limit) || "";
  if (currentView === "attacks") {
    updateSectionCount(`${items.length} ${items.length === 1 ? "advisory" : "advisories"}`);
  }
  if (!items.length) {
    list.appendChild(statusItem(
      "No advisories match these filters.",
      hasActiveFilters() ? { label: "Clear filters", onClick: resetFilters } : null
    ));
    return;
  }
  items.slice(0, limit).forEach((cve) => {
    const sev = (cve.severity || "unknown").toLowerCase();
    const li = document.createElement("li");
    li.className = "cve";
    li.innerHTML = `
      <span class="sev-dot sev-${sev}" title="${cve.severity || "unknown"}" aria-hidden="true"></span>
      <div class="cve__body">
        <a class="cve__title" href="${escapeHtml(cve.link)}" target="_blank" rel="noopener">${escapeHtml(cve.summary)}</a>
        <div class="cve__meta"><span class="sev-label sev-${sev}">${escapeHtml(cve.severity || "unknown")}</span> · ${escapeHtml(cve.cve || cve.id)} · ${timeAgo(cve.published)}</div>
      </div>`;
    list.appendChild(li);
  });
}

function renderForums() {
  const list = document.getElementById("forums-list");
  const countNode = document.getElementById("count-forums");
  const items = visibleForums();
  const limit = currentView === "forums" ? items.length : 7;
  list.innerHTML = "";
  if (countNode) countNode.textContent = Math.min(items.length, limit) || "";
  if (currentView === "forums") {
    updateSectionCount(`${items.length} ${items.length === 1 ? "thread" : "threads"}`);
  }
  if (!items.length) {
    list.appendChild(statusItem(
      "No forum discussions match these filters.",
      hasActiveFilters() ? { label: "Clear filters", onClick: resetFilters } : null
    ));
    return;
  }
  items.slice(0, limit).forEach((p) => {
    const li = document.createElement("li");
    li.className = "forum";
    li.innerHTML = `
      <a class="forum__title" href="${escapeHtml(p.link)}" target="_blank" rel="noopener">${escapeHtml(p.title)}</a>
      <div class="forum__meta">${p.score} pts · ${p.comments} comments · ${escapeHtml(p.platform)}</div>`;
    list.appendChild(li);
  });
}

function renderLearn() {
  const wrap = document.getElementById("learn-list");
  wrap.innerHTML = "";
  const { glossary, learningPaths } = visibleLearn();
  if (currentView === "learn") {
    updateSectionCount(`${glossary.length} terms · ${learningPaths.length} paths`);
  }

  const g = document.createElement("div");
  g.className = "glossary";
  glossary.forEach((x) => {
    const d = document.createElement("div");
    d.className = "term";
    d.innerHTML = `<strong>${escapeHtml(x.term)}</strong> — ${escapeHtml(x.definition)}`;
    g.appendChild(d);
  });
  wrap.appendChild(g);

  const p = document.createElement("div");
  p.className = "paths";
  learningPaths.forEach((x) => {
    const a = document.createElement("a");
    a.className = "path";
    a.href = x.url;
    a.target = "_blank";
    a.rel = "noopener";
    a.innerHTML = `<span>${escapeHtml(x.title)}</span>${ICONS.arrow}`;
    p.appendChild(a);
  });
  wrap.appendChild(p);
}

function skeletonCard(cls) {
  return `<div class="card skeleton-card ${cls}">
    <div class="card__body">
      <div class="skeleton skeleton--tag"></div>
      <div class="skeleton skeleton--line"></div>
      <div class="skeleton skeleton--line short"></div>
      <div class="skeleton skeleton--meta"></div>
    </div>
  </div>`;
}

function skeletonCve(n) {
  return Array.from({ length: n }, () =>
    `<li class="cve"><span class="skeleton skeleton--dot"></span><div class="cve__body"><div class="skeleton skeleton--line"></div><div class="skeleton skeleton--meta" style="width:45%"></div></div></li>`
  ).join("");
}

function showSkeletons() {
  document.getElementById("bento").innerHTML =
    skeletonCard("card--hero") +
    skeletonCard("card--medium") + skeletonCard("card--medium") +
    skeletonCard("card--small") + skeletonCard("card--small") + skeletonCard("card--small");
  document.getElementById("cves").innerHTML = skeletonCve(4);
  document.getElementById("forums-list").innerHTML = skeletonCve(3);
  document.getElementById("kev-list").innerHTML = skeletonCve(3);
  document.getElementById("learn-list").innerHTML =
    `<div class="skeleton skeleton--line"></div><div class="skeleton skeleton--line short"></div><div class="skeleton skeleton--line"></div>`;
}

function renderKev() {
  const list = document.getElementById("kev-list");
  const countNode = document.getElementById("count-kev");
  const limit = currentView === "kev" ? state.kev.length : 8;
  list.innerHTML = "";
  if (countNode) countNode.textContent = Math.min(state.kev.length, limit) || "";
  if (currentView === "kev") {
    updateSectionCount(`${state.kev.length} ${state.kev.length === 1 ? "vulnerability" : "vulnerabilities"}`);
  }
  if (!state.kev.length) {
    list.appendChild(statusItem("No actively exploited vulnerabilities reported."));
    return;
  }
  state.kev.slice(0, limit).forEach((k) => {
    const li = document.createElement("li");
    li.className = "cve";
    const rw = k.ransomware ? `<span class="kev__ransom" title="Known ransomware use">Ransomware</span>` : "";
    li.innerHTML = `
      <span class="sev-dot sev-critical" title="Actively exploited" aria-hidden="true"></span>
      <div class="cve__body">
        <a class="cve__title" href="${escapeHtml(k.link)}" target="_blank" rel="noopener"><strong>${escapeHtml(k.cve)}</strong> ${escapeHtml(k.name || k.product)}</a>
        <div class="cve__meta"><span class="sev-label sev-critical">Exploited</span> · ${escapeHtml(k.product)} · added ${timeAgo(k.dateAdded)}${rw}</div>
      </div>`;
    list.appendChild(li);
  });
}

// ---------------------------------------------------------------------------
// Settings application
// ---------------------------------------------------------------------------
function applySections() {
  ["news", "attacks", "forums", "learn", "kev"].forEach((id) => {
    const node = document.getElementById(id);
    if (node) node.hidden = !settings.sections[id];
  });
  const sidebar = document.querySelector(".sidebar");
  if (sidebar) {
    const order = [...settings.widgetOrder, ...WIDGET_SECTIONS.filter((id) => !settings.widgetOrder.includes(id))];
    order.forEach((id) => {
      const node = document.getElementById(id);
      if (node && node.parentElement === sidebar) sidebar.appendChild(node);
    });
  }
}

function applyDensity() {
  document.documentElement.setAttribute("data-density", settings.density);
}

function applySettings() {
  applySections();
  applyDensity();
}

// ---------------------------------------------------------------------------
// Filter bar
// ---------------------------------------------------------------------------
function renderFilterBar() {
  const sourceType = { news: "news", attacks: "cves", forums: "forums" }[currentView];
  const src = document.getElementById("filter-source");
  const sourceDefs = SOURCE_DEFS.filter((d) => d.type === sourceType);
  src.innerHTML = '<option value="all">All sources</option>' +
    sourceDefs.map((d) => `<option value="${d.key}">${escapeHtml(d.label)}</option>`).join("");
  src.value = filter.source;

  const cat = document.getElementById("filter-category");
  const cats = Object.entries(state.categories).sort((a, b) => b[1] - a[1]);
  cat.innerHTML = '<option value="all">All categories</option>' +
    cats.map(([c, n]) => `<option value="${escapeHtml(c)}">${escapeHtml(c)} (${n})</option>`).join("");
  cat.value = filter.category;

  document.getElementById("filter-severity").value = filter.severity;
  document.getElementById("filter-time").value = filter.time;
  updateFilterUI();
}

function renderSavedToggle() {
  const btn = document.getElementById("saved-toggle");
  if (btn) btn.setAttribute("aria-pressed", savedOnly ? "true" : "false");
}

function renderTicker() {
  const ticker = document.getElementById("ticker");
  const mover = document.getElementById("ticker-mover");
  const label = document.getElementById("ticker-label");
  if (settings.sources.advisories === false) { ticker.hidden = true; return; }
  let items = state.cves.filter((c) => (c.severity || "").toLowerCase() === "critical");
  let labelText = "Critical";
  if (!items.length) {
    items = state.cves.filter((c) => (c.severity || "").toLowerCase() === "high");
    labelText = "High severity";
  }
  if (!items.length) { ticker.hidden = true; return; }
  ticker.hidden = false;
  if (label) label.textContent = labelText;
  const html = items.slice(0, 10).map((c) =>
    `<a class="ticker__item" href="${escapeHtml(c.link)}" target="_blank" rel="noopener"><strong>${escapeHtml(c.cve || c.id)}</strong> ${escapeHtml(c.summary)}</a>`
  ).join("");
  mover.innerHTML = `<div class="ticker__group">${html}</div><div class="ticker__group" aria-hidden="true">${html}</div>`;
}

const tickerToggle = document.getElementById("ticker-toggle");
if (tickerToggle) {
  tickerToggle.addEventListener("click", () => {
    const paused = document.getElementById("ticker").classList.toggle("ticker--paused");
    tickerToggle.setAttribute("aria-pressed", paused ? "true" : "false");
    tickerToggle.textContent = paused ? "Play" : "Pause";
    tickerToggle.setAttribute("aria-label", paused ? "Resume the advisory ticker" : "Pause the advisory ticker");
  });
}

// ---------------------------------------------------------------------------
// Drawer
// ---------------------------------------------------------------------------
function makeSwitch(checked, onChange, label) {
  const btn = el("button", "switch", "");
  btn.type = "button";
  btn.setAttribute("role", "switch");
  btn.setAttribute("aria-checked", checked ? "true" : "false");
  if (label) btn.setAttribute("aria-label", label);
  btn.innerHTML = '<span class="switch__track"><span class="switch__thumb"></span></span>';
  btn.addEventListener("click", () => {
    checked = !checked;
    btn.setAttribute("aria-checked", checked ? "true" : "false");
    onChange(checked);
  });
  return btn;
}

function renderSourceList() {
  const list = document.getElementById("source-list");
  list.innerHTML = "";
  SOURCE_DEFS.forEach((def) => {
    const row = el("div", "toggle-row", "");
    const left = el("div", "toggle-row__left", "");
    left.appendChild(el("span", "toggle-row__label", def.label));
    row.appendChild(left);
    row.appendChild(makeSwitch(settings.sources[def.key], (on) => {
      settings.sources[def.key] = on;
      refreshData();
    }, def.label));
    list.appendChild(row);
  });
}

let dragId = null;
function attachDrag(row, id) {
  row.draggable = true;
  row.addEventListener("dragstart", () => { dragId = id; row.classList.add("dragging"); });
  row.addEventListener("dragend", () => { dragId = null; row.classList.remove("dragging"); });
  row.addEventListener("dragover", (e) => { e.preventDefault(); row.classList.add("drag-over"); });
  row.addEventListener("dragleave", () => row.classList.remove("drag-over"));
  row.addEventListener("drop", (e) => {
    e.preventDefault();
    row.classList.remove("drag-over");
    if (!dragId || dragId === id) return;
    const order = settings.widgetOrder.filter((x) => x !== dragId);
    order.splice(order.indexOf(id), 0, dragId);
    settings.widgetOrder = order;
    refresh();
  });
}

function renderSectionList() {
  const list = document.getElementById("section-list");
  list.innerHTML = "";
  const sections = [
    { id: "news", label: "News", draggable: false },
    { id: "attacks", label: "Latest CVEs", draggable: true },
    { id: "forums", label: "Trending on Forums", draggable: true },
    { id: "learn", label: "Learn", draggable: true },
    { id: "kev", label: "Actively Exploited", draggable: true },
  ];
  const ordered = sections.filter((s) => !s.draggable);
  settings.widgetOrder.forEach((id) => {
    const s = sections.find((x) => x.id === id);
    if (s) ordered.push(s);
  });
  sections.filter((s) => s.draggable && !settings.widgetOrder.includes(s.id)).forEach((s) => ordered.push(s));

  ordered.forEach((s) => {
    const row = el("div", "toggle-row", "");
    const left = el("div", "toggle-row__left", "");
    if (s.draggable) {
      const handle = el("span", "drag-handle", "");
      handle.innerHTML = ICONS.grip;
      handle.setAttribute("aria-hidden", "true");
      left.appendChild(handle);
    }
    left.appendChild(el("span", "toggle-row__label", s.label));
    row.appendChild(left);
    row.appendChild(makeSwitch(settings.sections[s.id], (on) => {
      settings.sections[s.id] = on;
      refreshData();
    }, s.label + " section"));
    if (s.draggable) attachDrag(row, s.id);
    list.appendChild(row);
  });
}

function renderFavorites() {
  const grid = document.getElementById("favorite-list");
  grid.innerHTML = "";
  const cats = Object.keys(state.categories).sort();
  if (!cats.length) {
    grid.appendChild(el("span", "drawer__hint", "Categories appear once stories load."));
    return;
  }
  cats.forEach((c) => {
    const active = settings.favoriteCategories.includes(c);
    const chip = el("button", "fav-chip" + (active ? " fav-chip--active" : ""), c);
    chip.type = "button";
    chip.setAttribute("aria-pressed", active ? "true" : "false");
    chip.addEventListener("click", () => {
      settings.favoriteCategories = active
        ? settings.favoriteCategories.filter((x) => x !== c)
        : [...settings.favoriteCategories, c];
      chip.classList.toggle("fav-chip--active", !active);
      chip.setAttribute("aria-pressed", active ? "false" : "true");
      refreshData();
    });
    grid.appendChild(chip);
  });
}

function renderMutedList() {
  const list = document.getElementById("muted-list");
  list.innerHTML = "";
  if (!settings.mutedKeywords.length) {
    list.appendChild(el("span", "drawer__hint", "No muted keywords."));
    return;
  }
  settings.mutedKeywords.forEach((kw) => {
    const chip = el("span", "muted-chip", "");
    chip.appendChild(el("span", "", kw));
    const rm = el("button", "muted-chip__remove", "");
    rm.innerHTML = ICONS.close;
    rm.type = "button";
    rm.setAttribute("aria-label", "Remove " + kw);
    rm.addEventListener("click", () => {
      settings.mutedKeywords = settings.mutedKeywords.filter((x) => x !== kw);
      renderMutedList();
      refreshData();
    });
    chip.appendChild(rm);
    list.appendChild(chip);
  });
}

function renderDensity() {
  document.querySelectorAll("#density button").forEach((b) => {
    b.setAttribute("aria-pressed", b.dataset.density === settings.density ? "true" : "false");
    b.onclick = () => {
      settings.density = b.dataset.density;
      renderDensity();
      refreshData();
    };
  });
}

function renderDrawer() {
  renderSourceList();
  renderSectionList();
  renderFavorites();
  renderMutedList();
  renderDensity();
}

// ---------------------------------------------------------------------------
// Refresh
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Section views — nav switches the page, keeping one reading context at a time.
// ---------------------------------------------------------------------------
function setView(view, options = {}) {
  if (!VIEW_IDS.includes(view)) return;
  const { push = true, scroll = true } = options;
  if (view === currentView) {
    updateActiveNav();
    if (scroll) window.scrollTo({ top: 0, behavior: scrollBehavior() });
    return;
  }
  currentView = view;
  document.body.dataset.view = view;
  if (push && location.hash !== "#" + view) history.pushState(null, "", "#" + view);
  filter.source = "all";
  filter.category = "all";
  filter.severity = "all";
  savedOnly = false;
  const bar = document.getElementById("filterbar");
  if (bar) bar.classList.remove("filterbar--open");
  updateSectionMeta();
  renderFilterBar();
  renderSavedToggle();
  renderTicker();
  renderBento();
  renderCves();
  renderForums();
  renderLearn();
  renderKev();
  updateActiveNav();
  updateFilterUI();
}

function refreshData() {
  saveSettings();
  applySettings();
  renderFilterBar();
  renderSavedToggle();
  renderTicker();
  renderBento();
  renderCves();
  renderForums();
  renderLearn();
  renderKev();
  updateFilterUI();
}

function refresh() {
  refreshData();
  renderDrawer();
}

function renderAll() {
  applySettings();
  updateSectionMeta();
  renderFilterBar();
  renderSavedToggle();
  renderTicker();
  renderBento();
  renderCves();
  renderForums();
  renderLearn();
  renderKev();
  renderDrawer();
  updateUpdatedLabels();
  updateActiveNav();
  updateFilterUI();
}

// ---------------------------------------------------------------------------
// Load data
// ---------------------------------------------------------------------------
async function load() {
  try {
    const [news, cves, forums, kev, categories, learn] = await Promise.all([
      fetch("/api/news").then((r) => r.json()),
      fetch("/api/cves").then((r) => r.json()),
      fetch("/api/forums").then((r) => r.json()),
      fetch("/api/kev").then((r) => r.json()),
      fetch("/api/categories").then((r) => r.json()),
      fetch("/api/learn").then((r) => r.json()),
    ]);

    setNews(news);
    state.cves = Array.isArray(cves) ? cves : [];
    state.forums = flattenForums(forums);
    state.kev = Array.isArray(kev) ? kev : [];
    state.categories = categories || {};
    state.learn = learn || { glossary: [], learningPaths: [] };

    lastUpdated.news = lastUpdated.cves = lastUpdated.forums = lastUpdated.kev = Date.now();
    renderAll();
  } catch (err) {
    console.error("Load failed:", err);
    document.getElementById("bento").innerHTML = "";
    document.getElementById("bento").appendChild(status(
      "Couldn't load stories. Check your connection, then try again.",
      { label: "Retry", onClick: () => window.location.reload() }
    ));
    ["cves", "forums-list", "kev-list", "learn-list"].forEach((id) => { document.getElementById(id).innerHTML = ""; });
    announce("Stories couldn't load. Check your connection and try again.");
  }
}

// ---------------------------------------------------------------------------
// Event listeners
// ---------------------------------------------------------------------------
const searchInput = document.getElementById("search-input");

function resetFilters() {
  filter.source = filter.category = filter.severity = filter.time = "all";
  searchQuery = "";
  savedOnly = false;
  searchInput.value = "";
  renderFilterBar();
  renderSavedToggle();
  renderBento(); renderCves(); renderForums(); renderLearn();
  updateFilterUI();
}

document.getElementById("filter-source").addEventListener("change", (e) => { filter.source = e.target.value; renderBento(); renderCves(); renderForums(); updateFilterUI(); });
document.getElementById("filter-category").addEventListener("change", (e) => { filter.category = e.target.value; renderBento(); updateFilterUI(); });
document.getElementById("filter-severity").addEventListener("change", (e) => { filter.severity = e.target.value; renderCves(); updateFilterUI(); });
document.getElementById("filter-time").addEventListener("change", (e) => { filter.time = e.target.value; renderBento(); renderCves(); renderForums(); updateFilterUI(); });
document.getElementById("filter-reset").addEventListener("click", resetFilters);

const filterToggle = document.getElementById("filter-toggle");
const filterbar = document.getElementById("filterbar");
if (filterToggle && filterbar) {
  filterToggle.addEventListener("click", () => {
    const open = filterbar.classList.toggle("filterbar--open");
    filterToggle.setAttribute("aria-expanded", open ? "true" : "false");
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !filterbar.classList.contains("filterbar--open")) return;
    filterbar.classList.remove("filterbar--open");
    filterToggle.setAttribute("aria-expanded", "false");
    filterToggle.focus();
  });
}

searchInput.addEventListener("input", () => {
  searchQuery = searchInput.value.trim().toLowerCase();
  renderBento(); renderCves(); renderForums(); renderLearn();
  updateFilterUI();
});

// Saved view + bookmark toggle on cards (event delegation)
document.getElementById("saved-toggle").addEventListener("click", () => {
  savedOnly = !savedOnly;
  renderSavedToggle();
  renderBento();
  updateFilterUI();
});
document.getElementById("bento").addEventListener("click", (e) => {
  const btn = e.target.closest(".card__bookmark");
  if (btn) {
    e.preventDefault();
    e.stopPropagation();
    toggleBookmark(btn.dataset.link);
    return;
  }
  const link = e.target.closest(".card__body");
  if (link) markRead(link.getAttribute("href"));
});
document.getElementById("mark-all-read").addEventListener("click", () => {
  if (allNewsRead()) {
    markAllUnread();
    announce("All stories marked as unread");
  } else {
    markAllRead();
    announce("All stories marked as read");
  }
});

// Per-section manual refresh
document.addEventListener("click", (e) => {
  const btn = e.target.closest(".refresh-btn");
  if (btn) refreshSection(btn.dataset.section);
});

// Keep "Updated X ago" labels fresh
setInterval(updateUpdatedLabels, 30000);

// Sticky-header shadow + back-to-top affordance
const topbar = document.getElementById("topbar");
const toTop = document.getElementById("to-top");
function onScroll() {
  if (topbar) topbar.classList.toggle("is-scrolled", window.scrollY > 4);
  if (toTop) toTop.hidden = window.scrollY < 600;
}
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();
if (toTop) {
  toTop.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  });
}

// Drawer open/close
const drawer = document.getElementById("drawer");
const drawerPanel = drawer.querySelector(".drawer__panel");
const customizeToggle = document.getElementById("customize-toggle");
let drawerReturnFocus = null;

const drawerFocusables = () => Array.from(
  drawerPanel.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
).filter((node) => node.offsetParent !== null);

const openDrawer = () => {
  if (drawer.classList.contains("drawer--open")) return;
  drawerReturnFocus = document.activeElement && document.activeElement !== document.body
    ? document.activeElement
    : customizeToggle;
  drawer.inert = false;
  drawer.classList.add("drawer--open");
  drawer.setAttribute("aria-hidden", "false");
  document.body.classList.add("drawer-open");
  const first = drawerFocusables()[0];
  if (first) first.focus({ preventScroll: true });
};

const closeDrawer = () => {
  if (!drawer.classList.contains("drawer--open")) return;
  drawer.classList.remove("drawer--open");
  drawer.setAttribute("aria-hidden", "true");
  drawer.inert = true;
  document.body.classList.remove("drawer-open");
  if (drawerReturnFocus && drawerReturnFocus.focus) {
    drawerReturnFocus.focus({ preventScroll: true });
  }
  drawerReturnFocus = null;
};

customizeToggle.addEventListener("click", openDrawer);
document.getElementById("drawer-overlay").addEventListener("click", closeDrawer);
document.getElementById("drawer-close").addEventListener("click", closeDrawer);

document.addEventListener("keydown", (e) => {
  if (!drawer.classList.contains("drawer--open")) return;
  if (e.key === "Escape") {
    e.preventDefault();
    closeDrawer();
    return;
  }
  if (e.key !== "Tab") return;
  const focusables = drawerFocusables();
  if (!focusables.length) {
    e.preventDefault();
    drawerPanel.focus();
    return;
  }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.shiftKey && (document.activeElement === first || document.activeElement === drawerPanel)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
});

// Muted keywords
const mutedInput = document.getElementById("muted-input");
const addMutedKeyword = () => {
  const v = mutedInput.value.trim().toLowerCase();
  if (!v || settings.mutedKeywords.includes(v)) return;
  settings.mutedKeywords.push(v);
  mutedInput.value = "";
  refresh();
};
document.getElementById("muted-add").addEventListener("click", addMutedKeyword);
mutedInput.addEventListener("keydown", (e) => { if (e.key === "Enter") addMutedKeyword(); });

// Reset to default
document.getElementById("reset-default").addEventListener("click", () => {
  settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  filter.source = filter.category = filter.severity = filter.time = "all";
  searchQuery = "";
  savedOnly = false;
  searchInput.value = "";
  refresh();
  renderBento();
  renderSavedToggle();
});

// Keyboard shortcuts: "/" search, "t" theme, "g <key>" jump to a section view
let gPressedAt = 0;
const GOTO = { n: "news", a: "attacks", f: "forums", l: "learn", k: "kev" };
document.addEventListener("keydown", (e) => {
  const tag = (e.target.tagName || "").toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select" || e.target.isContentEditable) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;

  if (e.key === "/") {
    e.preventDefault();
    searchInput.focus();
    return;
  }
  if (e.key.toLowerCase() === "t") {
    e.preventDefault();
    themeToggle.click();
    return;
  }
  if (e.key.toLowerCase() === "g") {
    gPressedAt = Date.now();
    return;
  }
  const target = GOTO[e.key.toLowerCase()];
  if (target && Date.now() - gPressedAt < 800) {
    e.preventDefault();
    setView(target);
  }
});

// ---------------------------------------------------------------------------
// Section navigation — the top nav and mobile tab bar switch views.
// ---------------------------------------------------------------------------
const navLinks = document.querySelectorAll(".topnav a, .tabbar a");

function updateActiveNav() {
  // Update nav link active states
  navLinks.forEach((a) => {
    const active = a.getAttribute("href") === "#" + currentView;
    a.classList.toggle("active", active);
    if (active) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  // Update the section head to match the current view
  const sectionHeads = document.querySelectorAll(".section-head__title");
  sectionHeads.forEach((h) => h.textContent = VIEW_META[currentView]?.title || "News");
}

navLinks.forEach((a) => {
  a.addEventListener("click", (e) => {
    e.preventDefault();
    setView(a.getAttribute("href").slice(1));
  });
});

window.addEventListener("popstate", () => {
  const view = location.hash.replace("#", "");
  setView(VIEW_IDS.includes(view) ? view : "news", { push: false, scroll: false });
});

updateSectionMeta();
const initialView = location.hash.replace("#", "");
if (VIEW_IDS.includes(initialView) && initialView !== "news") {
  currentView = initialView;
  updateSectionMeta();
}
updateActiveNav();

// ---------------------------------------------------------------------------
showSkeletons();
load();

// Anime.js ticker scrolling animation — replaces the CSS marquee
// Only runs when the ticker is visible and not paused
function initTickerAnimation() {
  const ticker = document.getElementById("ticker");
  const mover = document.getElementById("ticker-mover");
  const toggle = document.getElementById("ticker-toggle");

  if (!ticker || !mover || !toggle) return;

  // Build ticker items from the DOM
  const items = mover.querySelectorAll(".ticker__item");
  if (!items.length) return;

  // Position items horizontally with some spacing
  let totalWidth = 0;
  items.forEach((item, i) => {
    item.style.width = `${item.getBoundingClientRect().width + 20}px`;
    totalWidth += item.getBoundingClientRect().width + 20;
  });

  // If only one item or total width fits, or parent is gone, don't animate
  var parent = mover.parentNode;
  if (!parent || items.length <= 1 || totalWidth < parent.clientWidth) return;

  // Anime.js ticker scroll
  const tickerAnimation = anime.timeline({
    loop: true,
    direction: "alternate",
    easing: "linear"
  });

  tickerAnimation
    .add({
      targets: `.ticker__group .ticker__item`,
      translateX: [
        { value: 0, easing: "linear" },
        { value: -totalWidth, easing: "linear" }
      ],
      duration: 20000, // 20s per full cycle
      elasticity: 0.6
    })
    .add({
      targets: `.ticker__toggle`,
      opacity: [0, 1],
      easing: "easeOutQuad",
      offset: "-=1s"
    });

  // Pause on hover/focus, resume when leaving
  mover.parentNode.addEventListener("mouseleave", () => {
    tickerAnimation.play();
  });
  mover.parentNode.addEventListener("focusleave", () => {
    tickerAnimation.play();
  });

  // Initial pause
  tickerAnimation.pause();
}

// Initialize ticker animation when DOM is ready
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initTickerAnimation);
} else {
  initTickerAnimation();
}

// Simple on-hover scale animation for icon buttons
document.querySelectorAll(".icon-btn").forEach((btn) => {
  btn.addEventListener("mouseenter", () => {
    anime({
      targets: btn,
      scale: 1.05,
      duration: 150,
      easing: "easeOutQuad"
    });
  });
  btn.addEventListener("mouseleave", () => {
    anime({
      targets: btn,
      scale: 1,
      duration: 150,
      easing: "easeOutQuad"
    });
  });
});

// Simple fade-in up animation for cards on load
anime({
  targets: ".card:not(.card--hero):not(.card--read)",
  translateY: [20, 0],
  opacity: [0, 1],
  duration: 600,
  easing: "easeOutQuad",
  delay: (el, i) => i * 50,
  offset: 0.3
});

// Button press ripple effect (if meaningful)
document.querySelectorAll(".icon-btn:not(.theme-toggle)").forEach((btn) => {
  btn.addEventListener("mousedown", (e) => {
    const rect = btn.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    anime({
      targets: btn,
      borderRadius: [0, 0.5 * Math.min(rect.width, rect.height)],
      duration: 200,
      easing: "easeInOutQuad"
    });
  });
});

// --- tap-to-explain glossary ---
let glossary = {};
let termUnderlines = new Set();

function loadGlossary() {
  fetch("glossary.json")
    .then((res) => res.json())
    .then((data) => { glossary = data.terms; })
    .catch((e) => console.error("Failed to load glossary:", e));
}

function highlightTerms(textNode) {
  if (!textNode || textNode.length < 3) return;

  const originalText = textNode.data;
  const lower = originalText.toLowerCase();

  // Find all term matches
  const matches = [];
  for (const term of Object.keys(glossary)) {
    const termLower = term.toLowerCase();
    if (termLower && lower.includes(termLower)) {
      // Find all occurrence positions
      let pos = 0;
      while (pos < originalText.length) {
        const index = lower.indexOf(termLower, pos);
        if (index === -1) break;
        matches.push({
          term,
          start: index,
          end: index + term.length,
          original: originalText.substring(index, index + term.length),
        });
        pos = index + 1;
      }
    }
  }

  // Remove old underlines first
  termUnderlines.forEach((el) => el.remove());
  termUnderlines = [];

  // Sort matches by start position, then by length descending (longest first)
  matches.sort((a, b) => b.start - a.start || b.end - a.end);

  // Apply underlines, avoiding overlaps
  const usedRanges = [];
  matches.forEach((m) => {
    const start = m.start;
    const end = m.end;
    const isOverlapping = usedRanges.some((r) => {
      return !(end <= r.start || start >= r.end);
    });
    if (!isOverlapping) {
      const span = document.createElement("span");
      span.className = "glossary-term";
      span.title = `${m.term}: ${glossary[m.term].definition}`;
      span.dataset.term = m.term;
      // Replace the text with span wrapping
      const textBefore = originalText.substring(0, start);
      const textMatch = originalText.substring(start, end);
      const textAfter = originalText.substring(end);

      // Clear and re-append
      textNode.parentNode.replaceChild(
        document.createTextNode(textBefore + " "),
        textNode
      );
      const spanNode = document.createElement("span");
      spanNode.className = "glossary-term";
      spanNode.dataset.term = m.term;
      spanNode.title = `${m.term}: ${glossary[m.term].definition}`;
      spanNode.textContent = m.original;
      textNode.parentNode.replaceChild(spanNode, document.createTextNode(textMatch));
      textNode.parentNode.replaceChild(
        document.createTextNode(" " + textAfter),
        spanNode.nextSibling ? spanNode.nextSibling : textNode
      );

      termUnderlines.push(span);
      usedRanges.push({ start, end });
    }
  });
}

function showTermPopup(e, term) {
  // Don't show if clicking on a link
  const clickedLink = e.target.closest("a");
  if (clickedLink) return;

  const existingPopup = document.querySelector(".term-popup");
  if (existingPopup) existingPopup.remove();

  const termDef = glossary[term];
  if (!termDef) return;

  const newPopup = document.createElement("div");
  newPopup.className = "term-popup";
  newPopup.innerHTML = `
    <span class="term-name">${term}</span>
    <span class="term-def">${termDef.definition}</span>
  `;
  document.body.appendChild(newPopup);

  // Position near the cursor or term
  const termElement = document.querySelector(`[data-term="${term}"]`);
  if (termElement) {
    const rect = termElement.getBoundingClientRect();
    const x = rect.left + window.scrollX;
    const y = rect.bottom + window.scrollY + 8;
    newPopup.style.left = `${x}px`;
    newPopup.style.top = `${y}px`;
  } else {
    // Fallback: center at mouse
    newPopup.style.left = `${e.clientX}px`;
    newPopup.style.top = `${e.clientY}px`;
  }
  newPopup.classList.add("visible");
}

function hideTermPopup() {
  const existingPopup = document.querySelector(".term-popup");
  if (existingPopup) existingPopup.remove();
}

// Initialize on page load
document.addEventListener("DOMContentLoaded", () => {
  loadGlossary();

  // Highlight terms in news items
  const newsItems = document.querySelectorAll(".card__body, .cve__title, .forum__title");
  newsItems.forEach((el) => {
    highlightTerms(el.firstChild || el);
  });
});

// Click/tap outside to hide popup
document.addEventListener("click", (e) => {
  const existingPopup = document.querySelector(".term-popup");
  if (existingPopup && !e.target.closest(".glossary-term") && !e.target.closest(".term-popup")) {
    hideTermPopup();
  }
});

// Don't let tapping a term open the article — prevent default on glossary spans
document.body.addEventListener("click", (e) => {
  const span = e.target.closest(".glossary-term");
  if (span) {
    e.preventDefault();
    const term = span.dataset.term;
    showTermPopup(e, term);
  }
});

// Keyboard accessibility
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    hideTermPopup();
  }
});

// Load glossary on startup
loadGlossary();
// --- card detail popup state ---
let cardDetailsTimeout = null;
let cardDetailsTarget = null;

// Show card details popup
function showCardDetails(item, e) {
  // Don't show if clicking on bookmark or other non-content area
  const fromBookmark = e.target.closest('.card__bookmark');
  if (fromBookmark) return;

  // Hide any existing popup
  hideCardDetails();

  cardDetailsTarget = item;

  const overlay = document.createElement('div');
  overlay.className = 'card-details-overlay';
  overlay.innerHTML = `
    <div class="card-details">
      <div class="card-header">
        <span class="card-title">${escapeHtml(item.title)}</span>
        <button class="card-close" aria-label="Close details"></button>
      </div>
      <div class="card-content">
        <span class="card-source">${escapeHtml(item.source)}</span>
        <p class="card-excerpt">${item.snippet ? escapeHtml(item.snippet.substring(0, 300)) : 'No excerpt available.'}</p>
        <button class="visit-site" data-link="${escapeHtml(item.link)}" target="_blank" rel="noopener">Visit Site</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.classList.add('visible');

  // Close on overlay click or escape
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay || e.target.classList.contains('card-close')) {
      hideCardDetails();
    }
  });
  document.addEventListener('keydown', onCardDetailsEsc);
}

// Hide card details popup
function hideCardDetails() {
  const overlay = document.querySelector('.card-details-overlay.visible');
  if (overlay) {
    overlay.classList.remove('visible');
    // Remove after animation
    setTimeout(() => overlay.remove(), 300);
  }
  document.removeEventListener('keydown', onCardDetailsEsc);
}

function onCardDetailsEsc(e) {
  if (e.key === 'Escape') {
    hideCardDetails();
  }
}

// Initialize card click handlers after content loads
function initCardClicks() {
  // Remove any existing handlers to prevent duplicates
  document.querySelectorAll('.card').forEach(card => {
    card.replaceCardClickHandler();
  });
}

// Add this method to the Card prototype or wrap the creation
// Actually, let's just add the handler setup after renderBento runs

// Override the card click to show details instead of redirecting
document.addEventListener('DOMContentLoaded', () => {
  // Set up click handlers after content loads
  setTimeout(initCardClicks, 100);
});

// Make newsCard add a click handler
function newsCard(item, cls) {
  const e = document.createElement('article');
  e.className = 'card ' + cls;
  e.dataset.category = item.category;
  e.style.setProperty('--cat-color', categoryColor(item.category));
  const fav = isFavorite(item.category);
  if (fav) e.classList.add('card--favorite');
  if (isRead(item.link)) e.classList.add('card--read');
  const saved = isBookmarked(item.link);
  const time = timeAgo(item.date);
  const metaTime = time ? `<span class="card__dot">·</span><span class="card__time">${time}</span>` : "";
  const read = readingTime(item.snippet);
  const metaRead = read ? `<span class="card__dot">·</span><span class="card__time">${read}</span>` : "";
  const showSnippet = item.snippet && (cls === 'card--hero' || cls === 'card--medium');
  const snippet = showSnippet ? `<p class="card__snippet">${escapeHtml(truncate(item.snippet, 140))}</p>` : '';
  e.innerHTML = `
    <button class="card__bookmark" data-link="${escapeHtml(item.link)}" aria-pressed="${saved}" aria-label="${saved ? 'Remove bookmark' : 'Bookmark'}" type="button">${ICONS.bookmark}</button>
    <a class='card__body' data-link '${escapeHtml(item.link)}'>
      <span class='card__tag' style='--cat-color:${categoryColor(item.category)}'>${escapeHtml(item.category)}</span>
      <h3 class='card__title'>${escapeHtml(item.title)}</h3>
      ${snippet}
      <div class='card__meta'>
        <span class='card__source'>${escapeHtml(item.source)}</span>
        ${metaTime}
        ${metaRead}
      </div>
    </a>`;

  // Add click handler to the card body link
  const cardBody = e.querySelector('.card__body');
  if (cardBody) {
    cardBody.addEventListener('click', (e) => {
      e.preventDefault();
      showCardDetails(item, e);
    });
  }

  return e;
}
// --- keyboard shortcut help overlay ---
const SHORTCUTS = [
  { keys: ['/'], desc: 'Focus search' },
  { keys: ['t'], desc: 'Toggle dark/light theme' },
  { keys: ['g', 'n'], desc: 'Jump to News' },
  { keys: ['g', 'a'], desc: 'Jump to Attacks' },
  { keys: ['g', 'f'], desc: 'Jump to Forums' },
  { keys: ['g', 'l'], desc: 'Jump to Learn' },
  { keys: ['g', 'k'], desc: 'Jump to Exploited (KEV)' },
  { keys: ['?'], desc: 'Show keyboard shortcuts' },
  { keys: ['Escape'], desc: 'Close popup or drawer' },
];

function showShortcutsOverlay() {
  hideShortcutsOverlay(); // Remove any existing

  const overlay = document.createElement('div');
  overlay.className = 'shortcuts-overlay';

  let itemsHTML = SHORTCUTS.map(s => {
    const keysHTML = s.keys.map(k => `<span class="shortcut-key">${k}</span>`).join(' + ');
    return `
      <div class="shortcut-item">
        <div class="shortcut-keys">${keysHTML}</div>
        <div class="shortcut-desc">${s.desc}</div>
      </div>
    `;
  }).join('');

  overlay.innerHTML = `
    <div class="shortcuts-panel">
      <div class="shortcuts-header">
        <h2>Keyboard Shortcuts</h2>
        <button class="shortcuts-close" aria-label="Close shortcuts">✕</button>
      </div>
      ${itemsHTML}
    </div>
  `;

  document.body.appendChild(overlay);
  overlay.classList.add('visible');

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay || e.target.classList.contains('shortcuts-close')) {
      hideShortcutsOverlay();
    }
  });

  document.addEventListener('keydown', onShortcutsEsc);
}

function hideShortcutsOverlay() {
  const overlay = document.querySelector('.shortcuts-overlay.visible');
  if (overlay) {
    overlay.classList.remove('visible');
    setTimeout(() => overlay.remove(), 250);
  }
  document.removeEventListener('keydown', onShortcutsEsc);
}

function onShortcutsEsc(e) {
  if (e.key === 'Escape') {
    hideShortcutsOverlay();
  }
}

// Add ? to show shortcuts in the main keyboard handler
// Find the existing keyboard handler and add ? support
// Actually, let's add it at the end with a new handler
document.addEventListener('keydown', (e) => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;

  if (e.key === '?') {
    e.preventDefault();
    showShortcutsOverlay();
  }
});
