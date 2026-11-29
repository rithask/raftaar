import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import packageJson from './package.json' with { type: 'json' }

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // the app's version, for what's kept on the phone between launches (src/lib/keep.ts): a new version starts afresh
  define: { __APP_VERSION__: JSON.stringify(packageJson.version) },
  // @/lib/api rather than ../../../lib/api (tsconfig.json has the same)
  resolve: { alias: { '@': decodeURIComponent(new URL('./src', import.meta.url).pathname) } },
  server: {
    host: true,
    port: 5174,
    // dev backend: PORT=8090, so it doesn't clash with Hisaab on 8080
    // /oauth2 and /login/oauth2: the OIDC sign-in redirects, handled by the backend
    proxy: { '/api': 'http://localhost:8090', '/oauth2': 'http://localhost:8090', '/login/oauth2': 'http://localhost:8090' },
  },
})
