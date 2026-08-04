import http from 'node:http';

import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';

import { setupSocket } from './src/socket.js';
import { videos } from './src/videos.js';

const PORT = process.env.PORT || 4000;
// Set CORS_ORIGIN to the deployed frontend URL in production.
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';

const app = express();
app.use(cors({ origin: CORS_ORIGIN }));

// Serves Server/public — drop .mp4 files into public/videos to use your own.
// Express handles range requests for static files, so seeking works.
app.use(express.static('public'));

app.get('/api/videos', (_req, res) => res.json(videos));

const httpServer = http.createServer(app);
const io = new Server(httpServer, { cors: { origin: CORS_ORIGIN } });
setupSocket(io);

// A raw EADDRINUSE stack trace reads like a crash in the code. It almost
// always just means another `npm run dev` is still running — say so.
httpServer.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(
      `Port ${PORT} is already in use — another copy of this server is running.\n` +
      `Close the other terminal (or run: npx kill-port ${PORT}) and try again.`,
    );
    process.exit(1);
  }
  throw error;
});

httpServer.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
