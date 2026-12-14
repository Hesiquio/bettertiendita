import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png'],
      manifest: {
        name: 'BetterTiendita — Inventario y Estados',
        short_name: 'BetterTiendita',
        description:
          'Gestión móvil de inventario físico con entrega inmediata y generador de estados para WhatsApp.',
        theme_color: '#00A896',
        background_color: '#F4F8F8',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/escaner',
        lang: 'es-MX',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/(.*\.supabase\.co\/storage\/v1\/object\/public\/|cdn\.shopify\.com\/).*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'supabase-product-images-v2',
              expiration: {
                maxEntries: 200,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                // Solo cachear respuestas CORS válidas (200), nunca respuestas opacas (0)
                statuses: [200],
              },
            },
          },
        ],
      },
    }),
  ],
  server: {
    host: true,
    port: 5173,
  },
});
