import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { DebugPanel } from '../components/display/DebugPanel.jsx';
import { Badge } from '../components/ui.jsx';
import { useDisplayPlayer } from '../hooks/useDisplayPlayer.js';
import { useSync } from '../hooks/useSync.js';
import { expectedPosition } from '../lib/format.js';

/** One screen. Open several tabs, or use /display/lobby-left to name one. */
export function DisplayPage() {
  const { id } = useParams();
  // Without an id in the URL, generate one per tab so each tab is its own
  // client. useState's initializer runs once, so the id is stable for this tab.
  const [generatedId] = useState(() => `display-${Math.random().toString(36).slice(2, 7)}`);
  const clientId = id || generatedId;

  const { socket, connected, playback } = useSync('display', clientId);
  const { videoRef, status, corrections, onLoadedMetadata, onSeeked } = useDisplayPlayer(
    socket,
    playback,
    connected,
  );

  return (
    <main className="mx-auto max-w-4xl space-y-4 p-4">
      <header className="flex items-center justify-between">
        <div>
          <Link to="/" className="text-xs text-slate-500 hover:text-slate-300">
            ← Home
          </Link>
          <h1 className="text-lg font-semibold">
            Display <span className="font-mono text-blue-400">{clientId}</span>
          </h1>
        </div>
        <Badge status={connected ? 'connected' : 'disconnected'} />
      </header>

      <div className="relative aspect-video overflow-hidden rounded-lg border border-slate-700 bg-black">
        {playback?.video ? (
          <video
            ref={videoRef}
            src={playback.video.url}
            onLoadedMetadata={onLoadedMetadata}
            onSeeked={onSeeked}
            muted
            playsInline
            preload="auto"
            // No `controls` attribute, and clicks pass through: the controller
            // is the only way to change playback.
            className="pointer-events-none h-full w-full object-contain"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-slate-500">
            Waiting for the controller…
          </div>
        )}

        {/* Say so loudly. A video that cannot load otherwise just sits at 0:00
            and reads as a sync problem instead of a broken URL. */}
        {status.state === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 p-4 text-center">
            <p className="font-medium text-red-400">This video failed to load</p>
            <p className="mt-1 max-w-md break-all text-xs text-slate-400">
              {playback?.video?.url}
            </p>
          </div>
        )}
      </div>

      <DebugPanel
        clientId={clientId}
        connected={connected}
        status={status}
        expectedPositionMs={expectedPosition(playback)}
        corrections={corrections}
      />
    </main>
  );
}
