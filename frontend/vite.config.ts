import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget = env.VITE_API_PROXY || 'http://localhost:8000'
  // Podadresář, do kterého se aplikace deployuje (např. '/latin-dictionary/').
  // V dev režimu je base vždy '/', aby proxy /api/* fungovala jednoduše.
  const base = command === 'build' ? (env.VITE_BASE_PATH || '/') : '/'
  return {
    base,
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          secure: false,
        },
      },
    },
    build: {
      outDir: 'dist',
      emptyOutDir: true,
    },
  }
})
