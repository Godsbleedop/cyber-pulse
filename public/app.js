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
  "Ransomware": "#ef4444",
  "Vulnerabilities/Zero-days": "#f59e0b",
  "Data Breaches": "#f97316",
  "Malware": "#a855f7",
  "Phishing/Social Engineering": "#06b6d4",
  "Cloud & Supply Chain": "#3b82f6",
  "AI & Security": "#14b8a6",
  "Policy & Law": "#22c55e",
  "Other": "#9ca3af",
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

function status(text) {
  const p = document.createElement("p");
  p.className = "status";
  p.textContent = text;
  return p;
}

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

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

// ---------------------------------------------------------------------------
// State + filters (transient, not persisted)
// ---------------------------------------------------------------------------
const state = { news: [], cves: [], forums: [], kev: [], categories: {}, learn: { glossary: [], learningPaths: [] } };
const filter = { source: "all", category: "all", severity: "all", time: "all" };
let searchQuery = "";
let bookmarks = loadBookmarks();
let savedOnly = false;
let read = loadRead();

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
  } catch (err) {
    console.error("Refresh failed:", err);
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
    <button class="card__bookmark" data-link="${escapeHtml(item.link)}" aria-pressed="${saved}" aria-label="${saved ? "Remove bookmark" : "Bookmark"}" type="button">${saved ? "★" : "☆"}</button>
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
  if (!items.length) {
    bento.appendChild(status("No stories match your filters."));
    return;
  }
  items.forEach((item, i) => {
    const cls = i === 0 ? "card--hero" : i <= 2 ? "card--medium" : "card--small";
    bento.appendChild(newsCard(item, cls));
  });
}

function renderCves() {
  const list = document.getElementById("cves");
  list.innerHTML = "";
  visibleCves().slice(0, 8).forEach((cve) => {
    const sev = (cve.severity || "unknown").toLowerCase();
    const li = document.createElement("li");
    li.className = "cve";
    li.innerHTML = `
      <span class="sev-dot sev-${sev}" title="${cve.severity || "unknown"}"></span>
      <div class="cve__body">
        <a class="cve__title" href="${escapeHtml(cve.link)}" target="_blank" rel="noopener">${escapeHtml(cve.summary)}</a>
        <div class="cve__meta">${escapeHtml(cve.cve || cve.id)} · ${timeAgo(cve.published)}</div>
      </div>`;
    list.appendChild(li);
  });
}

