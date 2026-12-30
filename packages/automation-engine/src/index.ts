import type { WorkflowDefinition, WorkflowStep } from '@avesya/shared';

export interface WorkflowValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateWorkflow(workflow: WorkflowDefinition): WorkflowValidationResult {
  const errors: string[] = [];
  if (!workflow.name || !workflow.name.trim()) {
    errors.push('Workflow name is required.');
  }
  if (!Array.isArray(workflow.steps) || workflow.steps.length === 0) {
    errors.push('Workflow must contain at least one step.');
  }
  workflow.steps.forEach((step, idx) => {
    if (!step.title || !step.title.trim()) {
      errors.push(`Step ${idx + 1} is missing a title.`);
    }
    if (!step.intent) {
      errors.push(`Step ${idx + 1} is missing an intent.`);
    }
    if (step.timeoutMs <= 0 || step.timeoutMs > 300000) {
      errors.push(`Step ${idx + 1} timeout must be between 1ms and 300000ms.`);
    }
  });
  return { valid: errors.length === 0, errors };
}

export function parseWorkflowJson(json: string): WorkflowDefinition {
  const parsed = JSON.parse(json) as WorkflowDefinition;
  const check = validateWorkflow(parsed);
  if (!check.valid) {
    throw new Error(`Invalid workflow: ${check.errors.join('; ')}`);
  }
  return parsed;
}

export function sortWorkflowSteps(steps: WorkflowStep[]): WorkflowStep[] {
  return [...steps].sort((a, b) => a.orderIndex - b.orderIndex);
}
