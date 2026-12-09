// CyberPulse frontend — magazine bento grid.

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
  return `${Math.floor(d / 30)}mo ago`;
}

// Per-category label color (frontend concern). Falls back to "Other".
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

function categoryColor(category) {
  return CATEGORY_COLORS[category] || CATEGORY_COLORS["Other"];
}

function status(text) {
  const p = document.createElement("p");
  p.className = "status";
  p.textContent = text;
  return p;
}

// ---------------------------------------------------------------------------
// State + filters
// ---------------------------------------------------------------------------
const state = { news: [], cves: [], forums: [], categories: {}, learn: { glossary: [], learningPaths: [] } };
let categoryFilter = null;
let searchQuery = "";

function filteredNews() {
  return state.news.filter((i) => {
    if (categoryFilter && i.category !== categoryFilter) return false;
    if (searchQuery && !String(i.title).toLowerCase().includes(searchQuery)) return false;
    return true;
  });
}

function flattenForums(f) {
  const out = [];
  const labels = { reddit: "Reddit", hackernews: "Hacker News", lobsters: "Lobsters" };
  for (const [key, group] of Object.entries(f || {})) {
    if (!group || group.error || !group.items) continue;
    group.items.forEach((p) => out.push({ ...p, platform: p.platform || labels[key] || key }));
  }
  out.sort((a, b) => (b.score || 0) - (a.score || 0));
  return out;
}

// ---------------------------------------------------------------------------
// Load data
// ---------------------------------------------------------------------------
async function load() {
  try {
    const [news, cves, forums, categories, learn] = await Promise.all([
      fetch("/api/news").then((r) => r.json()),
      fetch("/api/cves").then((r) => r.json()),
      fetch("/api/forums").then((r) => r.json()),
      fetch("/api/categories").then((r) => r.json()),
      fetch("/api/learn").then((r) => r.json()),
    ]);

    state.news = news
      .flatMap((src) => (src.items || []).map((item) => ({ ...item, source: src.source })))
      .filter((i) => i && i.title)
      .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

    state.cves = Array.isArray(cves) ? cves : [];
    state.forums = flattenForums(forums);
    state.categories = categories || {};
    state.learn = learn;

    renderAll();
  } catch (err) {
    document.getElementById("bento").appendChild(status(`Error loading: ${err.message}`));
  }
}

// ---------------------------------------------------------------------------
// Renderers
// ---------------------------------------------------------------------------
function renderChips() {
  const chips = document.getElementById("chips");
  chips.innerHTML = "";

  const makeChip = (label, value, count) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip" + (categoryFilter === value ? " chip--active" : "");
    b.textContent = label;
    if (count != null) {
      const s = document.createElement("span");
      s.className = "chip__count";
      s.textContent = count;
      b.appendChild(s);
    }
    b.addEventListener("click", () => setCategoryFilter(value));
    return b;
  };

  chips.appendChild(makeChip("All", null, state.news.length));

  const entries = Object.entries(state.categories).sort((a, b) => b[1] - a[1]);
  entries.forEach(([cat, count]) => chips.appendChild(makeChip(cat, cat, count)));
}

function setCategoryFilter(cat) {
  categoryFilter = cat;
  renderChips();
  renderBento();
}

function newsCard(item, cls) {
  const e = document.createElement("article");
  e.className = "card " + cls;
  e.dataset.category = item.category;
  const time = timeAgo(item.date);
  const metaTime = time ? `<span class="card__dot">·</span><span class="card__time">${time}</span>` : "";
  e.innerHTML = `
    <a class="card__body" href="${escapeHtml(item.link)}" target="_blank" rel="noopener">
      <span class="card__tag" style="--cat-color:${categoryColor(item.category)}">${escapeHtml(item.category)}</span>
      <h3 class="card__title">${escapeHtml(item.title)}</h3>
      <div class="card__meta">
        <span class="card__source">${escapeHtml(item.source)}</span>
        ${metaTime}
      </div>
    </a>`;
  return e;
}

function renderBento() {
  const bento = document.getElementById("bento");
  bento.innerHTML = "";
  const items = filteredNews();
  if (!items.length) {
    bento.appendChild(status("No stories match."));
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
  state.cves.slice(0, 8).forEach((cve) => {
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
  const list = document.getElementById("forums");
  list.innerHTML = "";
  state.forums.slice(0, 7).forEach((p) => {
    const li = document.createElement("li");
    li.className = "forum";
    li.innerHTML = `
      <a class="forum__title" href="${escapeHtml(p.link)}" target="_blank" rel="noopener">${escapeHtml(p.title)}</a>
      <div class="forum__meta">${p.score} pts · ${p.comments} comments · ${escapeHtml(p.platform)}</div>`;
    list.appendChild(li);
  });
}

function renderLearn() {
  const wrap = document.getElementById("learn");
  wrap.innerHTML = "";
  const { glossary, learningPaths } = state.learn;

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

function renderAll() {
  renderChips();
  renderBento();
  renderCves();
  renderForums();
  renderLearn();
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------
const searchToggle = document.getElementById("search-toggle");
const searchbar = document.getElementById("searchbar");
const searchInput = document.getElementById("search-input");
searchToggle.addEventListener("click", () => {
  searchbar.hidden = !searchbar.hidden;
  if (!searchbar.hidden) searchInput.focus();
});
searchInput.addEventListener("input", () => {
  searchQuery = searchInput.value.trim().toLowerCase();
  renderBento();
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
load();
