import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearWebResearchCache,
  ConversationContextManager,
  generateAnswer,
  isValidHttpUrl,
  rankSearchResults,
  routeUserInput,
  searchWeb,
  stripHtmlToText,
  type SearchProvider,
} from '@avesya/core';

describe('LUNIP v0.2.1 Web Research Engine', () => {
  beforeEach(() => {
    clearWebResearchCache();
  });

  it('validates URLs strictly and strips unsafe/navigation HTML', () => {
    expect(isValidHttpUrl('https://nextjs.org/blog')).toBe(true);
    expect(isValidHttpUrl('http://example.com')).toBe(true);
    expect(isValidHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isValidHttpUrl('file:///C:/Windows/System32')).toBe(false);

    const text = stripHtmlToText(
      '<nav>Menu</nav><script>alert(1)</script><p>Next.js 15 introduces Turbopack improvements.</p><footer>Copyright</footer>'
    );
    expect(text).toBe('Next.js 15 introduces Turbopack improvements.');
  });

  it('deduplicates search results and prioritizes official/credible sources', () => {
    const ranked = rankSearchResults(
      [
        {
          title: 'Random Blog Post',
          url: 'https://randomblog.example/nextjs',
          snippet: 'Next.js is a React framework.',
          domain: 'randomblog.example',
          score: 0,
        },
        {
          title: 'Next.js Official Docs',
          url: 'https://nextjs.org/docs',
          snippet: 'Next.js is a React framework for building full-stack web applications.',
          domain: 'nextjs.org',
          score: 0,
        },
        {
          title: 'Duplicate Official Docs',
          url: 'https://www.nextjs.org/docs/',
          snippet: 'Duplicate entry',
          domain: 'nextjs.org',
          score: 0,
        },
        {
          title: 'Malicious Link',
          url: 'javascript:evil()',
          snippet: 'Should be filtered out',
          domain: '',
          score: 0,
        },
      ],
      'latest Next.js version'
    );

    expect(ranked).toHaveLength(2);
    expect(ranked[0].url).toBe('https://nextjs.org/docs');
  });

  it('falls back to secondary provider when primary provider fails', async () => {
    const failingPrimary: SearchProvider = {
      id: 'primary',
      name: 'Primary',
      search: async () => {
        throw new Error('HTTP 503 Service Unavailable');
      },
    };
    const workingSecondary: SearchProvider = {
      id: 'secondary',
      name: 'Wikipedia',
      search: async () => [
        {
          title: 'Next.js',
          url: 'https://en.wikipedia.org/wiki/Next.js',
          snippet: 'Next.js is an open-source web development framework created by Vercel.',
          domain: 'en.wikipedia.org',
          score: 0,
        },
      ],
    };

    const ctx = await searchWeb('What is the latest Next.js version?', {
      providers: [failingPrimary, workingSecondary],
      maxRetries: 0,
    });

    expect(ctx.offline).toBe(false);
    expect(ctx.results.length).toBe(1);
    expect(ctx.providerUsed).toBe('Wikipedia');
    const ans = generateAnswer('What is the latest Next.js version?', ctx);
    expect(ans.answerStatus).toBe('researched');
    expect(ans.sources?.[0].url).toBe('https://en.wikipedia.org/wiki/Next.js');
  });

  it('reports honest offline error when connectivity check confirms no internet', async () => {
    const offlineProvider: SearchProvider = {
      id: 'offline',
      name: 'Offline',
      search: async () => {
        throw new Error('network fetch failed');
      },
    };

    const ctx = await searchWeb('What are today latest AI news?', {
      providers: [offlineProvider],
      checkConnectivity: async () => false,
      maxRetries: 0,
    });

    expect(ctx.offline).toBe(true);
    expect(ctx.errorKind).toBe('NO_INTERNET');
    const ans = generateAnswer('What are today latest AI news?', ctx);
    expect(ans.answerStatus).toBe('offline');
    expect(ans.answer.toLowerCase()).toContain('internet access is unavailable');
  });

  it('handles search timeouts and invalid provider responses without crashing', async () => {
    const slowProvider: SearchProvider = {
      id: 'slow',
      name: 'Slow',
      search: async (_q, signal) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => reject(new Error('TIMEOUT')));
        }),
    };

    const timeoutCtx = await searchWeb('slow query', {
      providers: [slowProvider],
      timeoutMs: 30,
      maxRetries: 0,
      checkConnectivity: async () => true,
    });
    expect(timeoutCtx.offline).toBe(false);
    expect(timeoutCtx.errorKind).toBe('TIMEOUT');

    const invalidProvider: SearchProvider = {
      id: 'bad-json',
      name: 'BadJSON',
      search: async () => 'not-an-array' as unknown as [],
    };
    const invalidCtx = await searchWeb('invalid query', {
      providers: [invalidProvider],
      maxRetries: 0,
      checkConnectivity: async () => true,
    });
    expect(invalidCtx.offline).toBe(false);
    expect(invalidCtx.errorKind).toBe('INVALID_RESPONSE');
  });

  it('caches researched results and supports AbortSignal cancellation', async () => {
    let calls = 0;
    const provider: SearchProvider = {
      id: 'cached',
      name: 'CachedProvider',
      search: async () => {
        calls += 1;
        return [
          {
            title: 'AI Trends',
            url: 'https://example.org/ai-trends',
            snippet: 'Multimodal and local edge models are growing rapidly.',
            domain: 'example.org',
            score: 0,
          },
        ];
      },
    };

    const first = await searchWeb('latest technology trends', { providers: [provider] });
    const second = await searchWeb('latest technology trends', { providers: [provider] });
    expect(calls).toBe(1);
    expect(first.cached).toBe(false);
    expect(second.cached).toBe(true);

    const ac = new AbortController();
    ac.abort();
    const cancelled = await searchWeb('new query', {
      providers: [provider],
      signal: ac.signal,
    });
    expect(cancelled.errorKind).toBe('CANCELLED');
  });
});

