import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Served from https://rihus.github.io/wardrobe/, and from /wardrobe/ locally too,
// so magic-link redirect URLs look the same in both places.
export default defineConfig({
  base: '/wardrobe/',
  plugins: [react()],
  server: { port: 5173, strictPort: true },
})
