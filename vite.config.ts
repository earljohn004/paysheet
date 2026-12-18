import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// Served from https://earljohn004.github.io/paysheet/
export default defineConfig(({ mode }) => {
  const pbOrigin = new URL(
    loadEnv(mode, process.cwd(), 'VITE_').VITE_POCKETBASE_URL || 'https://pocketbase.sargsrank.com',
  ).origin

  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' https://fonts.googleapis.com",
    'font-src https://fonts.gstatic.com',
    "img-src 'self' data:",
    `connect-src 'self' ${pbOrigin} https://open.er-api.com`,
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ')

  // GitHub Pages can't send headers, so CSP ships as meta; build only, since dev needs Vite's inline scripts.
  const cspMeta = {
    name: 'csp-meta',
    apply: 'build' as const,
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: csp },
        injectTo: 'head-prepend' as const,
      },
      {
        tag: 'meta',
        attrs: { name: 'referrer', content: 'strict-origin-when-cross-origin' },
        injectTo: 'head-prepend' as const,
      },
    ],
  }

  return {
    base: '/paysheet/',
    plugins: [react(), cspMeta],
    resolve: { tsconfigPaths: true },
    css: { modules: { localsConvention: 'camelCaseOnly' } },
  }
})
