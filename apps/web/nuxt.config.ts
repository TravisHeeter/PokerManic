import { execFileSync } from 'node:child_process';

function resolveBuildCommit(): string {
  const railwayCommit = process.env.RAILWAY_GIT_COMMIT_SHA?.trim();
  if (railwayCommit) return railwayCommit;
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

export default defineNuxtConfig({
  compatibilityDate: '2026-11-11',
  modules: ['@nuxt/ui'],
  css: ['~/assets/css/main.css'],
  devtools: { enabled: true },
  app: {
    pageTransition: { name: 'game-page', mode: 'out-in' },
    head: {
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg?v=1' },
      ],
    },
  },
  runtimeConfig: {
    public: {
      buildCommit: resolveBuildCommit(),
    },
    apiBaseUrl: process.env.NEST_API_BASE_URL ?? 'http://localhost:4000',
  },
});
