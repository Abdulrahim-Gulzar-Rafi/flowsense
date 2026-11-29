import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Leaflet + ECharts make one ~740 kB bundle; that's fine for a local demo app.
  build: { chunkSizeWarningLimit: 1000 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
