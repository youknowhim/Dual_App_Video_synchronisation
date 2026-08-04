import { formatTime } from '../../lib/format.js';
import { Card } from '../ui.jsx';

export function VideoList({ videos, selectedId, onSelect }) {
  return (
    <Card
      title="Videos"
      className="min-h-0 min-w-0"
      bodyClassName="min-h-0 flex-1 overflow-y-auto p-4"
    >
      <ul className="space-y-2">
        {videos.map((video) => (
          <li key={video.id}>
            <button
              type="button"
              onClick={() => onSelect(video.id)}
              className={`w-full rounded-md border p-3 text-left ${
                video.id === selectedId
                  ? 'border-blue-500 bg-blue-500/10'
                  : 'border-slate-700 hover:bg-slate-700/50'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-sm font-medium">{video.title}</span>
                <span className="shrink-0 font-mono text-xs text-slate-400">
                  {formatTime(video.durationMs)}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">{video.description}</p>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
