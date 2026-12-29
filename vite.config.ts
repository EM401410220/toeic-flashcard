/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  worker: {
    format: 'es',
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('recognition_lexicon.json')) {
            return 'data-lexicon';
          }
          if (id.includes('vocab.json')) {
            return 'data-vocab';
          }
          if (id.includes('node_modules/framer-motion')) {
            return 'vendor-motion';
          }
          if (
            id.includes('node_modules/react/') ||
            id.includes('node_modules/react-dom/')
          ) {
            return 'vendor-react';
          }
          if (
            id.includes('node_modules/dexie') ||
            id.includes('node_modules/ts-fsrs') ||
            id.includes('node_modules/fflate') ||
            id.includes('node_modules/lucide-react')
          ) {
            return 'vendor-libs';
          }
          return undefined;
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    testTimeout: 15000,
  },
});
