import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // relative asset paths, so the build also works under a GitHub Pages sub-path
  base: './',
  plugins: [react(), tailwindcss()],
  server: { port: 5183, strictPort: true },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
