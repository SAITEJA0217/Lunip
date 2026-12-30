import { describe, expect, it } from 'vitest';
import {
  parseWorkflowJson,
  sortWorkflowSteps,
  validateWorkflow,
} from '@avesya/automation-engine';
import type { WorkflowDefinition } from '@avesya/shared';

describe('Workflow Engine Validation & Parsing', () => {
  const sample: WorkflowDefinition = {
    id: 'wf-1',
    name: 'Coding Mode',
    description: 'Opens terminal and VS Code',
    category: 'development',
    enabled: true,
    isStarter: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    steps: [
      {
        id: 's2',
        orderIndex: 1,
        title: 'Open VS Code',
        intent: 'OPEN_APPLICATION',
        entities: { application: 'vscode' },
        timeoutMs: 15000,
        continueOnError: false,
        requiresConfirmation: false,
      },
      {
        id: 's1',
        orderIndex: 0,
        title: 'Open Terminal',
        intent: 'OPEN_APPLICATION',
        entities: { application: 'terminal' },
        timeoutMs: 15000,
        continueOnError: false,
        requiresConfirmation: false,
      },
    ],
  };

  it('validates a well-formed workflow', () => {
    const res = validateWorkflow(sample);
    expect(res.valid).toBe(true);
    expect(res.errors).toHaveLength(0);
  });

  it('rejects workflows with missing name or empty steps', () => {
    const invalid = { ...sample, name: '', steps: [] };
    const res = validateWorkflow(invalid);
    expect(res.valid).toBe(false);
    expect(res.errors.length).toBeGreaterThanOrEqual(2);
  });

  it('sorts workflow steps by orderIndex', () => {
    const sorted = sortWorkflowSteps(sample.steps);
    expect(sorted[0].id).toBe('s1');
    expect(sorted[1].id).toBe('s2');
  });

  it('parses valid workflow JSON and throws on invalid JSON', () => {
    const parsed = parseWorkflowJson(JSON.stringify(sample));
    expect(parsed.name).toBe('Coding Mode');
    expect(() => parseWorkflowJson('{"name":""}')).toThrow();
  });
});
