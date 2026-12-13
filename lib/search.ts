export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function stripHtml(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  );
}

/**
 * Fetch and scrape readable article/page text from a URL.
 */
async function scrapeWebPage(
  url: string,
  signal: AbortSignal,
  maxChars = 2200,
): Promise<SearchResult | null> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 AVEN-AI/1.0",
      },
      signal,
    });
    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/html") && !contentType.includes("text/plain")) {
      return null;
    }

    const html = await res.text();
    const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    const title = titleMatch ? stripHtml(titleMatch[1]).slice(0, 120) : url;

    // Prefer <article> or <main> content if available, else <p> paragraphs
    const articleMatch =
      /<article[^>]*>([\s\S]*?)<\/article>/i.exec(html) ||
      /<main[^>]*>([\s\S]*?)<\/main>/i.exec(html);
    const targetHtml = articleMatch ? articleMatch[1] : html;

    const paragraphs = [...targetHtml.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((m) => stripHtml(m[1]))
      .filter((p) => p.length > 40);

    const text = (
      paragraphs.length > 0 ? paragraphs.join(" ") : stripHtml(targetHtml)
    ).slice(0, maxChars);

    if (!text) return null;
    return {
      title,
      url,
      snippet: text,
      source: new URL(url).hostname.replace(/^www\./, ""),
    };
  } catch {
    return null;
  }
}

const geoCache = new Map<
  string,
  { name: string; country?: string; latitude: number; longitude: number }
>();

async function fetchLiveWeather(
  query: string,
  signal: AbortSignal,
): Promise<SearchResult | null> {
  const afterMatch =
    /(?:weather|temperature|forecast)(?:\s+in|\s+for|\s+at|\s+of)?\s+([a-zA-Z\s,.-]{2,40})/i.exec(
      query,
    );
  const beforeMatch =
    /([a-zA-Z\s,.-]{2,35})\s+(?:weather|temperature|forecast)\b/i.exec(query);

  const rawCity = (afterMatch?.[1] || beforeMatch?.[1] || "")
    .replace(/\b(today|now|right now|currently|tonight|tomorrow|please|whats|what's|what is|the|is)\b/gi, " ")
    .replace(/[?!.,]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const city = rawCity || "Bengaluru";

  try {
    // Primary: wttr.in single-hop live weather JSON
    const wttrRes = await fetch(
      `https://wttr.in/${encodeURIComponent(city)}?format=j1`,
      { headers: { "User-Agent": "curl/8.0" }, signal },
    );
    if (wttrRes.ok) {
      const w = (await wttrRes.json()) as {
        current_condition?: Array<{
          temp_C?: string;
          FeelsLikeC?: string;
          humidity?: string;
          windspeedKmph?: string;
          weatherDesc?: Array<{ value?: string }>;
          localObsDateTime?: string;
        }>;
        nearest_area?: Array<{
          areaName?: Array<{ value?: string }>;
          country?: Array<{ value?: string }>;
        }>;
      };
      const cur = w.current_condition?.[0];
      const area = w.nearest_area?.[0];
      if (cur?.temp_C) {
        const placeName = area?.areaName?.[0]?.value || city;
        const country = area?.country?.[0]?.value;
        const desc = cur.weatherDesc?.[0]?.value || "Clear";
        return {
          title: `Live Weather in ${placeName}${country ? `, ${country}` : ""}`,
          url: `https://wttr.in/${encodeURIComponent(city)}`,
          snippet: `Observed ${cur.localObsDateTime || "now"}: ${desc}, Temperature ${cur.temp_C}°C (feels like ${cur.FeelsLikeC || cur.temp_C}°C), Humidity ${cur.humidity || "?"}%, Wind ${cur.windspeedKmph || "?"} km/h.`,
          source: "wttr.in Live Weather",
        };
      }
    }

    // Fallback: Open-Meteo
    let loc = geoCache.get(city.toLowerCase());
    if (!loc) {
      const geoRes = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
          city,
        )}&count=1&language=en&format=json`,
        { signal },
      );
      if (!geoRes.ok) return null;
      const geo = (await geoRes.json()) as {
        results?: Array<{
          name: string;
          country?: string;
          latitude: number;
          longitude: number;
        }>;
      };
      loc = geo.results?.[0];
      if (!loc) return null;
      geoCache.set(city.toLowerCase(), loc);
    }

    const wRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m&timezone=auto`,
      { signal },
    );
    if (!wRes.ok) return null;
    const w = (await wRes.json()) as {
      current?: {
        time: string;
        temperature_2m: number;
        relative_humidity_2m: number;
        apparent_temperature: number;
        wind_speed_10m: number;
      };
    };
    if (!w.current) return null;
    return {
      title: `Live Weather in ${loc.name}${loc.country ? `, ${loc.country}` : ""}`,
      url: "https://open-meteo.com/",
      snippet: `Observed at ${w.current.time}: Temperature ${w.current.temperature_2m}°C (feels like ${w.current.apparent_temperature}°C), Humidity ${w.current.relative_humidity_2m}%, Wind ${w.current.wind_speed_10m} km/h.`,
      source: "Open-Meteo Live Weather",
    };
  } catch {
    return null;
  }
}

async function fetchLiveExchangeRate(
  query: string,
  signal: AbortSignal,
): Promise<SearchResult | null> {
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", { signal });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      time_last_update_utc?: string;
      rates?: Record<string, number>;
    };
    if (!data.rates) return null;
    const pairs = ["INR", "EUR", "GBP", "JPY", "AUD", "CAD", "AED", "SGD"]
      .filter((c) => typeof data.rates?.[c] === "number")
      .map((c) => `1 USD = ${data.rates![c]} ${c}`);
    return {
      title: "Live Currency Exchange Rates (USD Base)",
      url: "https://www.exchangerate-api.com/",
      snippet: `Updated ${data.time_last_update_utc || "today"}: ${pairs.join(" | ")}`,
      source: "ExchangeRate-API Live",
    };
  } catch {
    return null;
  }
}

