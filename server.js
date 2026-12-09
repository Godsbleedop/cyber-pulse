const express = require("express");
const path = require("path");
const Parser = require("rss-parser");

const app = express();
const PORT = process.env.PORT || 3000;
const parser = new Parser();

// Serve the frontend (public folder)
app.use(express.static(path.join(__dirname, "public")));

// ---------------------------------------------------------------------------
// Simple in-memory cache so we don't hammer the free APIs on every refresh.
// Each source keeps its data + a timestamp. We only re-fetch when stale.
// ---------------------------------------------------------------------------
const cache = {
  news: { data: null, ttl: 10 * 60 * 1000, fetchedAt: 0 },     // 10 min
  cves: { data: null, ttl: 15 * 60 * 1000, fetchedAt: 0 },     // 15 min (GitHub rate limits)
  forums: { data: null, ttl: 10 * 60 * 1000, fetchedAt: 0 },   // 10 min
};

function isFresh(key) {
  const entry = cache[key];
  return entry.data && Date.now() - entry.fetchedAt < entry.ttl;
}

// Wrapper around fetch with a timeout so a slow source can't hang the server.
async function fetchJson(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// NEWS — pull headlines from a few security news RSS feeds
// ---------------------------------------------------------------------------
const NEWS_FEEDS = [
  { name: "BleepingComputer", url: "https://www.bleepingcomputer.com/feed/" },
  { name: "The Hacker News", url: "https://feeds.feedburner.com/TheHackersNews" },
  { name: "Krebs on Security", url: "https://krebsonsecurity.com/feed/" },
];

async function getNews() {
  if (isFresh("news")) return cache.news.data;

  const results = await Promise.all(
    NEWS_FEEDS.map(async (feed) => {
      try {
        const parsed = await parser.parseURL(feed.url);
        return {
          source: feed.name,
          items: parsed.items.slice(0, 10).map((item) => ({
            title: item.title,
            link: item.link,
            date: item.isoDate || item.pubDate || null,
          })),
        };
      } catch (err) {
        return { source: feed.name, items: [], error: err.message };
      }
    })
  );

  cache.news.data = results;
  cache.news.fetchedAt = Date.now();
  return results;
}

// ---------------------------------------------------------------------------
// CVEs — newly disclosed vulnerabilities from GitHub Security Advisories.
// Free, no API key needed, returns clean JSON (rate limited to ~60/hr).
// ---------------------------------------------------------------------------
async function getCves() {
  if (isFresh("cves")) return cache.cves.data;

  const url = "https://api.github.com/advisories?per_page=20";
  const data = await fetchJson(url, {
    headers: { "User-Agent": "cyber-pulse-personal-dashboard" },
  });

  const items = data.map((a) => ({
    id: a.ghsa_id,
    cve: (a.cves && a.cves[0] && a.cves[0].cve_id) || null,
    severity: a.severity,
    summary: a.summary,
    published: a.published_at,
    link: a.html_url,
  }));

  cache.cves.data = items;
  cache.cves.fetchedAt = Date.now();
  return items;
}

// ---------------------------------------------------------------------------
// FORUMS — trending discussions from Reddit + Hacker News
// ---------------------------------------------------------------------------
const REDDIT_SUBS = ["netsec", "cybersecurity"];

// Each forum source returns { items: [...], error: null | string }.
// Keeping the error (instead of failing silently) helps when a source is
// blocked — e.g. Reddit blocks cloud/datacenter IPs with a 403.

async function getReddit() {
  const items = [];
  try {
    for (const sub of REDDIT_SUBS) {
      // Reddit requires a custom User-Agent or it returns 403.
      const url = `https://www.reddit.com/r/${sub}/hot.json?limit=10`;
      const data = await fetchJson(url, {
        headers: { "User-Agent": "cyber-pulse:1.0 (personal use)" },
      });
      items.push(
        ...data.data.children.map((c) => ({
          platform: "Reddit",
          subreddit: `r/${sub}`,
          title: c.data.title,
          link: `https://www.reddit.com${c.data.permalink}`,
          score: c.data.score,
          comments: c.data.num_comments,
        }))
      );
    }
    return { items, error: null };
  } catch (err) {
    return { items, error: `Reddit blocked this request (${err.message})` };
  }
}

async function getHackerNews() {
  try {
    const topIds = await fetchJson(
      "https://hacker-news.firebaseio.com/v0/topstories.json"
    );
    // Take the first 10 IDs and fetch each item in parallel.
    const ids = topIds.slice(0, 10);
    const items = await Promise.all(
      ids.map((id) =>
        fetchJson(`https://hacker-news.firebaseio.com/v0/item/${id}.json`)
      )
    );
    return {
      items: items
        .filter((i) => i && i.title)
        .map((i) => ({
          platform: "Hacker News",
          title: i.title,
          link: i.url || `https://news.ycombinator.com/item?id=${i.id}`,
          score: i.score,
          comments: i.descendants || 0,
        })),
      error: null,
    };
  } catch (err) {
    return { items: [], error: err.message };
  }
}

async function getLobsters() {
  try {
    const data = await fetchJson("https://lobste.rs/hottest.json", {
      headers: { "User-Agent": "cyber-pulse:1.0 (personal use)" },
    });
    return {
      items: data.slice(0, 10).map((p) => ({
        platform: "Lobsters",
        title: p.title,
        link: p.url || `https://lobste.rs/s/${p.short_id}`,
        score: p.score,
        comments: p.comment_count,
      })),
      error: null,
    };
  } catch (err) {
    return { items: [], error: err.message };
  }
}

async function getForums() {
  if (isFresh("forums")) return cache.forums.data;

  const [reddit, hn, lobsters] = await Promise.all([
    getReddit(),
    getHackerNews(),
    getLobsters(),
  ]);

  cache.forums.data = { reddit, hackernews: hn, lobsters };
  cache.forums.fetchedAt = Date.now();
  return cache.forums.data;
}

// ---------------------------------------------------------------------------
// LEARN — hand-curated beginner content (no API needed).
// We'll fill this out properly in a later step.
// ---------------------------------------------------------------------------
const LEARN_CONTENT = {
  glossary: [
    { term: "CVE", definition: "Common Vulnerabilities and Exposures — a public ID for a known security flaw." },
    { term: "Zero-day", definition: "A vulnerability that's exploited before the vendor knows or can patch it." },
    { term: "Phishing", definition: "Tricking people into revealing info by posing as a trusted source." },
  ],
  learningPaths: [
    { title: "Getting started", url: "https://tryhackme.com/" },
    { title: "PortSwigger Web Security Academy", url: "https://portswigger.net/web-security" },
    { title: "OWASP Top 10", url: "https://owasp.org/www-project-top-ten/" },
  ],
};

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------
app.get("/api/news", async (req, res) => {
  try {
    res.json(await getNews());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/cves", async (req, res) => {
  try {
    res.json(await getCves());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/forums", async (req, res) => {
  try {
    res.json(await getForums());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/learn", (req, res) => {
  res.json(LEARN_CONTENT);
});

app.listen(PORT, () => {
  console.log(`CyberPulse running at http://localhost:${PORT}`);
});
