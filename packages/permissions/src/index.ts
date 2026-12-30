import type { IntentName, PermissionPolicy, PermissionRule } from '@avesya/shared';

export const SENSITIVE_INTENTS: ReadonlySet<IntentName> = new Set([
  'DELETE_FILE',
  'RENAME_FILE',
  'MOVE_FILE',
  'LOCK_COMPUTER',
  'CLOSE_APPLICATION',
]);

export function evaluatePermission(
  intent: IntentName,
  rules: PermissionRule[]
): { allowed: boolean; requiresConfirmation: boolean; policy: PermissionPolicy } {
  const rule = rules.find((r) => r.intent === intent);
  const policy: PermissionPolicy = rule?.policy ?? (SENSITIVE_INTENTS.has(intent) ? 'confirm' : 'allow');
  return {
    allowed: policy !== 'restrict',
    requiresConfirmation: policy === 'confirm' || intent === 'DELETE_FILE',
    policy,
  };
}
