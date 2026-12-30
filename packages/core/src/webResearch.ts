import type {
  AnswerPayload,
  ResearchSearchResult,
  ResearchSource,
} from '@avesya/shared';
import { lookupLocalKnowledge } from './knowledge';

export type ResearchErrorKind =
  | 'NO_INTERNET'
  | 'PROVIDER_UNAVAILABLE'
  | 'BLOCKED_OR_UNREACHABLE'
  | 'NO_RESULTS'
  | 'TIMEOUT'
  | 'INVALID_RESPONSE'
  | 'CANCELLED';

export interface SearchProvider {
  id: string;
  name: string;
  search: (
    query: string,
    signal?: AbortSignal
  ) => Promise<ResearchSearchResult[]>;
}

export interface WebResearchOptions {
  providers?: SearchProvider[];
  fetchPage?: (url: string, signal?: AbortSignal) => Promise<string>;
  checkConnectivity?: (signal?: AbortSignal) => Promise<boolean>;
  signal?: AbortSignal;
  timeoutMs?: number;
  maxRetries?: number;
  cacheTtlMs?: number;
  bypassCache?: boolean;
  onProgress?: (message: string) => void;
}

export interface ResearchContext {
  query: string;
  results: ResearchSearchResult[];
  summary: string;
  sources: ResearchSource[];
  cached: boolean;
  offline: boolean;
  errorKind?: ResearchErrorKind;
  errorMessage?: string;
  providerUsed?: string;
}

interface CacheEntry {
  timestamp: number;
  context: ResearchContext;
}

interface ProviderHealth {
  failures: number;
  lastFailureAt: number;
}

const researchCache = new Map<string, CacheEntry>();
const providerHealth = new Map<string, ProviderHealth>();
const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;

export function clearWebResearchCache(): void {
  researchCache.clear();
  providerHealth.clear();
}

export function isValidHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function normalizeUrlForDedup(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    u.hash = '';
    return `${u.protocol}//${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '')}${u.search}`.toLowerCase();
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

export function stripHtmlToText(html: string): string {
  if (!html) return '';
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<(?:nav|header|footer|aside)\b[^>]*>[\s\S]*?<\/(?:nav|header|footer|aside)>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function getCredibilityBonus(domain: string): number {
  const d = domain.toLowerCase();
  if (
    d.endsWith('.gov') ||
    d.endsWith('.gov.in') ||
    d.endsWith('.edu') ||
    d.includes('wikipedia.org')
  ) {
    return 4;
  }
  if (
    d.startsWith('docs.') ||
    d.includes('developer.mozilla.org') ||
    d.includes('nextjs.org') ||
    d.includes('react.dev') ||
    d.includes('python.org') ||
    d.includes('rust-lang.org') ||
    d.includes('nodejs.org') ||
    d.includes('typescriptlang.org') ||
    d.includes('github.com') ||
    d.includes('reuters.com') ||
    d.includes('bbc.')
  ) {
    return 3.5;
  }
  if (d.endsWith('.org')) return 2;
  return 0.5;
}

export function rankSearchResults(
  results: ResearchSearchResult[],
  query: string
): ResearchSearchResult[] {
  const terms = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && !['what', 'is', 'the', 'are', 'how', 'who', 'in', 'of', 'to', 'and', 'for'].includes(t));

  const seen = new Set<string>();
  const deduped: ResearchSearchResult[] = [];

  for (const item of results) {
    if (!item.url || !isValidHttpUrl(item.url)) continue;
    const norm = normalizeUrlForDedup(item.url);
    if (seen.has(norm)) continue;
    seen.add(norm);

    let domain = item.domain;
    if (!domain) {
      try {
        domain = new URL(item.url).hostname.replace(/^www\./, '');
      } catch {
        domain = '';
      }
    }

    const haystack = `${item.title} ${item.snippet} ${item.content ?? ''}`.toLowerCase();
    let matchScore = 0;
    for (const term of terms) {
      if (haystack.includes(term)) matchScore += 2;
      if (item.title.toLowerCase().includes(term)) matchScore += 1.5;
    }

    const score = Number(
      (matchScore + getCredibilityBonus(domain) + (item.content ? 1.5 : 0)).toFixed(2)
    );

    deduped.push({
      ...item,
      domain,
      score,
    });
  }

  return deduped.sort((a, b) => b.score - a.score);
}

export function summarizeResearch(
  results: ResearchSearchResult[],
  _query: string
): string {
  if (!results.length) return '';
  const sentences: string[] = [];
  const seen = new Set<string>();

  for (const r of results.slice(0, 3)) {
    const raw = (r.content || r.snippet || '').trim();
    if (!raw) continue;
    const parts = raw
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 20);

    for (const p of parts.slice(0, 3)) {
      const key = p.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        sentences.push(p);
      }
      if (sentences.length >= 4) break;
    }
    if (sentences.length >= 4) break;
  }

  if (sentences.length === 0) {
    return results
      .slice(0, 2)
      .map((r) => `${r.title}: ${r.snippet}`)
      .filter(Boolean)
      .join(' ');
  }

  return sentences.join(' ');
}

