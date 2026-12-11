import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Served from https://rihus.github.io/wardrobe/, and from /wardrobe/ locally too,
// so magic-link redirect URLs look the same in both places.
export default defineConfig({
  base: '/wardrobe/',
  plugins: [
    react(),
    // Installable app (Android home screen, desktop): manifest + a service worker
    // that caches the app shell, so it opens instantly and offline. Data and
    // photos still come from Supabase. New versions take over on the next launch.
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Wardrobe',
        short_name: 'Wardrobe',
        description: 'What to wear today, what to pack, and what to buy next.',
        start_url: '/wardrobe/',
        scope: '/wardrobe/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f6f4f0',
        theme_color: '#1f2a44',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Today', url: '/wardrobe/#/today' },
          { name: 'Suggest an outfit', url: '/wardrobe/#/outfits' },
          { name: 'Add an item', url: '/wardrobe/#/add' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        navigateFallback: '/wardrobe/index.html',
      },
    }),
  ],
  server: { port: 5173, strictPort: true },
})
