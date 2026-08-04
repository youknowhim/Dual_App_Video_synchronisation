import { addClient, getClient, getClients, removeClient, updateReport } from './clients.js';
import {
  getExpectedPosition,
  getPlayback,
  isPlaying,
  pause,
  play,
  restart,
  seek,
  selectVideo,
  settleIfEnded,
} from './playbackState.js';
import { checkDrift, DRIFT_THRESHOLD_MS } from './sync.js';

const CONTROLLER_ROOM = 'controllers';
const DASHBOARD_INTERVAL_MS = 500;

/**
 * All socket wiring.
 *
 * Controllers send commands, displays send status reports, and the server is
 * the only thing that talks to both. Displays never message each other.
 */
export function setupSocket(io) {
  io.on('connection', (socket) => {
    socket.on('register', ({ role, clientId }) => {
      socket.data.role = role;

      if (role === 'display') {
        addClient(socket.id, clientId);
        sendClients(io);
      } else {
        socket.join(CONTROLLER_ROOM);
      }

      socket.emit('playback:state', getPlayback());
    });

    // --- Controller commands: change the state, then tell everyone ----------
    const command = (event, apply) =>
      socket.on(event, (payload) => {
        if (apply(payload) === false) return;
        io.emit('playback:state', getPlayback());
      });

    command('control:select', ({ videoId }) => selectVideo(videoId));
    command('control:play', play);
    command('control:pause', pause);
    command('control:restart', restart);
    command('control:seek', ({ positionMs }) => {
      if (!Number.isFinite(positionMs)) return false;
      seek(positionMs);
    });

    // --- Display status reports, every 500ms -------------------------------
    socket.on('display:report', (report) => {
      const client = updateReport(socket.id, report);
      if (!client) return;

      const { shouldCorrect, mode, reason } = checkDrift(client);
      client.syncStatus = reason;

      if (shouldCorrect) {
        // The display is told exactly what to do — where to be, whether to be
        // playing, and whether to get there by jumping or by changing speed.
        socket.emit('playback:sync', {
          mode,
          positionMs: getExpectedPosition(),
          isPlaying: isPlaying(),
          driftMs: client.driftMs,
        });
      }
    });

    socket.on('disconnect', () => {
      if (socket.data.role !== 'display') return;
      removeClient(socket.id);
      sendClients(io);
    });
  });

  setInterval(() => {
    // Retire the session once the video has finished, so the server and the
    // displays agree that playback has stopped.
    if (settleIfEnded()) io.emit('playback:state', getPlayback());

    sendClients(io);
  }, DASHBOARD_INTERVAL_MS);
}

function sendClients(io) {
  const expectedPositionMs = getExpectedPosition();

  io.to(CONTROLLER_ROOM).emit('controller:clients', {
    expectedPositionMs,
    driftThresholdMs: DRIFT_THRESHOLD_MS,
    clients: getClients().map((client) => ({
      clientId: client.clientId,
      socketId: client.socketId,
      state: client.state,
      isHidden: client.isHidden,
      positionMs: client.positionMs,
      expectedPositionMs,
      driftMs: client.driftMs,
      syncStatus: client.syncStatus ?? 'loading',
      corrections: client.corrections,
      // A display that has stopped reporting is still connected, but its
      // numbers are stale — usually a backgrounded tab throttling its timers.
      isReporting: client.reportedAt !== null && Date.now() - client.reportedAt < 2000,
    })),
  });
}
