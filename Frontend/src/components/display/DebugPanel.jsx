import { driftColor, formatDrift, formatTime } from '../../lib/format.js';
import { Badge, Card } from '../ui.jsx';

/** On-screen diagnostics for a single display. */
export function DebugPanel({ clientId, connected, status, expectedPositionMs, corrections }) {
  return (
    <Card title="Debug info" action={<Badge status={connected ? 'connected' : 'disconnected'} />}>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Item label="Client ID" value={clientId} />
        <Item label="Playback state" value={<Badge status={status.state} />} />
        <Item label="Current position" value={formatTime(status.positionMs)} />
        <Item label="Expected position" value={formatTime(expectedPositionMs)} />
        <Item
          label="Drift"
          value={<span className={driftColor(status.driftMs)}>{formatDrift(status.driftMs)}</span>}
        />
        <Item label="Corrections received" value={corrections} />
      </dl>
    </Card>
  );
}

function Item({ label, value }) {
  return (
    <div>
      <dt className="text-xs uppercase text-slate-400">{label}</dt>
      <dd className="mt-1 font-mono text-sm">{value}</dd>
    </div>
  );
}
