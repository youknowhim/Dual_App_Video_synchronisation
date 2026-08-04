import { getExpectedPosition, getVersion, isPlaying } from './playbackState.js';

/**
 * Correct only past this much error. Below it, the correction is more
 * disruptive than the drift being fixed.
 */
export const DRIFT_THRESHOLD_MS = 300;

/**
 * Past this, jump. Below it (but above the threshold) the drift is absorbed by
 * briefly changing playback speed instead, which the viewer cannot see.
 */
export const HARD_SEEK_MS = 1000;

/** How much to speed up or slow down when nudging: ±10%. */
export const NUDGE_RATE = 0.1;

/**
 * After correcting a display, leave it alone this long. A seek is not
 * instantaneous: the video element keeps reporting its old position while it
 * settles, so correcting again during that window causes a loop of seeks that
 * each make things worse.
 */
export const CORRECTION_COOLDOWN_MS = 2000;

/**
 * Measures drift for one display and decides whether — and how — to correct it.
 *
 * Called the moment a report arrives, which matters: a report says where the
 * display was when it sampled itself, so it has to be compared against the
 * expected position at that same moment. Comparing a stored report against
 * "now" later on would add a false drift equal to the report's age.
 *
 * Positive drift means the display is ahead of the server, negative behind.
 */
export function checkDrift(client) {
  client.driftMs = Math.round(client.positionMs - getExpectedPosition());

  const skip = (reason) => ({ shouldCorrect: false, reason });

  // Loading or seeking: the reported position is not meaningful yet.
  if (client.state === 'loading' || client.state === 'seeking') return skip('loading');
  if (client.state === 'error') return skip('video failed to load');

  // The display has not applied the newest command yet, so this is a command
  // still in flight, not drift.
  if (client.version < getVersion()) return skip('applying');

  /**
   * A display sitting paused while the session is playing is not drifting, it
   * is stuck — usually because the browser refused a play() call. Drift starts
   * at zero in that state and only grows later, so a threshold on drift cannot
   * see it. Comparing states directly can.
   *
   * This is checked before every remaining rule, and deliberately so:
   *
   *  - Before the hidden-tab rule, because a throttled display drifting
   *    slightly is not worth correcting, but one that is not playing at all
   *    always is — and the operator is usually looking at the controller, which
   *    is exactly when every display is a background tab.
   *  - Before the cooldown, because the cooldown exists to stop repeated seeks
   *    while a seek settles. A display that is not playing is not mid-seek, it
   *    is frozen, and making it wait two seconds to be revived is the wrong
   *    trade.
   *
   * A seek rather than a speed nudge, since changing the speed of a paused
   * video does nothing.
   */
  if (isPlaying() && client.state === 'paused') {
    return correct(client, 'seek', 'resuming display');
  }

  if (client.lastCorrectionAt && Date.now() - client.lastCorrectionAt < CORRECTION_COOLDOWN_MS) {
    return skip('cooldown');
  }

  // A hidden tab has its timers throttled and its video decoding deprioritised,
  // so it drifts no matter how often we correct it — and nobody is watching it
  // anyway. It resyncs itself the moment it becomes visible again.
  if (client.isHidden) return skip('tab in background');

  if (Math.abs(client.driftMs) <= DRIFT_THRESHOLD_MS) return skip('in sync');

  // Small drift is absorbed by playing slightly faster or slower, which is
  // invisible. Only a large gap justifies the visible jump of a seek.
  return Math.abs(client.driftMs) > HARD_SEEK_MS
    ? correct(client, 'seek', 'seeking')
    : correct(client, 'rate', 'adjusting speed');
}

function correct(client, mode, reason) {
  client.lastCorrectionAt = Date.now();
  client.corrections += 1;
  return { shouldCorrect: true, mode, reason };
}
