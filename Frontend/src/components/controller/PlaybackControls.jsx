import { useState } from 'react';

import { formatTime } from '../../lib/format.js';
import { Badge, Card } from '../ui.jsx';

/**
 * Play / pause / restart, the seek bar, and a jump-to-time dropdown.
 *
 * While dragging, the bar follows the pointer rather than the server, otherwise
 * incoming state updates would fight the user's thumb. The seek command is sent
 * once, on release — sending one per pixel would make every display thrash.
 */
export function PlaybackControls({ playback, positionMs, onCommand, disabled }) {
  const [draggingMs, setDraggingMs] = useState(null);
  // Where the user just seeked to, held until the server confirms. Without
  // this, releasing the thumb snaps it back to the OLD position for the
  // ~100ms round trip, then jumps forward — which reads as "the slider
  // didn't go where I put it". Purely visual: the next broadcast replaces it.
  const [pendingMs, setPendingMs] = useState(null);
  const [selectedMs, setSelectedMs] = useState('');

  // Any new server state (version bump) confirms or supersedes the pending
  // seek. Cleared during render rather than in an effect, so the corrected
  // value paints in the same frame the new state arrives.
  const [seenVersion, setSeenVersion] = useState(playback?.version);
  if (playback?.version !== seenVersion) {
    setSeenVersion(playback?.version);
    setPendingMs(null);
  }

  const isPlaying = playback?.isPlaying;
  const durationMs = playback?.durationMs ?? 0;

  // Priority: what the user is doing > what they just did > what the server says.
  const value = draggingMs ?? pendingMs ?? positionMs;

  const sendSeek = (ms) => {
    onCommand('control:seek', { positionMs: Math.round(ms) });
    setPendingMs(ms);
  };

  const commitDrag = () => {
    if (draggingMs === null) return;
    sendSeek(draggingMs);
    setDraggingMs(null);
  };

  const seekOptions = buildSeekOptions(durationMs);

  return (
    <Card
      title={playback?.video?.title ?? 'Loading…'}
      action={<Badge status={isPlaying ? 'playing' : 'paused'} />}
    >
      <input
        type="range"
        min={0}
        max={durationMs}
        step={100}
        value={value}
        disabled={disabled}
        aria-label="Seek"
        onChange={(event) => setDraggingMs(Number(event.target.value))}
        onPointerUp={commitDrag}
        onKeyUp={commitDrag}
        className="w-full accent-blue-500"
      />

      {/* Same `value` as the thumb, so the two can never disagree. */}
      <div className="mb-4 flex justify-between font-mono text-xs text-slate-400">
        <span>{formatTime(value)}</span>
        <span>{formatTime(durationMs)}</span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onCommand(isPlaying ? 'control:pause' : 'control:play')}
          className="rounded-md bg-blue-600 px-5 py-2 text-sm font-medium hover:bg-blue-500 disabled:opacity-50"
        >
          {isPlaying ? 'Pause' : 'Play'}
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onCommand('control:restart')}
          className="rounded-md bg-slate-700 px-5 py-2 text-sm font-medium hover:bg-slate-600 disabled:opacity-50"
        >
          Restart
        </button>

        <div className="ml-auto flex items-center gap-2">
          <select
            value={selectedMs}
            disabled={disabled}
            aria-label="Choose a time"
            onChange={(event) => setSelectedMs(event.target.value)}
            className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm
              focus:border-blue-500 focus:outline-none disabled:opacity-50"
          >
            <option value="">time…</option>
            {seekOptions.map((ms) => (
              <option key={ms} value={ms}>
                {formatTime(ms)}
              </option>
            ))}
          </select>
          {/* Turns blue once a time is picked — the visual cue that it is the
              next step; grey it stays inert-looking with nothing selected. */}
          <button
            type="button"
            disabled={disabled || selectedMs === ''}
            onClick={() => sendSeek(Number(selectedMs))}
            className={`rounded-md px-4 py-2 text-sm font-medium disabled:opacity-50 ${
              selectedMs !== ''
                ? 'bg-blue-600 hover:bg-blue-500'
                : 'bg-slate-700 hover:bg-slate-600'
            }`}
          >
            Seek
          </button>
        </div>
      </div>
    </Card>
  );
}

/**
 * Timestamps for the dropdown, spaced to give a sensible count for any video:
 * a 10 second clip gets 5s steps, the 10 minute film gets 30s steps.
 */
function buildSeekOptions(durationMs) {
  const step =
    durationMs <= 30_000 ? 5_000
    : durationMs <= 120_000 ? 15_000
    : durationMs <= 600_000 ? 30_000
    : 60_000;

  const options = [];
  for (let ms = step; ms < durationMs; ms += step) options.push(ms);
  return options;
}