function renderForums() {
  const list = document.getElementById("forums-list");
  list.innerHTML = "";
  visibleForums().slice(0, 7).forEach((p) => {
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
    a.textContent = x.title;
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
  list.innerHTML = "";
  if (!state.kev.length) {
    const li = document.createElement("li");
    li.className = "status";
    li.textContent = "No actively exploited vulnerabilities.";
    list.appendChild(li);
    return;
  }
  state.kev.slice(0, 8).forEach((k) => {
    const li = document.createElement("li");
    li.className = "cve";
    const rw = k.ransomware ? `<span class="kev__ransom" title="Known ransomware use">Ransomware</span>` : "";
    li.innerHTML = `
      <span class="sev-dot sev-critical" title="Actively exploited"></span>
      <div class="cve__body">
        <a class="cve__title" href="${escapeHtml(k.link)}" target="_blank" rel="noopener"><strong>${escapeHtml(k.cve)}</strong> ${escapeHtml(k.name || k.product)}</a>
        <div class="cve__meta">${escapeHtml(k.product)} · added ${timeAgo(k.dateAdded)}${rw}</div>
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
  const src = document.getElementById("filter-source");
  src.innerHTML = '<option value="all">All sources</option>' +
    SOURCE_DEFS.map((d) => `<option value="${d.key}">${escapeHtml(d.label)}</option>`).join("");
  src.value = filter.source;

  const cat = document.getElementById("filter-category");
  const cats = Object.entries(state.categories).sort((a, b) => b[1] - a[1]);
  cat.innerHTML = '<option value="all">All categories</option>' +
    cats.map(([c, n]) => `<option value="${escapeHtml(c)}">${escapeHtml(c)} (${n})</option>`).join("");
  cat.value = filter.category;

  document.getElementById("filter-severity").value = filter.severity;
  document.getElementById("filter-time").value = filter.time;
}

function renderSavedToggle() {
  const btn = document.getElementById("saved-toggle");
  if (btn) btn.setAttribute("aria-pressed", savedOnly ? "true" : "false");
}

function renderTicker() {
  const ticker = document.getElementById("ticker");
  const mover = document.getElementById("ticker-mover");
  if (settings.sources.advisories === false) { ticker.hidden = true; return; }
  let items = state.cves.filter((c) => (c.severity || "").toLowerCase() === "critical");
  if (!items.length) items = state.cves.filter((c) => (c.severity || "").toLowerCase() === "high");
  if (!items.length) { ticker.hidden = true; return; }
  ticker.hidden = false;
  const html = items.slice(0, 10).map((c) =>
    `<a class="ticker__item" href="${escapeHtml(c.link)}" target="_blank" rel="noopener"><strong>${escapeHtml(c.cve || c.id)}</strong> ${escapeHtml(c.summary)}</a>`
  ).join("");
  mover.innerHTML = `<div class="ticker__group">${html}</div><div class="ticker__group" aria-hidden="true">${html}</div>`;
}

// ---------------------------------------------------------------------------
// Drawer
// ---------------------------------------------------------------------------
function makeSwitch(checked, onChange) {
  const btn = el("button", "switch", "");
  btn.type = "button";
  btn.setAttribute("role", "switch");
  btn.setAttribute("aria-checked", checked ? "true" : "false");
  btn.innerHTML = '<span class="switch__track"><span class="switch__thumb"></span></span>';
  btn.addEventListener("click", () => onChange(!checked));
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
      refresh();
    }));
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
      const handle = el("span", "drag-handle", "⋮⋮");
      handle.setAttribute("aria-hidden", "true");
      left.appendChild(handle);
    }
    left.appendChild(el("span", "toggle-row__label", s.label));
    row.appendChild(left);
    row.appendChild(makeSwitch(settings.sections[s.id], (on) => {
      settings.sections[s.id] = on;
      refresh();
    }));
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
      refresh();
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
    const rm = el("button", "muted-chip__remove", "×");
    rm.type = "button";
    rm.setAttribute("aria-label", "Remove " + kw);
    rm.addEventListener("click", () => {
      settings.mutedKeywords = settings.mutedKeywords.filter((x) => x !== kw);
      refresh();
    });
    chip.appendChild(rm);
    list.appendChild(chip);
  });
}

function renderDensity() {
  document.querySelectorAll("#density button").forEach((b) => {
    b.setAttribute("aria-pressed", b.dataset.density === settings.density ? "true" : "false");
    b.onclick = () => { settings.density = b.dataset.density; refresh(); };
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
function refresh() {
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
  renderDrawer();
}

function renderAll() {
  applySettings();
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
    document.getElementById("bento").innerHTML = "";
    document.getElementById("bento").appendChild(status(`Error loading: ${err.message}`));
    ["cves", "forums-list", "kev-list", "learn-list"].forEach((id) => { document.getElementById(id).innerHTML = ""; });
  }
}

// ---------------------------------------------------------------------------
// Event listeners
// ---------------------------------------------------------------------------
const searchInput = document.getElementById("search-input");
document.getElementById("filter-source").addEventListener("change", (e) => { filter.source = e.target.value; renderBento(); renderCves(); renderForums(); });
document.getElementById("filter-category").addEventListener("change", (e) => { filter.category = e.target.value; renderBento(); });
document.getElementById("filter-severity").addEventListener("change", (e) => { filter.severity = e.target.value; renderCves(); });
document.getElementById("filter-time").addEventListener("change", (e) => { filter.time = e.target.value; renderBento(); renderCves(); renderForums(); });
document.getElementById("filter-reset").addEventListener("click", () => {
  filter.source = filter.category = filter.severity = filter.time = "all";
  searchQuery = "";
  searchInput.value = "";
  renderFilterBar();
  renderBento(); renderCves(); renderForums(); renderLearn();
});

searchInput.addEventListener("input", () => {
  searchQuery = searchInput.value.trim().toLowerCase();
  renderBento(); renderCves(); renderForums(); renderLearn();
});

// Saved view + bookmark toggle on cards (event delegation)
document.getElementById("saved-toggle").addEventListener("click", () => {
  savedOnly = !savedOnly;
  renderSavedToggle();
  renderBento();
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
document.getElementById("mark-all-read").addEventListener("click", markAllRead);

// Per-section manual refresh
document.addEventListener("click", (e) => {
  const btn = e.target.closest(".refresh-btn");
  if (btn) refreshSection(btn.dataset.section);
});

// Keep "Updated X ago" labels fresh
setInterval(updateUpdatedLabels, 30000);

// Drawer open/close
const drawer = document.getElementById("drawer");
const openDrawer = () => { drawer.classList.add("drawer--open"); drawer.setAttribute("aria-hidden", "false"); };
const closeDrawer = () => { drawer.classList.remove("drawer--open"); drawer.setAttribute("aria-hidden", "true"); };
document.getElementById("customize-toggle").addEventListener("click", openDrawer);
document.getElementById("drawer-overlay").addEventListener("click", closeDrawer);
document.getElementById("drawer-close").addEventListener("click", closeDrawer);
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDrawer(); });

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
  searchInput.value = "";
  refresh();
});

// Keyboard shortcuts: "/" search, "t" theme, "g <key>" jump to section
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
    document.getElementById(target).scrollIntoView({ behavior: "smooth" });
  }
});

// ---------------------------------------------------------------------------
// Scrollspy — highlight the active nav link (topbar + bottom tabbar)
// ---------------------------------------------------------------------------
const sections = ["news", "attacks", "forums", "learn"]
  .map((id) => document.getElementById(id))
  .filter(Boolean);
const navLinks = document.querySelectorAll(".topnav a, .tabbar a");
if ("IntersectionObserver" in window) {
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (en.isIntersecting) {
        const id = en.target.id;
        navLinks.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + id));
      }
    });
  }, { rootMargin: "-30% 0px -60% 0px" });
  sections.forEach((s) => spy.observe(s));
}

// ---------------------------------------------------------------------------
showSkeletons();
load();
