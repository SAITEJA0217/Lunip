export const SQLITE_TABLES = [
  'settings',
  'command_history',
  'applications',
  'workflows',
  'workflow_steps',
  'permissions',
  'activity_logs',
] as const;

export type SqliteTableName = (typeof SQLITE_TABLES)[number];
