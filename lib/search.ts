export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

/**
 * Perform lightweight web research when a query requires current or external factual verification.
 * Uses WEB_SEARCH_API_KEY (Tavily or Serper) if configured, or Wikipedia OpenSearch as a free zero-key fallback.
 */
export async function performWebResearch(
  query: string,
  maxResults = 4,
): Promise<{ results: SearchResult[]; provider: string }> {
  const cleanQuery = query.trim().slice(0, 220);
  if (!cleanQuery) return { results: [], provider: "none" };

  const apiKey = process.env.WEB_SEARCH_API_KEY?.trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);

  try {
    // 1. Tavily API (if tvly-* key configured)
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
            snippet: r.content!.slice(0, 400),
            source: "Tavily Web Search",
          }));
        return { results, provider: "Tavily" };
      }
    }

    // 2. Serper.dev Google Search API (if another WEB_SEARCH_API_KEY is configured)
    if (apiKey && !apiKey.startsWith("tvly-")) {
      const res = await fetch("https://google.serper.dev/search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-KEY": apiKey,
        },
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
            snippet: r.snippet!.slice(0, 400),
            source: "Web Search",
          }));
        return { results, provider: "Serper" };
      }
    }

    // 3. Free zero-key fallback: Wikipedia OpenSearch + Summary
    const wikiUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(
      cleanQuery,
    )}&limit=${maxResults}&namespace=0&format=json`;
    const wikiRes = await fetch(wikiUrl, {
      headers: { "User-Agent": "AVEN-AI/1.0 (factual-verification)" },
      signal: controller.signal,
    });
    if (wikiRes.ok) {
      const json = (await wikiRes.json()) as [
        string,
        string[],
        string[],
        string[],
      ];
      const titles = json[1] || [];
      const descs = json[2] || [];
      const urls = json[3] || [];

      const results: SearchResult[] = [];
      for (let i = 0; i < Math.min(titles.length, maxResults); i++) {
        if (titles[i] && urls[i]) {
          results.push({
            title: titles[i],
            url: urls[i],
            snippet: descs[i] || `Wikipedia article: ${titles[i]}`,
            source: "Wikipedia",
          });
        }
      }
      return { results, provider: "Wikipedia" };
    }

    return { results: [], provider: "none" };
  } catch {
    return { results: [], provider: "none" };
  } finally {
    clearTimeout(timer);
  }
}

export function formatSearchContext(results: SearchResult[]): string {
  if (results.length === 0) return "";
  return results
    .map(
      (r, idx) =>
        `[${idx + 1}] ${r.title} (${r.source})\nURL: ${r.url}\nSummary: ${r.snippet}`,
    )
    .join("\n\n");
}
