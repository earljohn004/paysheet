import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Served from https://earljohn004.github.io/paysheet/
export default defineConfig({
  base: '/paysheet/',
  plugins: [react()],
  resolve: { tsconfigPaths: true },
  css: { modules: { localsConvention: 'camelCaseOnly' } },
})
