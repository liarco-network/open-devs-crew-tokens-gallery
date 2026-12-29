import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['SITE_ORIGIN', 'CF_PAGES_URL', 'NEXT_PUBLIC_BASE_URL']);
  const site = env.SITE_ORIGIN || env.CF_PAGES_URL || env.NEXT_PUBLIC_BASE_URL;
  const origin = site ? new URL(site).origin : '';
  return {
    appType: 'mpa',
    build: {
      rolldownOptions: {
        input: ['index.html', 'wallet.html', '404.html'],
        output: {
          codeSplitting: { groups: [{ name: 'react', test: /node_modules\/(react|react-dom|scheduler)\// }] },
        },
      },
    },
    plugins: [
      {
        name: 'gallery-metadata',
        generateBundle() {
          this.emitFile({
            type: 'asset',
            fileName: 'assets/images/icon.png',
            source: readFileSync('assets/images/icon.png'),
          });
        },
        transformIndexHtml(html) {
          return html.replaceAll('__SITE_ORIGIN__', origin);
        },
      },
    ],
  };
});