export async function fetchSearchResults(
  query: string,
  provider?: SearchProvider,
  signal?: AbortSignal
): Promise<ResearchSearchResult[]> {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  if (provider) {
    const raw = await provider.search(query, signal);
    if (!Array.isArray(raw)) {
      throw new Error('INVALID_RESPONSE: Provider did not return an array.');
    }
    return raw.filter((r) => r && typeof r.url === 'string' && isValidHttpUrl(r.url));
  }
  return [];
}

export async function extractPageContent(
  url: string,
  signal?: AbortSignal,
  fetcher?: (url: string, signal?: AbortSignal) => Promise<string>
): Promise<string> {
  if (!isValidHttpUrl(url)) {
    throw new Error('BLOCKED_OR_UNREACHABLE: Invalid or unsafe URL scheme.');
  }
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  if (fetcher) {
    const html = await fetcher(url, signal);
    return stripHtmlToText(html).slice(0, 2000);
  }
  const resp = await fetch(url, { signal });
  if (!resp.ok) {
    throw new Error(`BLOCKED_OR_UNREACHABLE: HTTP ${resp.status}`);
  }
  const html = await resp.text();
  return stripHtmlToText(html).slice(0, 2000);
}

function classifyError(err: unknown): ResearchErrorKind {
  const msg = String(err instanceof Error ? err.message : err).toLowerCase();
  if (err instanceof DOMException && err.name === 'AbortError') return 'CANCELLED';
  if (msg.includes('abort')) return 'CANCELLED';
  if (msg.includes('timeout') || msg.includes('timed out')) return 'TIMEOUT';
  if (msg.includes('invalid_response') || msg.includes('unexpected token') || msg.includes('json')) {
    return 'INVALID_RESPONSE';
  }
  if (msg.includes('blocked') || msg.includes('403') || msg.includes('404')) {
    return 'BLOCKED_OR_UNREACHABLE';
  }
  if (msg.includes('network') || msg.includes('enotfound') || msg.includes('offline') || msg.includes('fetch failed')) {
    return 'NO_INTERNET';
  }
  return 'PROVIDER_UNAVAILABLE';
}

async function runWithTimeoutAndRetry<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  maxRetries: number,
  outerSignal?: AbortSignal
): Promise<T> {
  let attempt = 0;
  let lastErr: unknown;

  while (attempt <= maxRetries) {
    if (outerSignal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const controller = new AbortController();
    const onAbort = () => controller.abort();
    outerSignal?.addEventListener('abort', onAbort, { once: true });
    const timer = setTimeout(() => controller.abort(new Error('TIMEOUT')), timeoutMs);

    try {
      const res = await fn(controller.signal);
      clearTimeout(timer);
      outerSignal?.removeEventListener('abort', onAbort);
      return res;
    } catch (err) {
      clearTimeout(timer);
      outerSignal?.removeEventListener('abort', onAbort);
      lastErr = err;
      if (outerSignal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const kind = classifyError(err);
      if (kind === 'INVALID_RESPONSE' || attempt >= maxRetries) {
        throw err;
      }
      const backoffMs = 150 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, backoffMs));
      attempt += 1;
    }
  }

  throw lastErr;
}

