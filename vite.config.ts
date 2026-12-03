import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

// Downloaded logos (scripts/downloadAssets.ts) live here. They are NOT bundled:
// in production Caddy serves this folder at /logos; in dev this plugin does.
const LOGO_DIR = fileURLToPath(new URL('./src/assets/logos', import.meta.url))

function serveLogosInDev(): Plugin {
  return {
    name: 'serve-logos-in-dev',
    configureServer(server) {
      server.middlewares.use('/logos', (req, res) => {
        const file = path.join(LOGO_DIR, decodeURIComponent((req.url ?? '').split('?')[0]))
        if (!file.startsWith(LOGO_DIR + path.sep) || !fs.existsSync(file)) {
          res.statusCode = 404
          res.end()
          return
        }
        res.setHeader('Content-Type', file.endsWith('.svg') ? 'image/svg+xml' : 'image/png')
        fs.createReadStream(file).pipe(res)
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    serveLogosInDev(),
  ],
})
