import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// 127.0.0.1 (IPv4) is required on this machine: localhost resolves to ::1,
// and another Vite app already owns [::1]:3000. Express listens on 0.0.0.0:3000.
const API_TARGET = 'http://127.0.0.1:3000'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    proxy: {
      '/api': {
        target: API_TARGET,
        changeOrigin: true,
        configure(proxy) {
          proxy.on('error', (err, _req, res) => {
            console.error(`[vite proxy] ${API_TARGET} ${err.message}`)
            if (res && !res.headersSent) {
              res.writeHead(502, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify({
                ok: false,
                error: {
                  code: 'PROXY_ERROR',
                  message: `Cannot reach API at ${API_TARGET}`,
                },
              }))
            }
          })
        },
      },
    },
  },
})
