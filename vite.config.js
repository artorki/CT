import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const ogSiteUrl = (process.env.VITE_SITE_URL || '.').replace(/\/+$/, '');

function ogSiteUrlPlugin() {
  return {
    name: 'cinema-tarbiat-og-url',
    transformIndexHtml(html) {
      return html.replaceAll('__OG_SITE_URL__', ogSiteUrl);
    },
  };
}

/**
 * Vite configuration optimized for GitHub Pages deployment.
 * Using relative base ('./') ensures assets resolve cleanly on both
 * https://<user>.github.io/<repo>/ and custom domains.
 */
export default defineConfig({
  base: './',
  plugins: [ogSiteUrlPlugin()],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    minify: 'esbuild',
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        admin: resolve(__dirname, 'admin.html'),
      },
    },
  },
  server: {
    port: 5173,
    open: false,
  },
});