async function fetchLiveCrypto(
  query: string,
  signal: AbortSignal,
): Promise<SearchResult | null> {
  try {
    // Fast primary: Binance public ticker (~180ms), fallback: CoinGecko
    const [binanceRes, cgRes] = await Promise.allSettled([
      fetch(
        "https://api.binance.com/api/v3/ticker/price?symbols=%5B%22BTCUSDT%22,%22ETHUSDT%22,%22SOLUSDT%22,%22DOGEUSDT%22,%22XRPUSDT%22%5D",
        { signal },
      ),
      fetch(
        "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,dogecoin,ripple&vs_currencies=usd,inr",
        { signal },
      ),
    ]);

    const lower = query.toLowerCase();
    const lines: string[] = [];

    if (cgRes.status === "fulfilled" && cgRes.value.ok) {
      const data = (await cgRes.value.json()) as Record<
        string,
        { usd?: number; inr?: number }
      >;
      for (const [coin, vals] of Object.entries(data)) {
        if (
          lower.includes(coin) ||
          (coin === "bitcoin" && lower.includes("btc")) ||
          (coin === "ethereum" && lower.includes("eth")) ||
          (coin === "solana" && lower.includes("sol")) ||
          lower.includes("crypto")
        ) {
          lines.push(
            `${coin.toUpperCase()}: $${vals.usd?.toLocaleString() ?? "?"} USD / ₹${vals.inr?.toLocaleString() ?? "?"} INR`,
          );
        }
      }
    }

    if (lines.length === 0 && binanceRes.status === "fulfilled" && binanceRes.value.ok) {
      const tickers = (await binanceRes.value.json()) as Array<{
        symbol: string;
        price: string;
      }>;
      const map: Record<string, string> = {
        BTCUSDT: "bitcoin",
        ETHUSDT: "ethereum",
        SOLUSDT: "solana",
        DOGEUSDT: "dogecoin",
        XRPUSDT: "ripple",
      };
      for (const t of tickers) {
        const name = map[t.symbol];
        if (
          name &&
          (lower.includes(name) ||
            lower.includes(t.symbol.slice(0, 3).toLowerCase()) ||
            lower.includes("crypto"))
        ) {
          lines.push(`${name.toUpperCase()}: $${Number(t.price).toLocaleString()} USD`);
        }
      }
    }

    if (lines.length === 0) return null;
    return {
      title: "Live Cryptocurrency Prices",
      url: "https://www.coingecko.com/",
      snippet: lines.join(" | "),
      source: "Live Crypto Market",
    };
  } catch {
    return null;
  }
}

