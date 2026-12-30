import { defineConfig, fontProviders } from 'astro/config';

export default defineConfig({
  devToolbar: { enabled: false },
  site: 'https://www.liamsec.blog',
  markdown: {
    shikiConfig: { theme: 'github-dark-default' },
  },
  fonts: [
    { provider: fontProviders.fontsource(), name: 'Geist', cssVariable: '--font-text', weights: ['100 900'], styles: ['normal'], fallbacks: ['system-ui', 'sans-serif'] },
    { provider: fontProviders.fontsource(), name: 'Geist Mono', cssVariable: '--font-mono', weights: ['100 900'], styles: ['normal'], fallbacks: ['ui-monospace', 'monospace'] },
  ],
});
