import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    // The single self-hosted runner slows down when CI runs overlap; the 5s default flakes.
    testTimeout: 20000,
    environment: 'jsdom',
    globals: true,
    // Frontend tests only; contract tests in test/ run under Hardhat/Mocha
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
