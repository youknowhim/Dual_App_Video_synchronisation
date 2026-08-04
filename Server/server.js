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

httpServer.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
