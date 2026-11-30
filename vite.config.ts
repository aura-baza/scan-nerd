import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import basicSsl from '@vitejs/plugin-basic-ssl';

export default defineConfig({
  base: './',
  plugins: [
    basicSsl(), // la camara exige HTTPS; solo afecta al servidor de desarrollo
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Scan Nerd',
        short_name: 'Scan Nerd',
        description: 'Escáner de documentos sin anuncios',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0b1220',
        theme_color: '#1e40af',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        globIgnores: ['**/opencv.js'],
        runtimeCaching: [
          {
            urlPattern: /opencv\.js$/,
            handler: 'CacheFirst',
            options: { cacheName: 'opencv', expiration: { maxEntries: 1 } },
          },
        ],
      },
    }),
  ],
});
