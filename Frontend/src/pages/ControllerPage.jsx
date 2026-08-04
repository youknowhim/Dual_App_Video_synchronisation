import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { ClientTable } from '../components/controller/ClientTable.jsx';
import { PlaybackControls } from '../components/controller/PlaybackControls.jsx';
import { VideoList } from '../components/controller/VideoList.jsx';
import { Badge } from '../components/ui.jsx';
import { useSync } from '../hooks/useSync.js';
import { fetchVideos } from '../lib/api.js';
import { expectedPosition } from '../lib/format.js';

export function ControllerPage() {
  const { socket, connected, playback } = useSync('controller', 'controller');
  const [videos, setVideos] = useState([]);
  const [dashboard, setDashboard] = useState({ clients: [], driftThresholdMs: 300 });
  const [, setTick] = useState(0);

  useEffect(() => {
    fetchVideos().then(setVideos).catch(console.error);
  }, []);

  useEffect(() => {
    socket.on('controller:clients', setDashboard);
    return () => socket.off('controller:clients', setDashboard);
  }, [socket]);

  // Re-render while playing so the seek bar advances. The position itself is
  // always recalculated from the server's last message, never counted up here,
  // so a late tick cannot make it wrong.
  useEffect(() => {
    if (!playback?.isPlaying) return undefined;

    const interval = setInterval(() => setTick((tick) => tick + 1), 200);
    return () => clearInterval(interval);
  }, [playback?.isPlaying]);

  // Commands are fire-and-forget: we never update our own view optimistically,
  // we wait for the server to tell us what the new state is.
  const sendCommand = useCallback(
    (event, payload) => socket.emit(event, payload),
    [socket],
  );

  return (
    <main className="mx-auto max-w-6xl space-y-4 p-4">
      <header className="flex items-center justify-between">
        <div>
          <Link to="/" className="text-xs text-slate-500 hover:text-slate-300">
            ← Home
          </Link>
          <h1 className="text-lg font-semibold">Controller</h1>
        </div>
        <Badge status={connected ? 'connected' : 'disconnected'} />
      </header>

      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-4">
          <PlaybackControls
            playback={playback}
            positionMs={expectedPosition(playback)}
            onCommand={sendCommand}
            disabled={!connected || !playback}
          />
          <ClientTable
            clients={dashboard.clients}
            driftThresholdMs={dashboard.driftThresholdMs}
          />
        </div>

        <VideoList
          videos={videos}
          selectedId={playback?.video?.id}
          onSelect={(videoId) => sendCommand('control:select', { videoId })}
        />
      </div>
    </main>
  );
}
