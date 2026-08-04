import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';

import { SERVER_URL } from '../lib/api.js';

/**
 * Connects to the server, registers this client's role, and keeps the latest
 * authoritative playback state. Shared by the controller and the displays.
 */
export function useSync(role, clientId) {
  const [socket] = useState(() => io(SERVER_URL, { autoConnect: false }));
  const [connected, setConnected] = useState(false);
  const [playback, setPlayback] = useState(null);

  useEffect(() => {
    // Registering on every connect (not just the first) means a reconnect
    // re-establishes identity and pulls fresh state automatically.
    const onConnect = () => {
      setConnected(true);
      socket.emit('register', { role, clientId });
    };

    const onDisconnect = () => setConnected(false);

    // Stamping the arrival time lets us count forward from it later.
    const onState = (state) => setPlayback({ ...state, receivedAt: Date.now() });

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('playback:state', onState);
    socket.connect();

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('playback:state', onState);
      socket.disconnect();
    };
  }, [socket, role, clientId]);

  return { socket, connected, playback };
}
