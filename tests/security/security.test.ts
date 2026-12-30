import { describe, expect, it } from 'vitest';
import { parseCommand } from '@avesya/core';
import { evaluatePermission } from '@avesya/permissions';
import { validateSafeHttpUrl } from '@avesya/integration-browser';

describe('Security & Injection Protections', () => {
  it('blocks unsafe URL schemes in browser automation', () => {
    expect(() => validateSafeHttpUrl('javascript:alert(1)')).toThrow();
    expect(() => validateSafeHttpUrl('file:///C:/Windows/System32/cmd.exe')).toThrow();
    expect(() => validateSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toThrow();
    expect(validateSafeHttpUrl('https://github.com')).toBe('https://github.com/');
  });

  it('always requires confirmation for DELETE_FILE even if rule is allow', () => {
    const evalRes = evaluatePermission('DELETE_FILE', [
      {
        id: '1',
        intent: 'DELETE_FILE',
        category: 'files',
        description: 'Delete file',
        riskLevel: 'sensitive',
        policy: 'allow',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ]);
    expect(evalRes.requiresConfirmation).toBe(true);
  });

  it('enforces restrict policy when configured', () => {
    const evalRes = evaluatePermission('LOCK_COMPUTER', [
      {
        id: '2',
        intent: 'LOCK_COMPUTER',
        category: 'system',
        description: 'Lock PC',
        riskLevel: 'moderate',
        policy: 'restrict',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ]);
    expect(evalRes.allowed).toBe(false);
  });

  it('does not treat arbitrary shell injection strings as executable commands', () => {
    const cmd = parseCommand('rm -rf / && calc.exe');
    expect(cmd.intent).toBe('UNKNOWN');

    const ps = parseCommand('powershell -Command "Remove-Item C:\\*"');
    expect(ps.intent).toBe('UNKNOWN');
  });
});
