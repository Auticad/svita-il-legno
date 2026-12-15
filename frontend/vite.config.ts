import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Modalita' "pages": build statica per GitHub Pages (base /svita-il-legno/, nessun backend).
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: mode === 'pages' ? '/svita-il-legno/' : './',
  server: { port: 5173, proxy: { '/api': 'http://localhost:8090' } },
  define: { __STATIC_ONLY__: JSON.stringify(mode === 'pages') },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] }
}));
