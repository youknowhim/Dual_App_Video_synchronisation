import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

/**
 * Vite and the backend start together, but the backend takes a few seconds
 * longer to boot. Requests that arrive in that gap fail with ECONNREFUSED and
 * print a stack trace, which looks like a crash but isn't — Socket.IO
 * reconnects on its own. Replace the trace with one readable line, and stay
 * loud about any other proxy error.
 */
function logProxyErrors(serverUrl) {
  return (proxy) => {
    proxy.on('error', (error) => {
      if (error.code === 'ECONNREFUSED' || error.errors?.[0]?.code === 'ECONNREFUSED') {
        console.log(`[proxy] backend not up yet on ${serverUrl} — the client will retry`);
        return;
      }
      console.error('[proxy]', error.message);
    });
  };
}

export default defineConfig(({ mode }) => {
  // The backend address comes from Frontend/.env (VITE_SERVER_URL), so it is
  // configured in exactly one place for the proxy here and the client code.
  const env = loadEnv(mode, process.cwd(), '');
  const SERVER_URL = env.VITE_SERVER_URL || 'http://localhost:4000';
  const onError = logProxyErrors(SERVER_URL);

  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      // Proxying keeps the browser on one origin in development, so the API and
      // the socket handshake are same-origin and CORS never comes up. `host: true`
      // also exposes the dev server on the LAN, for running displays on real devices.
      host: true,
      proxy: {
        '/api': { target: SERVER_URL, changeOrigin: true, configure: onError },
        // Locally hosted videos from Server/public/videos.
        '/videos': { target: SERVER_URL, changeOrigin: true, configure: onError },
        '/socket.io': { target: SERVER_URL, ws: true, changeOrigin: true, configure: onError },
      },
    },
  };
});
