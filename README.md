# Dual-App Video Sync

Real-time video synchronisation across multiple screens. One **Controller** drives every connected
**Display**; a Socket.IO server holds the authoritative playback state, measures how far each
display has drifted, and corrects the ones that stray.

```
   Controller  ──commands──>  Server  ──state──>  Displays
                            (authority)  <─reports──
```

Displays never talk to each other. Every message goes through the server.

---

## Running it

Requires Node 18+.

```bash
npm run setup    # installs both Server/ and Frontend/
npm run dev      # server on :4000, web app on :5173
```

| Page       | URL                                    |
| ---------- | -------------------------------------- |
| Controller | `http://localhost:5173/controller`     |
| Display    | `http://localhost:5173/display`        |
| Named      | `http://localhost:5173/display/lobby-left` |

Each page registers as its own client, so open the display page more than once.

### Use separate windows, not tabs

**Open the controller and each display in its own window, arranged side by side.** Tabs will work,
but a browser only ever considers one tab per window visible, and it throttles the hidden ones —
their drift readings will be seconds out and meaningless (see [Background tabs](#background-tabs)).
A window that is merely unfocused but still on screen is *not* hidden, so side-by-side windows all
report real measurements at the same time.

The controller warns you when any display is in a background tab.

For a demo where every display must stay accurate regardless of window arrangement, launch Chrome
with throttling disabled:

```bash
chrome --disable-background-timer-throttling --disable-backgrounding-occluded-windows --disable-renderer-backgrounding
```

---

## Local setup, step by step

**1. Prerequisites** — Node 18 or newer and npm (comes with Node). Check:

```bash
node -v    # v18.x or higher
npm -v
```

**2. Get the code:**

```bash
git clone <repo-url>
cd Dual_App_Video_synchronisation
```

**3. Install and start both halves** — two terminals (or one split terminal):

```bash
# Terminal 1 — backend
cd Server
npm i
npm run dev
# → Server running on http://localhost:4000

# Terminal 2 — frontend
cd Frontend
npm i
npm run dev
# → ➜  Local: http://localhost:5173/
```

Keep both terminals open — each one closes its half of the app. (Alternative: from the repository
root, `npm run setup` once, then a single `npm run dev` starts both together.)

**4. Open the three windows** (windows, not tabs — see above):

- `http://localhost:5173/controller`
- `http://localhost:5173/display/tv-1`
- `http://localhost:5173/display/tv-2`

**5. Verify it works** — on the controller you should see both displays listed as *connected*.
Press **Play**: both videos start together, drift sits in the green (±150 ms or so), and the state
column shows *playing*. Drag the seek bar or use the time dropdown: both displays jump to the same
frame.

**6. (Optional) prove drift correction fires** — displays rarely drift past 300 ms on their own, so
force it: on a display window press `F12` → Console and run:

```js
document.querySelector('video').currentTime -= 2
```

Watch the controller: drift jumps to about −2000 ms, a correction fires within ~500 ms, and the
Corrections counter for that display increments.

### Troubleshooting

| Symptom | Cause and fix |
| ------- | ------------- |
| `[proxy] backend not up yet on http://localhost:4000` at startup | Vite booted faster than the backend. Harmless — the client retries and connects a second later. |
| `Port 5173 is in use` | Another dev server is running. Vite picks the next port (5174) — use the URL it prints, or close the other process. |
| `Port 4000 is already in use — another copy of this server is running` | Two `npm run dev` sessions are fighting. Close the other terminal, or free the port with `npx kill-port 4000`, then start again. |
| Page loads but looks stale after a code change | Hard refresh: `Ctrl+Shift+R`. |
| Everything says *disconnected* | The backend isn't running. Check the terminal running `npm run dev` is still open; restart it if not. |
| Both displays stuck on *loading* forever | The sample videos stream from public CDNs, so the machine needs internet. Offline? Drop `.mp4` files into `Server/public/videos/` and point the catalog at them (next section). |
| A display shows "This video failed to load" with a URL | That remote host is down or blocking. Swap the URL in `Server/src/videos.js` or serve the file locally. |
| Large drift on a display you aren't looking at | Background-tab throttling, not a bug — see [Background tabs](#background-tabs). Arrange windows side by side. |

---

### Adding your own videos

The catalog is a plain array in `Server/src/videos.js`. To use local files, drop `.mp4` files into
`Server/public/videos/` and add an entry pointing at `/videos/yourfile.mp4` — Express serves that
folder and handles range requests, so seeking works the same as for the remote videos.

`durationMs` must be accurate, because the server clamps seeks against it. Read it with
`ffprobe -v error -show_entries format=duration -of csv=p=0 file.mp4` rather than estimating.

A remote URL needs to satisfy three things: it responds, it supports **HTTP range requests**
(without which the browser cannot seek at all), and it streams faster than real time.

## Architecture

A React frontend (Vite) with a separate Express + Socket.IO backend.

```
Server/
  server.js            express + socket.io setup, GET /api/videos
  src/videos.js        the 5 predefined videos
  src/playbackState.js authoritative state  ← the core idea
  src/clients.js       connected displays and their latest reports
  src/sync.js          drift measurement + correction rules
  src/socket.js        all socket event wiring

Frontend/src/
  hooks/useSync.js          connection + authoritative state (both apps)
  hooks/useDisplayPlayer.js drives the <video> element      (display logic)
  pages/                    Home · Controller · Display
  components/               VideoList, PlaybackControls, ClientTable, DebugPanel
  lib/format.js             position maths + formatting
```

Playback logic lives in the two hooks; components only render what they are given.

I chose a separate backend over a single Next.js app because the interesting state here is a
long-lived socket session, not request/response. Next.js would have added a build system and
server/client boundary rules without helping the actual problem. The trade-off is two processes to
run in development, which the root `npm run dev` script handles.

---

## How the expected position is calculated

**The server never stores a position that ticks.** It stores where playback was and when that was
true:

```js
{ video, isPlaying, positionMs, updatedAt, version }
```

The expected position is then worked out on demand:

```js
expected = isPlaying
  ? positionMs + (Date.now() - updatedAt)   // advances while playing
  : positionMs;                             // fixed while paused
```

A ticking counter would fall behind whenever a timer fired late or the event loop was busy, and that
error would never come back. A calculated value is exact every time we ask for it.

This also means **play, pause, seek and restart are all the same operation** — record a position and
the moment it was true — which is why each is one line in `playbackState.js`. And a display joining
ten minutes late needs no special handling: it asks the same question and gets the same answer.

`version` increments on every change. Displays echo it back with their reports, which lets the
server distinguish "this display has drifted" from "this display hasn't received the last command
yet".

### Clocks

Displays never compare their clock to the server's. The server sends the position *as of the moment
it sent the message*, and the display counts forward from when it **received** it:

```js
expected = positionMs + (Date.now() - receivedAt)
```

Both terms come from the same machine's clock, so the two clocks never have to agree. The cost is
one network hop of accuracy (a few milliseconds locally), which is small against a 300 ms threshold.
An NTP-style clock handshake would remove it, and it was not worth the complexity here.

---

## How drift is calculated

Each display reports its position every 500 ms. On arrival:

```js
drift = reportedPosition − expectedPosition
```

Positive means the display is ahead of the server, negative means behind.

Drift is measured twice, deliberately: the display computes it locally for its own debug panel, and
the server computes it independently when the report arrives. The two read a few milliseconds apart
— the report's transit time, plus the fact that the two panels refresh on different ticks. That
small disagreement is a feature, not a bug: two independent vantage points agreeing to within a few
ms is the cheapest possible check that the measurement pipeline is honest. The number that drives
corrections is always the server's.

**Drift is measured the moment the report arrives, not later.** A report says where the display was
when it sampled itself, so it has to be compared against the expected position at that same instant.
Comparing a stored report against "now" adds a false drift equal to the report's age.

> I hit this while testing an earlier version. Every display showed a sawtooth drift between
> −200 ms and −550 ms, averaging about −250 ms — half the 500 ms report interval. The giveaway was
> that a display deliberately running *fast* still reported negative drift, which no real timing
> problem could produce. The cause was the dashboard recomputing drift from stored reports on its
> own timer. Measuring on arrival, as `sync.js` now does, makes the bug structurally impossible.

### Background tabs

Drift appears on displays you are *not looking at*. Switch to that tab and it clears within about a
second. This is browser tab throttling, not a synchronisation failure: hidden tabs have their timers
throttled to roughly 1 Hz and their video decoding deprioritised, so playback slips behind. The
drift is always **negative** — a throttled tab falls behind, it never runs ahead — which is the
quickest way to tell it apart from a real timing problem.

Two things follow from that:

**Hidden displays are not corrected.** They would drift again immediately no matter how often we
seek them, and nobody is watching. Repeatedly seeking a tab that cannot keep up is exactly the
unnecessary seeking the threshold and cooldown exist to prevent. The dashboard shows `background`
instead of `connected`, and the sync status reads *tab in background*, so the drift is explained
rather than alarming.

**Displays resync themselves on becoming visible.** A `visibilitychange` listener re-applies the
current state immediately, instead of waiting for the report-to-correction round trip. That round
trip is the ~1 second lag you would otherwise see when switching to a tab.

Measured: two displays both running 12% fast, one reporting hidden. The visible one was corrected
twice and held within range; the hidden one received zero corrections, and was corrected back into
sync only once it reported visible again.

The wider point is that a browser tab is a poor stand-in for a real display. On dedicated screens —
each its own foreground window — this does not arise. It is worth handling anyway, because the
demo environment *is* a browser.

**Getting real drift from several displays at once.** Visibility is per *window*, not per focus: a
window that is unfocused but still on screen is not hidden. So three tabs in one window can never
all be measured at once, while three windows side by side can. That is the whole difference, and it
is why the run instructions say windows rather than tabs.

### Seeks are not instant, and the tests that hid it

The last source of flakiness was the most instructive. Seeking into an unbuffered part of a remote
video is not instantaneous — the browser has to download that region first, which can take a second
or more on a busy connection. Meanwhile the session clock keeps advancing. So a display lands on
exactly the frame it was told to seek to… already behind by however long the seek took to settle.
If that settle time exceeds the hard-seek threshold, the server seeks it again, which buffers
again, which lands behind again. Whether the system converged depended on how fast the video host
happened to respond that moment — which read, from the outside, as "works sometimes".

None of the scripted tests caught this, because simulated displays seek in zero time. The failure
mode only exists in the gap between the model and the real element.

The fix is local settle compensation: every programmatic seek is stamped when issued, and on the
element's `seeked` event the display adds the measured settle time to its position — once. That
top-up seek targets data that was buffered moments ago, so it completes in milliseconds, and any
residue falls to the invisible rate nudge. Measured with a simulated 900 ms settle: without
compensation, a controller seek left the display ~800 ms behind and it crawled back over seven
seconds of corrections; with it, the display landed 2 ms off with zero follow-up corrections.

### Why events alone are not enough

The hardest problem to pin down was displays that started *sometimes*. Same code, same video, same
click — occasionally one screen simply would not begin playing, and there was no pattern to it.

The cause is that `video.play()` can fail, and does so unpredictably. The browser can refuse it, and
a seek landing at the same moment aborts it. The original code treated playback as purely
event-driven: apply the state when a state message arrives, and never revisit it. So whether a
display started came down to whether one call happened to succeed. Nothing was scheduled to try
again.

Displays now **reconcile on every report tick**. Twice a second, each display compares its own
play/pause state against the server's and fixes any difference. Events still drive the immediate
response — that is what makes it feel instant — but the timer guarantees convergence no matter which
events were missed, refused or aborted.

This is the difference between "react to what happened" and "make the world match the target", and
only the second one is reliable when the operations can fail. It also works in a background tab,
where the server deliberately leaves drift alone.

Measured: three displays driven through 20 play/restart/seek cycles, one of them refusing 80% of
`play()` calls. Before: displays intermittently stuck. After: 20/20 cycles converged, with **zero**
server corrections needed — the displays fixed themselves before the server had to intervene.

### A display stuck paused

The worst failure found in testing: after a Restart, the controller showed *Playing* with the
position climbing, while both displays sat frozen at 0:00 reporting *paused*, drift growing past two
seconds and never recovering. Three separate defects lined up to produce it.

**The session never ended.** Nothing marked playback finished when it ran past the end of the video,
so after a 10 second clip the server claimed to be playing at 0:10 of 0:10 indefinitely while every
display reported itself paused at the end. Restarting from that inconsistent state is what exposed
the rest. `settleIfEnded` now pauses the session at the final frame.

**Corrections only moved the playhead.** The correction handler read `positionMs` from the payload
and ignored `isPlaying`, which the server was already sending. A display that failed to start would
be seeked to the right position repeatedly and never told to play — corrected forever, never fixed.

**A stuck display looks perfectly in sync at first.** `video.play()` can be refused, and the
rejection was swallowed with an empty `catch`. At the instant a display freezes its drift is zero,
so a threshold on drift cannot detect it; the drift only appears a second later, by which point
there is a frozen screen on the wall. The server now compares *states* rather than positions: a
display reporting `paused` while the session is playing is stuck, and is corrected immediately.

The general lesson is that a drift threshold detects displays that are *slightly* wrong, and is
blind to displays that are *completely* wrong. Those need a different check.

### A second bug, and what it changed

The displays showed drift that grew exactly in step with elapsed playback time — after 8 seconds of
playback, roughly −8000 ms of drift. That ratio is the tell: drift tracking elapsed time perfectly
means the reported position is not moving at all while the expected position advances normally. So
the problem was not timing, it was that the video never started.

The cause was mundane: the sample videos were hosted on a Google bucket that now returns **403
Forbidden**. But the *interesting* part is that a dead video URL and a genuine synchronisation
failure produced identical-looking symptoms on the dashboard.

So displays now distinguish `error` from `loading` (`video.error` is checked first in `readState`),
show the failed URL on screen, and report `error` upstream — where the server declines to correct
them, because seeking a display that cannot load its video is pure noise. A failure that cannot
explain itself costs far more debugging time than one that can.

The replacement URLs all support HTTP range requests, and their durations were read from each file's
MP4 `mvhd` metadata rather than estimated — the server clamps seeks against `durationMs`, so a
guessed value would quietly break the end of the seek bar.

---

## Correction strategy

When a display needs correcting, the server sends it a `playback:sync` event saying exactly what to
do — where to be, whether it should be playing, and how to get there. The display does no
calculation of its own; it follows instructions.

There are two ways to get there, chosen by how far off the display is:

| Drift            | Action                 | Why                                                    |
| ---------------- | ---------------------- | ------------------------------------------------------ |
| ≤ 300 ms         | nothing                | Correcting costs more than the error.                  |
| 300 ms – 1000 ms | **adjust speed**       | Play at 0.9× or 1.1× for exactly `drift / 0.1` ms, then return to 1×. Recovers the drift and ends the moment it is gone. A 10% shift is below what a viewer notices, so the correction is invisible. |
| > 1000 ms        | **hard seek**          | Too far to close by speed without running off-speed for many seconds. A visible jump is the lesser evil. |

The timing of the nudge is what makes it work: running 10% fast for `drift / 0.1` milliseconds
recovers exactly `drift` milliseconds, so the speed change is self-terminating rather than needing a
second message to stop it.

Rules that decide whether to correct at all, in order:

| Rule                     | Reasoning                                                              |
| ------------------------ | ---------------------------------------------------------------------- |
| Skip if `loading`/`seeking` | The reported position is not meaningful yet; correcting fights the browser. |
| Skip if `error`            | The video failed to load; seeking it achieves nothing.               |
| Skip if the tab is hidden  | Throttled by the browser, and nobody is watching. See "Background tabs". |
| Skip if behind on `version` | The display hasn't applied the last command — that is a command in flight, not drift. |
| Skip if corrected < 2 s ago | Cooldown, see below.                                                |
| **Correct if paused while the session plays** | Not drift — stuck. Caught by comparing states, because drift is zero at the moment it freezes. |
| Skip if \|drift\| ≤ 300 ms  | Below this, correcting is more disruptive than the error.           |

**Why 300 ms.** A seek is visible: the picture jumps and may re-buffer. Lip-sync research puts the
noticeable threshold around 150–200 ms, so 300 ms is deliberately loose — it favours stability over
precision, which suits adjacent screens showing the same content. It would be too loose for
synchronised audio.

**Why a 2 s cooldown.** A seek is not instantaneous. The video element keeps reporting its old
position while it settles, so a second correction issued during that window is based on a stale
reading and overshoots — which produces another correction, and so on. The cooldown is the single
most important guard here; without it, one drifting display turns into a seek loop.

There is a matching rule on the display: it ignores any reposition smaller than 150 ms. This is what
makes Play and Pause silent — on Play the video is already on the right frame, so no seek happens at
all. Only a real reposition moves the playhead.

**Measured:** two displays running 10% fast and 10% slow, over 12 seconds — 3 corrections each,
every one snapping the display from ~320 ms back to under 40 ms. At realistic error (±2%), no
corrections fire at all.

---

## Why no database

Nothing here outlives the process, and nothing needs to.

- The video list is read-only reference data — five records that never change.
- Playback state is meaningless after a restart: every display has disconnected too, so starting
  fresh is the correct behaviour, not a loss.
- Client state is connection state. It is born with a socket and dies with it.
- Drift is evaluated on every report from every display; a disk write on that path would buy
  durability for data with a 500 ms useful life.

A database becomes worthwhile only alongside running more than one server instance (see below).

## Why the server is the source of truth

With several displays and one controller, something has to define "now".

If the **controller** were authoritative, its own scheduling delays and network path would become
everyone's timing, and closing that tab would strand every display. If a **display** were
authoritative, the others would inherit one arbitrary screen's quirks. **Peer-to-peer** turns one
clock relationship into N² and has no tie-breaker when peers disagree.

One authority gives a single clock to agree with and an unambiguous answer to "who is right?". The
controller is just another client: it sends intents and renders what comes back, with no privileged
view of playback. That is what keeps its dashboard honest — it shows what the displays are actually
doing, not what it hoped they would do. The drift figures it displays are the server's own numbers,
the same ones the correction logic acted on.

---

## Trade-offs

- **Speed adjustment is capped at ±10% and 1 second of drift.** A larger gap would mean running
  off-speed for many seconds, where the pitch shift becomes audible and a slow display never catches
  up. Past that, a visible jump is the honest choice.
- **No clock synchronisation.** Costs one network hop of accuracy; saves a whole subsystem. See
  "Clocks" above.
- **Fixed 500 ms reporting.** Faster reporting would detect drift sooner at proportionally more
  traffic, for an error that takes seconds to build.
- **Displays are muted.** Browsers block unattended playback with audio; muted autoplay is allowed.
  For a sync demo audio isn't the point, and muting means a display never silently fails to start.
- **Videos are external URLs by default.** Keeps the repo small and the setup to one
  `npm install`, at the cost of depending on hosts I don't control — which is exactly what broke
  once already. Every URL was checked for range-request support and streaming speed, and dropping
  `.mp4` files into `Server/public/videos` removes the dependency entirely (see
  [Adding your own videos](#adding-your-own-videos)).
- **Backgrounded tabs are labelled, not fixed.** A hidden tab cannot be kept in sync by seeking it,
  so it is marked `background` on the dashboard and left alone until it becomes visible. See
  "Background tabs" above.
- **No tests.** Verified with scripted socket clients driving play/pause/seek/restart and simulated
  drift (which caught the bug above). `playbackState.js` and `sync.js` are pure functions over
  plain data and are where unit tests would start.

## What I'd do next

1. **Tests** — unit tests for the position maths and correction rules; an integration test driving
   fake displays through a command sequence.
2. **Wait-for-ready before playing** — have displays report `canplaythrough` and hold Play until all
   are buffered, so a slow display doesn't start behind and get corrected into place.
3. **Drift history** — a sparkline per display would separate a screen steadily slipping from one
   jittering around zero. Right now only the latest value is shown.
4. **Multiple sessions** — socket rooms so one server can drive several independent installations.
5. **Horizontal scale** — a Redis adapter for Socket.IO plus shared state; this is where a datastore
   starts to earn its place.
6. **Authentication** — anyone who can reach the server can register as a controller.

---

## Deployment

The backend address lives in one place: `VITE_SERVER_URL` in **`Frontend/.env`**. It is applied
differently per mode, on purpose:

- **Development** — the Vite proxy reads it as its target; the browser itself stays on the page's
  own origin. That keeps everything same-origin (no CORS) and keeps displays opened from other LAN
  devices working — a direct URL baked into the bundle would mean *that device's* localhost.
- **Production build** — there is no proxy, so the app calls the URL directly. Point it at the
  deployed backend before running `npm run build`.

### Render (backend) + Vercel (frontend), step by step

**Backend on Render** — New Web Service → connect the repo:

| Setting | Value |
| ------- | ----- |
| Root Directory | `Server` |
| Build Command | `npm install` |
| Start Command | `npm start` |
| Environment variable | `CORS_ORIGIN` = your Vercel URL, e.g. `https://your-app.vercel.app` |

Render injects `PORT` automatically and `server.js` reads it. When it's live, verify it directly:
`https://your-app.onrender.com/api/videos` must return the video JSON.

**Frontend on Vercel** — New Project → connect the repo:

| Setting | Value |
| ------- | ----- |
| Root Directory | `Frontend` |
| Framework preset | Vite |
| Environment variable | `VITE_SERVER_URL` = `https://your-app.onrender.com` |

`Frontend/vercel.json` (in the repo) rewrites every path to `index.html`, so `/controller` and
`/display/tv-1` work on refresh and as direct links.

**The two classic "disconnected in production" mistakes:**

1. **`VITE_SERVER_URL` not set on Vercel.** The committed `.env` says `localhost:4000`, and in a
   visitor's browser localhost means *their* machine. Vite bakes env vars in at **build time**, so
   after adding the variable you must **redeploy** — changing it alone does nothing. Check with
   DevTools → Network → filter `socket`: the requests must go to your Render URL.
2. **`http://` instead of `https://`.** The Vercel page is https; browsers silently block plain-http
   requests from it (mixed content). Both URLs must be https, with no trailing slash.

Also note: on Render's free tier the server sleeps after ~15 minutes idle. The first visitor waits
up to a minute while it cold-starts, and every display reconnects on its own once it's up — that is
the `disconnected → connected` flicker, not a bug.

## Socket events

| Event                | Direction           | Purpose                                  |
| -------------------- | ------------------- | ---------------------------------------- |
| `register`           | client → server     | Declare role (`controller` / `display`) and client id |
| `control:select`     | controller → server | Choose a video                           |
| `control:play` / `control:pause` / `control:restart` | controller → server | Transport |
| `control:seek`       | controller → server | Jump to a position                       |
| `playback:state`     | server → all        | Authoritative state, sent on every change |
| `display:report`     | display → server    | Position + state, every 500 ms           |
| `playback:sync`      | server → one display| Correction: target position + mode (hard seek or rate nudge) |
| `controller:clients` | server → controllers| Display list with drift, twice a second  |
