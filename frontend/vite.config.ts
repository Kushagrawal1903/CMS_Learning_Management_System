import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'lms-trailing-slash-redirect',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const url = req.url ? req.url.split('?')[0] : '';
          if (url === '/lms') {
            const query = req.url && req.url.includes('?') ? req.url.substring(req.url.indexOf('?')) : '';
            res.writeHead(301, { Location: `/lms/${query}` });
            res.end();
            return;
          }
          next();
        });
      }
    }
  ],
  // Subpath base for both local unified access and production reverse proxy
  base: process.env.VITE_BASE_PATH || '/lms/',
  server: {
    host: '0.0.0.0', // Expose to local network (172.16.10.89)
    port: 3002,
    strictPort: true
  }
});
