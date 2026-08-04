import { findVideo, videos } from './videos.js';

/**
 * The authoritative playback state, kept in memory.
 *
 * The one important idea: we never store a position that ticks. We store where
 * playback was (`positionMs`) and when that was true (`updatedAt`), then work
 * out the current position whenever we need it. A ticking counter drifts as
 * timers fire late; a calculated one is exact every time we ask.
 *
 * `version` increments on every change. Displays echo it back in their status
 * reports, which lets the server tell "this display has drifted" apart from
 * "this display has not received the last command yet".
 */
let state = {
  video: videos[0],
  isPlaying: false,
  positionMs: 0,
  updatedAt: Date.now(),
  version: 1,
};

/** Where every display should be right now. */
export function getExpectedPosition() {
  if (!state.isPlaying) return state.positionMs;

  const elapsed = Date.now() - state.updatedAt;
  return Math.min(state.positionMs + elapsed, state.video.durationMs);
}

export function getVersion() {
  return state.version;
}

export function isPlaying() {
  return state.isPlaying;
}

/**
 * Marks the session paused once playback has run past the end of the video.
 *
 * Without this the session stays "playing" forever at the final frame while
 * every display sits at the end reporting itself paused — the two disagree
 * permanently, and a Restart from that state has to fight the inconsistency.
 * Returns true when it actually changed something, so the caller knows to
 * broadcast.
 */
export function settleIfEnded() {
  if (!state.isPlaying) return false;
  if (getExpectedPosition() < state.video.durationMs) return false;

  update(state.video.durationMs, false);
  return true;
}

/** What we send to clients: the video, plus the position as of this instant. */
export function getPlayback() {
  return {
    video: state.video,
    isPlaying: state.isPlaying,
    positionMs: getExpectedPosition(),
    durationMs: state.video.durationMs,
    version: state.version,
    serverTime: Date.now(),
  };
}

// Every command is the same operation: record a position and the moment it was
// true. That is why play, pause, seek and restart are each one line.
function update(positionMs, isPlaying) {
  state = {
    ...state,
    positionMs: Math.max(0, Math.min(positionMs, state.video.durationMs)),
    isPlaying,
    updatedAt: Date.now(),
    version: state.version + 1,
  };
}

export function selectVideo(videoId) {
  const video = findVideo(videoId);
  if (!video) return false;

  state = { video, isPlaying: false, positionMs: 0, updatedAt: Date.now(), version: state.version + 1 };
  return true;
}

export function play() {
  update(getExpectedPosition(), true);
}

export function pause() {
  update(getExpectedPosition(), false);
}

export function seek(positionMs) {
  update(positionMs, state.isPlaying);
}

export function restart() {
  update(0, true);
}
