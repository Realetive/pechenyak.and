import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Относительный base позволяет публиковать сайт в подкаталоге GitHub Pages
  // (например, https://user.github.io/repo/) без пересборки под имя репозитория.
  base: './',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5174,
  },
  preview: {
    host: '127.0.0.1',
    port: 4174,
  },
});
