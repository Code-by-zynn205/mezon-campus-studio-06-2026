// src/websocket/websocket.service.js
import { WebSocket } from "ws";
import { lotProgressEvent } from "./websocket.events.js";

// lotId -> Set<WebSocket>
const lotSubscribers = new Map();
// Keep latest progress snapshot per lotId so late subscribers immediately receive current state
const latestLotProgress = new Map();

function subscribed(socket, data) {
  if (
    !data ||
    (data.type !== "SUBSCRIBE_LOT" && data.type !== "SUBSCRIBE")
  ) {
    return null;
  }

  if (data.lotId === undefined || data.lotId === null) {
    return null;
  }

  const lotId = String(data.lotId);

  if (!lotSubscribers.has(lotId)) {
    lotSubscribers.set(lotId, new Set());
  }

  lotSubscribers.get(lotId).add(socket);

  // Clean up socket on close
  socket.once("close", () => {
    const subs = lotSubscribers.get(lotId);
    if (subs) {
      subs.delete(socket);
      if (subs.size === 0) {
        lotSubscribers.delete(lotId);
      }
    }
  });

  // If we already have a recent progress state for this lot, push it right after ack
  const lastEvent = latestLotProgress.get(lotId);
  if (lastEvent && socket.readyState === WebSocket.OPEN) {
    setImmediate(() => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(lastEvent));
      }
    });
  }

  return JSON.stringify({
    type: "SUBSCRIBED",
    event: "SUBSCRIBED",
    lotId,
  });
}

export function emitToLot(lotId, data) {
  const key = String(lotId);
  latestLotProgress.set(key, data);

  const subscribers = lotSubscribers.get(key);
  if (!subscribers) {
    return;
  }

  const serialized = JSON.stringify(data);
  for (const socket of subscribers) {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(serialized);
    }
  }
}

export function emitLotProgress({
  lotId,
  stage,
  progress,
  status = "IN_PROGRESS",
  message = "",
  data = {},
}) {
  if (!lotId) return;
  const payload = lotProgressEvent({
    lotId,
    stage,
    progress,
    status,
    message,
    data,
  });
  emitToLot(lotId, payload);
}

export default {
  subscribed,
  emitToLot,
  emitLotProgress,
};
