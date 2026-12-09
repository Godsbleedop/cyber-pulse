// CyberPulse frontend — fetch each section and render it in the editorial style.

// Theme toggle — the initial theme is applied by the inline script in <head>.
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

// Fill in today's date in the masthead.
const today = document.getElementById("today");
if (today) {
  today.textContent = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function status(text) {
  const p = document.createElement("p");
  p.className = "status";
  p.textContent = text;
  return p;
}

function kicker(label) {
  const div = document.createElement("div");
  div.className = "kicker";
  div.textContent = label;
  return div;
}

function article(headlineHTML, metaHTML) {
  const el = document.createElement("article");
  el.className = "item";

  const h = document.createElement("h3");
  h.className = "headline";
  h.innerHTML = headlineHTML;

  el.appendChild(h);
  if (metaHTML) {
    const m = document.createElement("p");
    m.className = "meta";
    m.innerHTML = metaHTML;
    el.appendChild(m);
  }
  return el;
}

function fmtDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

const render = {
  // data: [{ source, items: [{title,link,date}] | error }]
  news(el, data) {
    data.forEach((source) => {
      if (source.error) {
        el.appendChild(status(`${source.source}: ${source.error}`));
        return;
      }
      el.appendChild(kicker(source.source));
      source.items.forEach((item) => {
        el.appendChild(
          article(
            `<a href="${item.link}" target="_blank" rel="noopener">${item.title}</a>`,
            `${fmtDate(item.date)}`
          )
        );
      });
    });
  },

  // data: [{ severity, summary, cve, id, published, link }]
  cves(el, data) {
    data.forEach((c) => {
      const sev = (c.severity || "unknown").toLowerCase();
      el.appendChild(
        article(
          `<span class="severity sev-${sev}"><span class="dot"></span>${c.severity || "Unknown"}</span><br>` +
            `<a href="${c.link}" target="_blank" rel="noopener">${c.summary}</a>`,
          `${c.cve || c.id}<span class="sep">·</span>${fmtDate(c.published)}`
        )
      );
    });
  },

  // data: { reddit: {items,error}, hackernews: {items,error}, lobsters: {items,error} }
  forums(el, data) {
    const labels = { reddit: "Reddit", hackernews: "Hacker News", lobsters: "Lobsters" };
    Object.entries(data).forEach(([key, group]) => {
      if (group.error) {
        el.appendChild(kicker(labels[key] || key));
        el.appendChild(status(group.error));
        return;
      }
      el.appendChild(kicker(labels[key] || key));
      group.items.forEach((p) => {
        const where = p.subreddit ? `${p.subreddit}<span class="sep">·</span>` : "";
        el.appendChild(
          article(
            `<a href="${p.link}" target="_blank" rel="noopener">${p.title}</a>`,
            `${where}${p.score} pts<span class="sep">·</span>${p.comments} comments`
          )
        );
      });
    });
  },

  // data: { glossary: [{term, definition}], learningPaths: [{title, url}] }
  learn(el, data) {
    el.appendChild(kicker("Glossary"));
    data.glossary.forEach((g) => {
      const item = article(`<span class="term">${g.term}</span>`);
      const d = document.createElement("p");
      d.className = "definition";
      d.textContent = g.definition;
      item.appendChild(d);
      el.appendChild(item);
    });

    el.appendChild(kicker("Learning paths"));
    data.learningPaths.forEach((l) => {
      el.appendChild(
        article(`<a href="${l.url}" target="_blank" rel="noopener">${l.title}</a>`)
      );
    });
  },
};

async function renderSection(el) {
  const src = el.dataset.src;
  el.appendChild(status("Loading…"));
  try {
    const res = await fetch(`/api/${src}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    el.innerHTML = "";
    render[src](el, data);
  } catch (err) {
    el.innerHTML = "";
    el.appendChild(status(`Error loading: ${err.message}`));
  }
}

document.querySelectorAll(".feed").forEach(renderSection);
