import { defineConfig } from 'vite';
// In your app: import iterator from '@entrypath/iterator/vite';
import iterator from '../../src/vite/index.ts';

export default defineConfig({
  plugins: [iterator()],
  server: {
    host: process.env.HOST ?? 'localhost',
    port: Number(process.env.PORT ?? 5173),
    strictPort: true,
  },
});
