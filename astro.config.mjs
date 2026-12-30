import { defineConfig, fontProviders } from 'astro/config';

export default defineConfig({
  devToolbar: { enabled: false },
  site: 'https://www.liamsec.blog',
  markdown: {
    shikiConfig: { theme: 'github-dark-default' },
  },
  fonts: [
    { provider: fontProviders.fontsource(), name: 'Schibsted Grotesk', cssVariable: '--font-text', weights: ['400 900'], styles: ['normal', 'italic'], fallbacks: ['system-ui', 'sans-serif'] },
    { provider: fontProviders.fontsource(), name: 'JetBrains Mono', cssVariable: '--font-mono', weights: ['400 800'], styles: ['normal'], fallbacks: ['ui-monospace', 'monospace'] },
  ],
});
