import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';

// HTTPS=1 npm run dev -- --host  serves a self-signed certificate,
// which phones need before they allow the camera on a LAN address.
const https = process.env.HTTPS === '1';

export default defineConfig({
  plugins: [react(), ...(https ? [basicSsl()] : [])],
  server: { port: 5173 },
  test: { environment: 'node', include: ['test/**/*.test.js'] },
});
