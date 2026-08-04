import { driftColor, formatDrift, formatTime } from '../../lib/format.js';
import { Badge, Card } from '../ui.jsx';

/**
 * Every connected display and its latest reported status.
 * All figures come from the server, so the dashboard shows the same numbers the
 * correction logic acted on.
 */
export function ClientTable({ clients, driftThresholdMs }) {
  const hiddenCount = clients.filter((client) => client.isHidden).length;

  return (
    <Card
      title="Connected displays"
      action={<span className="text-sm text-slate-400">{clients.length} connected</span>}
      className="min-h-0 min-w-0 flex-1"
      bodyClassName="flex min-h-0 min-w-0 flex-1 flex-col p-4"
    >
      {/* Drift from a throttled tab is not a real measurement, so say so rather
          than letting the operator draw the wrong conclusion from the number. */}
      {hiddenCount > 0 && (
        <p className="mb-3 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          {hiddenCount} display{hiddenCount > 1 ? 's are' : ' is'} in a background tab. Browsers
          throttle hidden tabs, so the drift shown is not representative and{' '}
          {hiddenCount > 1 ? 'they are' : 'it is'} not being corrected. For real measurements, open
          each display in its own window and arrange them side by side so all stay visible.
        </p>
      )}
      {clients.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">
          No displays yet — open <span className="font-mono text-blue-400">/display</span> in
          another tab.
        </p>
      ) : (
        // One scroll container for both axes, so the sticky header works —
        // sticky positions against the nearest scrolling ancestor.
        <div className="min-h-0 flex-1 overflow-auto">
          {/* min-w keeps the 7 columns readable on a phone: the table holds its
              natural width and swipes sideways inside the scroll container,
              instead of crushing every cell into a 360px screen. */}
          <table className="w-full min-w-[42rem] text-left text-sm">
            {/* Sticky so the column names stay visible while the rows scroll. */}
            <thead className="sticky top-0 bg-slate-800 text-xs uppercase text-slate-400">
              <tr>
                <th className="pb-2 pr-4 font-medium">Client ID</th>
                <th className="pb-2 pr-4 font-medium">Connection</th>
                <th className="pb-2 pr-4 font-medium">State</th>
                <th className="pb-2 pr-4 font-medium">Current</th>
                <th className="pb-2 pr-4 font-medium">Expected</th>
                <th className="pb-2 pr-4 font-medium">Drift</th>
                <th className="pb-2 font-medium">Corrections</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700">
              {clients.map((client) => (
                <tr key={client.socketId}>
                  <td className="py-2.5 pr-4 font-mono">{client.clientId}</td>
                  <td className="py-2.5 pr-4">
                    {/* A backgrounded tab is still connected, but the browser
                        throttles it — worth saying, since it explains the drift. */}
                    <Badge
                      status={
                        !client.isReporting ? 'loading' : client.isHidden ? 'background' : 'connected'
                      }
                    />
                  </td>
                  <td className="py-2.5 pr-4">
                    <Badge status={client.state} />
                  </td>
                  <td className="py-2.5 pr-4 font-mono">{formatTime(client.positionMs)}</td>
                  <td className="py-2.5 pr-4 font-mono text-slate-400">
                    {formatTime(client.expectedPositionMs)}
                  </td>
                  <td className="py-2.5 pr-4">
                    <span className={`font-mono ${driftColor(client.driftMs, driftThresholdMs)}`}>
                      {formatDrift(client.driftMs)}
                    </span>
                    <span className="block text-xs text-slate-500">{client.syncStatus}</span>
                  </td>
                  <td className="py-2.5 font-mono text-slate-400">{client.corrections}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
