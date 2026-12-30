import { chromium, type Browser, type Page } from 'playwright';

export interface BrowserWorkflowStep {
  action: 'goto' | 'fill' | 'click' | 'waitForSelector' | 'screenshot';
  url?: string;
  selector?: string;
  value?: string;
  path?: string;
  timeoutMs?: number;
}

export interface BrowserWorkflowOptions {
  headless?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface BrowserWorkflowResult {
  success: boolean;
  stepsCompleted: number;
  title?: string;
  finalUrl?: string;
  error?: string;
}

const ALLOWED_ACTIONS = new Set([
  'goto',
  'fill',
  'click',
  'waitForSelector',
  'screenshot',
]);

export function validateSafeHttpUrl(raw: string): string {
  const trimmed = raw.trim();
  const parsed = new URL(trimmed);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Blocked unsafe URL protocol: ${parsed.protocol}`);
  }
  return parsed.toString();
}

export function validateWorkflowSteps(steps: BrowserWorkflowStep[]): void {
  if (!Array.isArray(steps) || steps.length === 0) {
    throw new Error('Browser workflow must contain at least one step.');
  }
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (!ALLOWED_ACTIONS.has(s.action)) {
      throw new Error(`Unsupported browser action '${s.action}' at step ${i + 1}.`);
    }
    if (s.action === 'goto') {
      if (!s.url) throw new Error(`Missing 'url' for goto at step ${i + 1}.`);
      validateSafeHttpUrl(s.url);
    }
    if ((s.action === 'fill' || s.action === 'click' || s.action === 'waitForSelector') && !s.selector) {
      throw new Error(`Missing 'selector' for ${s.action} at step ${i + 1}.`);
    }
  }
}

async function launchBrowserWithFallback(headless: boolean): Promise<Browser> {
  try {
    return await chromium.launch({ headless });
  } catch (primaryErr) {
    // Fallback to system-installed Microsoft Edge or Chrome on Windows
    for (const channel of ['msedge', 'chrome'] as const) {
      try {
        return await chromium.launch({ channel, headless });
      } catch {
        // Try next channel
      }
    }
    throw primaryErr;
  }
}

export async function runPlaywrightWorkflow(
  steps: BrowserWorkflowStep[],
  options: BrowserWorkflowOptions = {}
): Promise<BrowserWorkflowResult> {
  validateWorkflowSteps(steps);
  const overallTimeoutMs = options.timeoutMs ?? 30000;
  let browser: Browser | null = null;
  let stepsCompleted = 0;

  const timer = setTimeout(() => {
    if (browser) {
      void browser.close().catch(() => undefined);
    }
  }, overallTimeoutMs);

  const onAbort = () => {
    if (browser) {
      void browser.close().catch(() => undefined);
    }
  };
  options.signal?.addEventListener('abort', onAbort, { once: true });

  try {
    if (options.signal?.aborted) {
      throw new Error('Browser workflow cancelled before launch.');
    }

    browser = await launchBrowserWithFallback(options.headless ?? true);
    const context = await browser.newContext();
    const page: Page = await context.newPage();

    for (const step of steps) {
      if (options.signal?.aborted) {
        throw new Error('Browser workflow cancelled.');
      }
      const stepTimeout = step.timeoutMs ?? 15000;
      if (step.action === 'goto' && step.url) {
        const safeUrl = validateSafeHttpUrl(step.url);
        await page.goto(safeUrl, { waitUntil: 'domcontentloaded', timeout: stepTimeout });
      } else if (step.action === 'waitForSelector' && step.selector) {
        await page.waitForSelector(step.selector, { timeout: stepTimeout });
      } else if (step.action === 'fill' && step.selector && step.value !== undefined) {
        await page.fill(step.selector, step.value, { timeout: stepTimeout });
      } else if (step.action === 'click' && step.selector) {
        await page.click(step.selector, { timeout: stepTimeout });
      } else if (step.action === 'screenshot' && step.path) {
        await page.screenshot({ path: step.path, timeout: stepTimeout });
      }
      stepsCompleted++;
    }

    const title = await page.title();
    const finalUrl = page.url();
    return { success: true, stepsCompleted, title, finalUrl };
  } catch (err) {
    return {
      success: false,
      stepsCompleted,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onAbort);
    if (browser) {
      await browser.close().catch(() => undefined);
    }
  }
}
