import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Hosts used by cloud dev environments (Codespaces, Gitpod) so the
// forwarded port works instead of returning "Blocked request".
const DEV_HOSTS = ['.app.github.dev', '.github.dev', '.gitpod.io', '.preview.app.github.dev'];

export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // bind 0.0.0.0 so port forwarding can reach it
    port: 5173,
    strictPort: true,
    allowedHosts: [...DEV_HOSTS, 'localhost', '127.0.0.1'],
  },
  preview: {
    host: true,
    port: 4173,
    allowedHosts: [...DEV_HOSTS, 'localhost', '127.0.0.1'],
  },
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          supabase: ['@supabase/supabase-js'],
          charts: ['recharts'],
          pdf: ['jspdf', 'html2canvas', 'qrcode', 'jszip'],
          forms: ['react-hook-form', 'zod', '@hookform/resolvers', 'papaparse'],
        },
      },
    },
  },
});
