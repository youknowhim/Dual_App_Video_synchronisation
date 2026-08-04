/**
 * Where playback should be right now, according to the last state we received.
 *
 * The server sends the position as of the moment it sent the message, so we
 * count forward from when we received it. Everything is measured with the local
 * clock, so the two machines' clocks never have to agree.
 */
export function expectedPosition(playback) {
  if (!playback) return 0;
  if (!playback.isPlaying) return playback.positionMs;

  const elapsed = Date.now() - playback.receivedAt;
  return Math.min(playback.positionMs + elapsed, playback.durationMs);
}

/** Milliseconds as m:ss. */
export function formatTime(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '--:--';

  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Signed reading, e.g. "+142 ms". */
export function formatDrift(ms) {
  if (!Number.isFinite(ms)) return '—';
  return `${ms > 0 ? '+' : ''}${ms} ms`;
}

/** Colour for a drift value: green in sync, amber close to the limit, red past it. */
export function driftColor(ms, threshold = 300) {
  if (!Number.isFinite(ms)) return 'text-slate-500';
  if (Math.abs(ms) <= threshold / 2) return 'text-emerald-400';
  if (Math.abs(ms) <= threshold) return 'text-amber-400';
  return 'text-red-400';
}
