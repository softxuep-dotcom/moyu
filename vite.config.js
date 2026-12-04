import { fileURLToPath } from 'node:url';
import { pokiSplash } from './tools/poki-html.mjs';

// npm run dev:poki（--mode poki）：本地看 Poki 版，英文、法文
export default ({ mode }) => {
  const poki = mode === 'poki';
  return {
    base: './',
    server: { host: '0.0.0.0', port: poki ? 8766 : 8765 },
    build: { outDir: 'dist', target: 'es2019', assetsInlineLimit: 0 },
    plugins: poki ? [{ name: 'poki-splash', transformIndexHtml: pokiSplash }] : [],
    define: poki ? { 'import.meta.env.VITE_PORTAL': JSON.stringify('poki'), 'import.meta.env.VITE_VERSION': JSON.stringify('dev') } : {},
    resolve: poki ? { alias: [{ find: /^\.\/tables\.js$/, replacement: fileURLToPath(new URL('./src/text/tables.poki.js', import.meta.url)) }] } : {},
  };
};
