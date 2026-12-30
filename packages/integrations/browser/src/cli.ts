import { runPlaywrightWorkflow, type BrowserWorkflowStep } from './index.js';

declare const process: {
  argv: string[];
  exit: (code: number) => never;
};

interface CliPayload {
  steps: BrowserWorkflowStep[];
  headless?: boolean;
  timeoutMs?: number;
}

async function main() {
  const rawArg = process.argv[2];
  if (!rawArg) {
    console.log(
      JSON.stringify({
        success: false,
        stepsCompleted: 0,
        error: 'Missing JSON payload argument.',
      })
    );
    process.exit(1);
  }

  const payload = JSON.parse(rawArg) as CliPayload;
  const result = await runPlaywrightWorkflow(payload.steps, {
    headless: payload.headless ?? true,
    timeoutMs: payload.timeoutMs ?? 30000,
  });

  console.log(JSON.stringify(result));
  process.exit(result.success ? 0 : 1);
}

void main();