async function fetchGoogleNews(
  query: string,
  maxResults: number,
  signal: AbortSignal,
): Promise<SearchResult[]> {
  try {
    const q = /\b(current affairs|top news|headlines|today'?s news)\b/i.test(
      query,
    )
      ? "world OR India news today"
      : query;
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(
      q,
    )}&hl=en-IN&gl=IN&ceid=IN:en`;
    const res = await fetch(url, {
      headers: { "User-Agent": "AVEN-AI/1.0" },
      signal,
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(
      0,
      maxResults,
    );

    return items
      .map((m) => {
        const block = m[1];
        const title = decodeHtmlEntities(
          (/<title>([\s\S]*?)<\/title>/.exec(block)?.[1] || "").replace(
            /<!\[CDATA\[|\]\]>/g,
            "",
          ),
        ).trim();
        const link = (/<link>([\s\S]*?)<\/link>/.exec(block)?.[1] || "").trim();
        const pubDate = (
          /<pubDate>([\s\S]*?)<\/pubDate>/.exec(block)?.[1] || ""
        ).trim();
        const descRaw =
          /<description>([\s\S]*?)<\/description>/.exec(block)?.[1] || "";
        const descClean = stripHtml(
          descRaw.replace(/<!\[CDATA\[|\]\]>/g, ""),
        ).slice(0, 260);
        const sourceName = decodeHtmlEntities(
          /<source[^>]*>([\s\S]*?)<\/source>/.exec(block)?.[1] || "Google News",
        ).trim();
        return {
          title,
          url: link,
          snippet: [descClean, pubDate ? `(${pubDate}, ${sourceName})` : sourceName]
            .filter(Boolean)
            .join(" "),
          source: sourceName,
        };
      })
      .filter((r) => r.title && r.url);
  } catch {
    return [];
  }
}

async function fetchWikipediaExtracts(
  query: string,
  maxResults: number,
  signal: AbortSignal,
): Promise<SearchResult[]> {
  try {
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query,
    )}&format=json&srlimit=${maxResults}`;
    const sRes = await fetch(searchUrl, {
      headers: { "User-Agent": "AVEN-AI/1.0" },
      signal,
    });
    if (!sRes.ok) return [];
    const sJson = (await sRes.json()) as {
      query?: { search?: Array<{ pageid: number; title: string; snippet: string }> };
    };
    const hits = sJson.query?.search || [];
    if (hits.length === 0) return [];

    const pageIds = hits.map((h) => h.pageid).join("|");
    const extUrl = `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&exchars=1200&explaintext=true&pageids=${pageIds}&format=json`;
    const eRes = await fetch(extUrl, {
      headers: { "User-Agent": "AVEN-AI/1.0" },
      signal,
    });
    const eJson = eRes.ok
      ? ((await eRes.json()) as {
          query?: { pages?: Record<string, { extract?: string }> };
        })
      : null;

    return hits.map((h) => {
      const extract = eJson?.query?.pages?.[String(h.pageid)]?.extract;
      return {
        title: h.title,
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(h.title.replace(/ /g, "_"))}`,
        snippet: (extract || stripHtml(h.snippet)).slice(0, 900),
        source: "Wikipedia",
      };
    });
  } catch {
    return [];
  }
}

async function fetchDuckDuckGoInstant(
  query: string,
  signal: AbortSignal,
): Promise<SearchResult[]> {
  try {
    const res = await fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(
        query,
      )}&format=json&no_html=1&skip_disambig=1`,
      { signal },
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      Heading?: string;
      AbstractText?: string;
      AbstractURL?: string;
      AbstractSource?: string;
    };
    if (!data.AbstractText || !data.AbstractURL) return [];
    return [
      {
        title: data.Heading || query,
        url: data.AbstractURL,
        snippet: data.AbstractText.slice(0, 600),
        source: data.AbstractSource || "DuckDuckGo Instant",
      },
    ];
  } catch {
    return [];
  }
}

async function fetchHackerNewsAndScrape(
  query: string,
  maxResults: number,
  signal: AbortSignal,
): Promise<SearchResult[]> {
  try {
    const res = await fetch(
      `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(
        query,
      )}&tags=story&hitsPerPage=${maxResults}`,
      { signal },
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      hits?: Array<{ title?: string; url?: string; objectID?: string; created_at?: string }>;
    };
    const hits = (data.hits || []).filter((h) => h.title);

    return hits.map((h) => ({
      title: h.title!,
      url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
      snippet: `Article (${h.created_at?.slice(0, 10) || "recent"})`,
      source: "Hacker News",
    }));
  } catch {
    return [];
  }
}

const searchCache = new Map<
  string,
  { results: SearchResult[]; provider: string; at: number }
>();

/**
 * Perform fast live internet research & article scraping within a strict 1.2s budget.
 */
