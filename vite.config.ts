import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [react(), tailwind()],
  worker: { format: 'es' },
  optimizeDeps: {
    include: [
      'replicad',
      'replicad-opencascadejs',
      'three/examples/jsm/exporters/GLTFExporter.js',
      'three/examples/jsm/exporters/STLExporter.js',
    ],
  },
  server: { host: '127.0.0.1', port: 5173, strictPort: true, fs: { strict: true } },
  build: { chunkSizeWarningLimit: 1100 },
})
