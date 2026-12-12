import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'path';

export default defineConfig({
  envDir: path.resolve(__dirname, '../..'),
  optimizeDeps: {
    exclude: ['maplibre-gl'],
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'mask-icon.svg'],
      manifest: {
        name: 'Student Moving Service',
        short_name: 'StudentMoving',
        description: 'Dịch vụ chuyển trọ sinh viên - Hỗ trợ Offline-first & Đa nền tảng',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        display: 'standalone',
        orientation: 'portrait',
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
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: true,
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('error', (err) => {
            const code = (err as NodeJS.ErrnoException).code;
            if (code === 'ECONNREFUSED' || code === 'ECONNRESET' || code === 'ECONNABORTED') {
              console.warn(`[vite-proxy] /api backend unavailable (${code})`);
              return;
            }
            console.error('[vite-proxy] /api error:', err.message);
          });
        },
      },
      '/socket.io': {
        target: 'http://localhost:4000',
        ws: true,
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('error', (err) => {
            const code = (err as NodeJS.ErrnoException).code;
            if (code === 'ECONNREFUSED' || code === 'ECONNRESET' || code === 'ECONNABORTED') {
              if (code !== 'ECONNABORTED') {
                console.warn(`[vite-proxy] /socket.io connection reset (${code})`);
              }
              return;
            }
            console.error('[vite-proxy] /socket.io error:', err.message);
          });
          proxy.on('proxyReqWs', (_proxyReq, _req, socket) => {
            socket.on('error', (err) => {
              const code = (err as NodeJS.ErrnoException).code;
              if (code === 'ECONNRESET' || code === 'ECONNABORTED' || code === 'EPIPE') {
                return;
              }
              console.warn('[vite-proxy] ws socket error:', err.message);
            });
          });
        },
      },
    },
  },
  build: {
    outDir: 'dist',
  },
});
