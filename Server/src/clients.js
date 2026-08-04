/**
 * Connected display clients and their latest reported status.
 *
 * Keyed by socket id, because that is what actually identifies a connection —
 * `clientId` is the human-readable label shown on the dashboard.
 */
const clients = new Map();

export function addClient(socketId, clientId) {
  clients.set(socketId, {
    socketId,
    clientId,
    connectedAt: Date.now(),
    positionMs: 0,
    state: 'loading',
    version: 0,
    isHidden: false,
    reportedAt: null,
    driftMs: null,
    lastCorrectionAt: null,
    corrections: 0,
  });
}

export function removeClient(socketId) {
  clients.delete(socketId);
}

export function getClient(socketId) {
  return clients.get(socketId);
}

export function getClients() {
  return [...clients.values()];
}

export function updateReport(socketId, report) {
  const client = clients.get(socketId);
  if (!client) return null;

  client.positionMs = report.positionMs;
  client.state = report.state;
  client.version = report.version;
  client.isHidden = Boolean(report.isHidden);
  client.reportedAt = Date.now();
  return client;
}
