import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Relative base so the build works on GitHub Pages under /open-captions/
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
})
