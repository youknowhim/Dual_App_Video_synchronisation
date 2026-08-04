import { useEffect, useRef, useState } from 'react';

import { expectedPosition } from '../lib/format.js';

const REPORT_INTERVAL_MS = 500;

/** Must match NUDGE_RATE on the server. */
const NUDGE_RATE = 0.1;

/**
 * Only move the playhead for errors larger than this.
 *
 * This is what makes Play and Pause silent: on Play the video is already on the
 * right frame, so no seek happens. Only a real reposition — Seek, Restart, a
 * late join, or a correction — moves it.
 */
const SEEK_TOLERANCE_MS = 150;

/**
 * Drives one <video> element from the server's state, and reports back.
 * All the display's playback logic lives here; the page just renders.
 */
export function useDisplayPlayer(socket, playback, connected) {
  const videoRef = useRef(null);
  const rateTimerRef = useRef(null);
  // The programmatic seek currently in flight: { targetMs, at }. Used by the
  // `seeked` handler to compensate for how long the seek took to settle.
  const pendingSeekRef = useRef(null);
  const [status, setStatus] = useState({ positionMs: 0, state: 'loading', driftMs: null });
  const [corrections, setCorrections] = useState(0);

  // Match the video to the server state whenever it changes.
  useEffect(() => {
    applyState(videoRef.current, playback, pendingSeekRef);
  }, [playback]);

  // Browsers throttle timers and deprioritise video decoding in hidden tabs, so
  // a backgrounded display slips behind. Rather than wait for the server to
  // notice and correct it — a full report-and-correction round trip — resync the
  // moment the tab becomes visible again. `expectedPosition` counts forward from
  // when the last state arrived, so it stays correct however long we were away.
  useEffect(() => {
    const onVisibilityChange = () => {
      if (!document.hidden) applyState(videoRef.current, playback, pendingSeekRef);
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [playback]);

  // Corrections say exactly what to do, so there is no calculation here.
  useEffect(() => {
    const onSync = ({ mode, positionMs, isPlaying, driftMs }) => {
      const video = videoRef.current;
      if (!video) return;

      if (mode === 'rate') {
        nudgeSpeed(video, driftMs, rateTimerRef);
      } else {
        resetSpeed(video, rateTimerRef);
        seekTo(video, positionMs, isPlaying, pendingSeekRef);
      }

      // A correction restores playing state as well as position. Without this a
      // display that failed to start stays frozen: it gets seeked to the right
      // place over and over and never actually plays.
      if (isPlaying && video.paused) video.play().catch(() => {});
      if (!isPlaying && !video.paused) video.pause();

      setCorrections((count) => count + 1);
    };

    socket.on('playback:sync', onSync);
    return () => socket.off('playback:sync', onSync);
  }, [socket]);

  // Never leave a display running at an adjusted speed after unmount.
  useEffect(() => () => clearTimeout(rateTimerRef.current), []);

  // Report position and state every 500ms, and update the on-screen debug info
  // from the same reading so the two always agree.
  useEffect(() => {
    if (!connected || !playback) return undefined;

    const report = () => {
      const video = videoRef.current;
      if (!video) return;

      // Re-check play/pause on every tick, not only when an event arrives.
      //
      // Events are not reliable enough to be the only trigger: `play()` can be
      // refused by the browser or aborted by a seek that lands at the same
      // moment, and the rejection leaves the display paused with nothing
      // scheduled to try again. That is what made starting a display
      // intermittent — it depended on whether one call happened to succeed.
      //
      // Reconciling on a timer converges regardless of which events were missed
      // or refused, and it works in a background tab, where the server
      // deliberately leaves drift alone.
      reconcilePlayState(video, playback);

      const positionMs = Math.round(video.currentTime * 1000);
      const state = readState(video);

      setStatus({ positionMs, state, driftMs: Math.round(positionMs - expectedPosition(playback)) });
      socket.emit('display:report', {
        positionMs,
        state,
        version: playback.version,
        // Tells the server this display is not actually on screen, so it can
        // explain the drift instead of fighting it.
        isHidden: document.hidden,
      });
    };

    report();
    const interval = setInterval(report, REPORT_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [socket, connected, playback]);

  return {
    videoRef,
    status,
    corrections,
    onLoadedMetadata: () => applyState(videoRef.current, playback, pendingSeekRef),
    onSeeked: () => compensateSeekSettle(videoRef.current, pendingSeekRef),
  };
}

/**
 * All programmatic seeks go through here so the settle compensation below
 * knows a seek is in flight and what it was aiming for.
 */
function seekTo(video, targetMs, isPlaying, pendingSeekRef) {
  pendingSeekRef.current = isPlaying ? { targetMs, at: Date.now() } : null;
  video.currentTime = targetMs / 1000;
}

/**
 * Runs on the video's `seeked` event: tops the position up by however long the
 * seek took to complete.
 *
 * This is the fix for the seek-settle loop, and it is the piece a fast test
 * environment hides. Seeking into an unbuffered part of a remote video is not
 * instant — the browser has to download that region first, which can take a
 * second or more on a busy connection. Meanwhile the session clock keeps
 * moving, so a display lands on exactly the frame it was told... already behind
 * by the settle time. If that is more than the hard-seek threshold, the server
 * seeks it again, which buffers again, which lands behind again — a loop whose
 * appearance depends entirely on how fast the video host happens to respond.
 *
 * Measuring the settle locally and adding it once breaks the loop: the top-up
 * seek targets data that was just buffered, so it completes in milliseconds,
 * and any residue is small enough for the invisible rate nudge to absorb.
 * One-shot by design (the pending marker is cleared first), so it can never
 * loop itself.
 */
function compensateSeekSettle(video, pendingSeekRef) {
  const pending = pendingSeekRef.current;
  pendingSeekRef.current = null;
  if (!video || !pending) return;

  const settleMs = Date.now() - pending.at;
  if (settleMs > SEEK_TOLERANCE_MS) {
    video.currentTime = (pending.targetMs + settleMs) / 1000;
  }
}

/**
 * Brings the element's play/pause state in line with the server's, and nothing
 * else. Position is left to the drift correction, so this can run every tick
 * without fighting it.
 */
function reconcilePlayState(video, playback) {
  if (!playback || video.readyState < 2) return;

  if (playback.isPlaying) {
    // An ended video is left alone: the server settles the session to paused
    // within one tick, and forcing playback here would fight that.
    if (video.paused && !video.ended) video.play().catch(() => {});
  } else if (!video.paused) {
    video.pause();
  }
}

function applyState(video, playback, pendingSeekRef) {
  // Seeking before the video has metadata is ignored by the browser, so we
  // re-apply from onLoadedMetadata once it is ready.
  if (!video || !playback || video.readyState < 1) return;

  const targetMs = expectedPosition(playback);
  if (Math.abs(video.currentTime * 1000 - targetMs) > SEEK_TOLERANCE_MS) {
    seekTo(video, targetMs, playback.isPlaying, pendingSeekRef);
  }

  if (playback.isPlaying && video.paused) video.play().catch(() => {});
  if (!playback.isPlaying && !video.paused) video.pause();
}

/**
 * Absorbs drift by playing slightly faster or slower instead of jumping.
 *
 * Running 10% off for `drift / 0.1` milliseconds recovers exactly the drift, so
 * the speed change is timed to end the moment the display is back in sync. A
 * 10% shift is below what a viewer notices, which is the entire point: the
 * correction happens without anyone seeing a jump.
 */
function nudgeSpeed(video, driftMs, timerRef) {
  // Ahead of the server means slow down; behind means speed up.
  video.playbackRate = driftMs > 0 ? 1 - NUDGE_RATE : 1 + NUDGE_RATE;

  clearTimeout(timerRef.current);
  timerRef.current = setTimeout(() => {
    video.playbackRate = 1;
  }, Math.abs(driftMs) / NUDGE_RATE);
}

function resetSpeed(video, timerRef) {
  clearTimeout(timerRef.current);
  video.playbackRate = 1;
}

function readState(video) {
  // Checked first: a video that failed to load looks identical to one that is
  // still loading, except it will never recover. Without this the display sits
  // at position 0 reporting drift equal to however long the video has been
  // playing elsewhere, which looks like a sync bug rather than a dead URL.
  if (video.error) return 'error';
  if (video.seeking) return 'seeking';
  if (video.readyState < 3) return 'loading';
  // Checked before `paused`, because an ended video is also paused — but it is
  // finished, not stopped, and the two should not read the same on a dashboard.
  if (video.ended) return 'ended';
  if (video.paused) return 'paused';
  return 'playing';
}
