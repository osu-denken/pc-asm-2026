import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: { main: 'index.html', qr: 'qr-print.html' },
    },
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*', 'img/*'],
      manifest: {
        name: 'パソコンを組み立てよう！',
        short_name: 'PC組み立て',
        description: 'QRコードでパーツをマザボに取り付けるゲーム',
        lang: 'ja',
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#101411',
        theme_color: '#101411',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // マザボ画像も含めて全部キャッシュし、会場でオフラインでも動くようにする
        globPatterns: ['**/*.{html,js,css,png,svg,json}'],
        maximumFileSizeToCacheInBytes: 16 * 1024 * 1024,
      },
    }),
  ],
});