export async function performWebResearch(
  query: string,
  maxResults = 4,
  timeoutMs = 1200,
): Promise<{ results: SearchResult[]; provider: string }> {
  const cleanQuery = query.trim().slice(0, 260);
  if (!cleanQuery) return { results: [], provider: "none" };

  const cacheKey = cleanQuery.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 60_000) {
    return { results: cached.results, provider: cached.provider };
  }

  const apiKey = process.env.WEB_SEARCH_API_KEY?.trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    // 0. Direct URL scraping if user pasted a link
    const urlMatch = /https?:\/\/[^\s)>\]]+/i.exec(cleanQuery);
    if (urlMatch) {
      const page = await scrapeWebPage(urlMatch[0], controller.signal);
      if (page) {
        return { results: [page], provider: "Direct URL Scrape" };
      }
    }

    // 1. Tavily / Serper if configured
    if (apiKey && apiKey.startsWith("tvly-")) {
      const res = await fetch("https://api.tavily.com/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          api_key: apiKey,
          query: cleanQuery,
          max_results: maxResults,
          search_depth: "basic",
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          results?: Array<{ title?: string; url?: string; content?: string }>;
        };
        const results: SearchResult[] = (data.results || [])
          .filter((r) => r.title && r.url && r.content)
          .slice(0, maxResults)
          .map((r) => ({
            title: r.title!,
            url: r.url!,
            snippet: r.content!.slice(0, 500),
            source: "Tavily Web Search",
          }));
        if (results.length > 0) return { results, provider: "Tavily" };
      }
    } else if (apiKey) {
      const res = await fetch("https://google.serper.dev/search", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-API-KEY": apiKey },
        signal: controller.signal,
        body: JSON.stringify({ q: cleanQuery, num: maxResults }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          organic?: Array<{ title?: string; link?: string; snippet?: string }>;
        };
        const results: SearchResult[] = (data.organic || [])
          .filter((r) => r.title && r.link && r.snippet)
          .slice(0, maxResults)
          .map((r) => ({
            title: r.title!,
            url: r.link!,
            snippet: r.snippet!.slice(0, 500),
            source: "Web Search",
          }));
        if (results.length > 0) return { results, provider: "Serper" };
      }
    }

    // 2. Fast specialized live endpoints first (~250ms)
    const isWeather = /\b(weather|temperature|forecast)\b/i.test(cleanQuery);
    if (isWeather) {
      const weatherRes = await fetchLiveWeather(cleanQuery, controller.signal);
      return {
        results: weatherRes ? [weatherRes] : [],
        provider: weatherRes ? "wttr.in Live Weather" : "none",
      };
    }

    const isCrypto = /\b(bitcoin|btc|ethereum|eth|solana|sol|dogecoin|crypto)\b/i.test(
      cleanQuery,
    );
    if (isCrypto) {
      const cryptoRes = await fetchLiveCrypto(cleanQuery, controller.signal);
      if (cryptoRes) {
        return { results: [cryptoRes], provider: "CoinGecko Live" };
      }
    }

    const isFx = /\b(exchange rate|usd|inr|eur|gbp|dollar|rupee|currency)\b/i.test(
      cleanQuery,
    );
    if (isFx) {
      const fxRes = await fetchLiveExchangeRate(cleanQuery, controller.signal);
      if (fxRes) {
        return { results: [fxRes], provider: "ExchangeRate-API Live" };
      }
    }

    // 3. Parallel live web/news/wiki/article scraping
    const isTech =
      /\b(ai|llm|next\.?js|react|python|javascript|typescript|software|github|open source|tech|release|version)\b/i.test(
        cleanQuery,
      );

    const settled = await Promise.allSettled([
      fetchGoogleNews(cleanQuery, 4, controller.signal),
      fetchWikipediaExtracts(cleanQuery, 2, controller.signal),
      fetchDuckDuckGoInstant(cleanQuery, controller.signal),
      isTech
        ? fetchHackerNewsAndScrape(cleanQuery, 2, controller.signal)
        : Promise.resolve([]),
    ]);

    const combined: SearchResult[] = [];
    for (const item of settled) {
      if (item.status === "fulfilled" && Array.isArray(item.value)) {
        combined.push(...item.value);
      }
    }

    const finalOut = {
      results: combined.slice(0, maxResults + 2),
      provider: combined.length > 0 ? "Live Web (News/Wiki/Articles)" : "none",
    };
    if (finalOut.results.length > 0) {
      searchCache.set(cacheKey, { ...finalOut, at: Date.now() });
    }
    return finalOut;
  } catch {
    return { results: [], provider: "none" };
  } finally {
    clearTimeout(timer);
  }
}

export function formatSearchContext(results: SearchResult[]): string {
  if (results.length === 0) return "";
  const nowStr = new Date().toUTCString();
  const formatted = results
    .map(
      (r, idx) =>
        `[${idx + 1}] ${r.title} (${r.source})\nURL: ${r.url}\nDetails: ${r.snippet}`,
    )
    .join("\n\n");
  return `Current Date/Time: ${nowStr}\n\n${formatted}`;
}
