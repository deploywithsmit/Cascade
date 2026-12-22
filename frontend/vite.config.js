import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    proxy: {
      '/api': { target: 'http://127.0.0.1:8000', rewrite: (path) => path.replace(/^\/api/, '') },
      '/civic': { target: 'http://127.0.0.1:8001', rewrite: (path) => path.replace(/^\/civic/, '') },
    },
  },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    chunkSizeWarningLimit: 550,
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('recharts') || id.includes('d3-')) return 'charts-vendor'
            if (id.includes('@xyflow')) return 'flow-vendor'
            if (id.includes('lucide-react') || id.includes('@radix-ui')) return 'ui-vendor'
            return 'react-vendor'
          }
        },
      },
    },
  },
})