describe('LUNIP v0.2.1 Automatic Routing & Follow-up Intelligence', () => {
  it('never routes programming/factual questions to OPEN_APPLICATION', () => {
    const py = routeUserInput('What is Python?');
    expect(py.kind).toBe('NEEDS_RESEARCH');

    const cmp = routeUserInput('Compare React and Angular.');
    expect(cmp.kind).toBe('NEEDS_RESEARCH');
    expect(cmp.category).toBe('EXPLANATION');

    const dec = routeUserInput('Explain Python decorators with an example');
    expect(dec.kind).toBe('ANSWER');
    if (dec.kind === 'ANSWER') {
      expect(dec.payload.answer).toContain('@log_call');
    }
  });

  it('routes recency/news/version queries to NEEDS_RESEARCH instead of static local KB', () => {
    const aiNews = routeUserInput("What are today's latest AI news?");
    expect(aiNews.kind).toBe('NEEDS_RESEARCH');

    const nextVer = routeUserInput('Which is the latest version of Next.js?');
    expect(nextVer.kind).toBe('NEEDS_RESEARCH');
  });

  it('handles multi-turn follow-up questions and desktop commands cleanly', () => {
    const ctx = new ConversationContextManager();
    const first = routeUserInput('What is machine learning?', ctx);
    expect(first.kind).toBe('ANSWER');
    if (first.kind === 'ANSWER') {
      ctx.addTurn({
        role: 'user',
        text: 'What is machine learning?',
        category: first.category,
      });
      ctx.addTurn({
        role: 'assistant',
        text: first.payload.answer,
        category: first.category,
        topic: first.payload.topic,
      });
    }

    const ex = routeUserInput('Give me examples.', ctx);
    expect(ex.kind).toBe('ANSWER');
    expect(ex.category).toBe('FOLLOW_UP_QUESTION');

    const best = routeUserInput('Which one is best?', ctx);
    expect(best.kind).toBe('NEEDS_RESEARCH');
    expect(best.category).toBe('FOLLOW_UP_QUESTION');

    const cmd = routeUserInput('Open Chrome');
    expect(cmd.kind).toBe('COMMAND');
  });
});
