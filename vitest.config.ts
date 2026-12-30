import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@avesya/shared': path.resolve(__dirname, 'packages/shared/src/index.ts'),
      '@avesya/core': path.resolve(__dirname, 'packages/core/src/index.ts'),
      '@avesya/automation-engine': path.resolve(
        __dirname,
        'packages/automation-engine/src/index.ts'
      ),
      '@avesya/permissions': path.resolve(__dirname, 'packages/permissions/src/index.ts'),
      '@avesya/voice-engine': path.resolve(__dirname, 'packages/voice-engine/src/index.ts'),
      '@avesya/local-storage': path.resolve(__dirname, 'packages/local-storage/src/index.ts'),
      '@avesya/integration-browser': path.resolve(
        __dirname,
        'packages/integrations/browser/src/index.ts'
      ),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