export async function searchWeb(
  query: string,
  options: WebResearchOptions = {}
): Promise<ResearchContext> {
  const cleanQuery = query.trim();
  const cacheKey = cleanQuery.toLowerCase();
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;

  if (!options.bypassCache) {
    const cached = researchCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < cacheTtlMs) {
      return {
        ...cached.context,
        cached: true,
      };
    }
  }

  const providers = options.providers ?? [];
  const timeoutMs = options.timeoutMs ?? 6000;
  const maxRetries = options.maxRetries ?? 1;

  options.onProgress?.('Searching the internet...');

  let combinedResults: ResearchSearchResult[] = [];
  let providerUsed: string | undefined;
  let lastErrorKind: ResearchErrorKind | undefined;
  let lastErrorMessage: string | undefined;

  for (const provider of providers) {
    if (options.signal?.aborted) {
      return {
        query: cleanQuery,
        results: [],
        summary: 'Search cancelled because a new request was submitted.',
        sources: [],
        cached: false,
        offline: false,
        errorKind: 'CANCELLED',
      };
    }

    // Skip temporarily unhealthy provider only if other providers remain
    const health = providerHealth.get(provider.id);
    if (
      health &&
      health.failures >= 3 &&
      Date.now() - health.lastFailureAt < 60_000 &&
      providers.length > 1
    ) {
      continue;
    }

    try {
      const results = await runWithTimeoutAndRetry(
        (sig) => fetchSearchResults(cleanQuery, provider, sig),
        timeoutMs,
        maxRetries,
        options.signal
      );
      providerHealth.set(provider.id, { failures: 0, lastFailureAt: 0 });
      if (results.length > 0) {
        combinedResults = combinedResults.concat(results);
        providerUsed = providerUsed ? `${providerUsed}, ${provider.name}` : provider.name;
        if (combinedResults.length >= 3) break;
      }
    } catch (err) {
      const kind = classifyError(err);
      if (kind === 'CANCELLED') {
        return {
          query: cleanQuery,
          results: [],
          summary: 'Search cancelled.',
          sources: [],
          cached: false,
          offline: false,
          errorKind: 'CANCELLED',
        };
      }
      lastErrorKind = kind;
      lastErrorMessage = err instanceof Error ? err.message : String(err);
      const prev = providerHealth.get(provider.id) ?? { failures: 0, lastFailureAt: 0 };
      providerHealth.set(provider.id, {
        failures: prev.failures + 1,
        lastFailureAt: Date.now(),
      });
    }
  }

  let ranked = rankSearchResults(combinedResults, cleanQuery);

  if (ranked.length > 0 && options.fetchPage) {
    options.onProgress?.('Reading sources...');
    const top = ranked[0];
    if (!top.content) {
      try {
        const extracted = await runWithTimeoutAndRetry(
          (sig) => extractPageContent(top.url, sig, options.fetchPage),
          timeoutMs,
          0,
          options.signal
        );
        if (extracted) {
          ranked[0] = { ...top, content: extracted };
          ranked = rankSearchResults(ranked, cleanQuery);
        }
      } catch {
        // Keep snippet if page extraction is blocked
      }
    }
  }

  if (ranked.length > 0) {
    options.onProgress?.('Preparing answer...');
    const summary = summarizeResearch(ranked, cleanQuery);
    const sources: ResearchSource[] = ranked.slice(0, 4).map((r) => ({
      title: r.title || r.domain || r.url,
      url: r.url,
      snippet: r.snippet,
    }));

    const ctx: ResearchContext = {
      query: cleanQuery,
      results: ranked,
      summary,
      sources,
      cached: false,
      offline: false,
      providerUsed,
    };
    researchCache.set(cacheKey, { timestamp: Date.now(), context: ctx });
    return ctx;
  }

  // Fallback: verify actual connectivity before claiming offline
  let online = true;
  if (options.checkConnectivity) {
    try {
      online = await options.checkConnectivity(options.signal);
    } catch {
      online = false;
    }
  } else if (lastErrorKind === 'NO_INTERNET') {
    online = false;
  }

  if (!online) {
    return {
      query: cleanQuery,
      results: [],
      summary:
        'Internet access is unavailable. Live information cannot be retrieved right now.',
      sources: [],
      cached: false,
      offline: true,
      errorKind: 'NO_INTERNET',
      errorMessage: lastErrorMessage,
    };
  }

  const finalErrorKind: ResearchErrorKind =
    lastErrorKind && lastErrorKind !== 'NO_INTERNET' ? lastErrorKind : 'NO_RESULTS';

  return {
    query: cleanQuery,
    results: [],
    summary:
      finalErrorKind === 'TIMEOUT'
        ? 'The search timed out before providers responded. Please try again.'
        : finalErrorKind === 'PROVIDER_UNAVAILABLE'
        ? 'Search providers are temporarily unavailable right now.'
        : `No verified public search results were found for "${cleanQuery}".`,
    sources: [],
    cached: false,
    offline: false,
    errorKind: finalErrorKind,
    errorMessage: lastErrorMessage,
  };
}

export function generateAnswer(
  question: string,
  researchContext: ResearchContext
): AnswerPayload {
  const isLiveQuery =
    /\b(?:latest|news|today|current|currently|recent|trending|happening|version|who\s+won|population|score)\b/i.test(
      question
    );

  if (researchContext.offline) {
    const local = isLiveQuery ? null : lookupLocalKnowledge(question, 'simple');
    if (local) {
      return {
        ...local,
        answerStatus: 'offline',
        statusMessage: 'Offline response (local knowledge)',
        requiresInternet: false,
      };
    }
    return {
      category: 'GENERAL_KNOWLEDGE',
      statusMessage: 'Offline response',
      answer: researchContext.summary,
      spokenText: researchContext.summary,
      sources: [],
      answerStatus: 'offline',
      uncertain: true,
      requiresInternet: true,
      topic: question,
    };
  }

  if (researchContext.results.length === 0) {
    const local = lookupLocalKnowledge(question, 'detailed');
    if (local) {
      return {
        ...local,
        answerStatus: 'local',
        statusMessage: 'Answered locally',
      };
    }
    return {
      category: 'GENERAL_KNOWLEDGE',
      statusMessage: 'No verified results',
      answer: researchContext.summary,
      spokenText: researchContext.summary,
      sources: [],
      answerStatus: 'researched',
      uncertain: true,
      topic: question,
    };
  }

  return {
    category: 'GENERAL_KNOWLEDGE',
    statusMessage: researchContext.cached
      ? 'Using cached information'
      : 'Researched online',
    answer: researchContext.summary,
    spokenText: researchContext.summary.slice(0, 320),
    sources: researchContext.sources,
    answerStatus: researchContext.cached ? 'cached' : 'researched',
    uncertain: false,
    requiresInternet: true,
    topic: question,
  };
}
