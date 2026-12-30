import { describe, expect, it } from 'vitest';
import { COMMAND_CATALOG } from '@avesya/core';
import { SQLITE_TABLES } from '@avesya/local-storage';
import { WHISPER_MODELS, selectModelForLanguage } from '@avesya/voice-engine';

describe('Integration Contracts & Catalog', () => {
  it('includes all 7 required SQLite tables', () => {
    expect(SQLITE_TABLES).toEqual([
      'settings',
      'command_history',
      'applications',
      'workflows',
      'workflow_steps',
      'permissions',
      'activity_logs',
    ]);
  });

  it('provides multilingual Whisper model catalog and selects multilingual model for Telugu', () => {
    expect(WHISPER_MODELS.length).toBeGreaterThanOrEqual(3);
    expect(selectModelForLanguage('te').id).toBe('ggml-base');
    expect(selectModelForLanguage('te-en').id).toBe('ggml-base');
    expect(selectModelForLanguage('en').id).toBe('ggml-tiny.en');
  });

  it('catalog covers all major command categories', () => {
    const categories = new Set(COMMAND_CATALOG.map((c) => c.category));
    expect(categories.has('applications')).toBe(true);
    expect(categories.has('files')).toBe(true);
    expect(categories.has('browser')).toBe(true);
    expect(categories.has('system')).toBe(true);
    expect(categories.has('workflows')).toBe(true);
  });
});
