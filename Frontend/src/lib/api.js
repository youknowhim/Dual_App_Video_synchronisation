/**
 * Where the app talks to the backend. One env variable (VITE_SERVER_URL in
 * Frontend/.env) drives both modes, but it is applied differently:
 *
 *   - Development: stay on the page's own origin ('') and let the Vite proxy
 *     forward to the backend. Going direct would break displays opened from
 *     other devices on the LAN — "localhost:4000" baked into the bundle means
 *     *that device's* localhost, which has no server on it.
 *   - Production build: no proxy exists, so call the deployed backend directly.
 */
export const SERVER_URL = import.meta.env.DEV ? '' : import.meta.env.VITE_SERVER_URL || '';

export async function fetchVideos() {
  const response = await fetch(`${SERVER_URL}/api/videos`);
  if (!response.ok) throw new Error('Could not load videos');
  return response.json();
}
