/** Small shared building blocks, kept together because each is a few lines. */

export function Card({ title, action, children }) {
  return (
    <section className="rounded-lg border border-slate-700 bg-slate-800">
      {title && (
        <header className="flex items-center justify-between border-b border-slate-700 px-4 py-3">
          <h2 className="text-sm font-semibold">{title}</h2>
          {action}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

const BADGE_COLORS = {
  playing: 'bg-emerald-500/15 text-emerald-400',
  connected: 'bg-emerald-500/15 text-emerald-400',
  paused: 'bg-slate-600/40 text-slate-300',
  ended: 'bg-slate-600/40 text-slate-300',
  loading: 'bg-blue-500/15 text-blue-400',
  seeking: 'bg-blue-500/15 text-blue-400',
  background: 'bg-amber-500/15 text-amber-400',
  disconnected: 'bg-red-500/15 text-red-400',
  error: 'bg-red-500/15 text-red-400',
};

export function Badge({ status }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-1 text-xs font-medium capitalize ${
        BADGE_COLORS[status] ?? 'bg-slate-600/40 text-slate-300'
      }`}
    >
      {status}
    </span>
  );
}
