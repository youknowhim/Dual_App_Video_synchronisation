import { Link } from 'react-router-dom';

export function HomePage() {
  return (
    <main className="mx-auto max-w-lg p-8">
      <h1 className="text-2xl font-semibold">Video Sync</h1>
      <p className="mt-2 text-sm text-slate-400">
        One controller drives every display. The server holds the authoritative playback state.
      </p>

      <div className="mt-6 space-y-3">
        <Link
          to="/controller"
          className="block rounded-lg border border-slate-700 p-4 hover:border-blue-500"
        >
          <span className="font-medium">Controller</span>
          <span className="mt-1 block text-sm text-slate-400">
            Pick a video, control playback, and watch drift across all displays.
          </span>
        </Link>

        <Link
          to="/display"
          className="block rounded-lg border border-slate-700 p-4 hover:border-blue-500"
        >
          <span className="font-medium">Display</span>
          <span className="mt-1 block text-sm text-slate-400">
            Open one per screen. Use /display/lobby-left to give it a name.
          </span>
        </Link>
      </div>
    </main>
  );
}
