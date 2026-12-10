// src/websocket/websocket.events.js

export function lotProgressEvent({
  lotId,
  stage,
  progress = 0,
  status = "IN_PROGRESS",
  message = "",
  data = {},
}) {
  return {
    type: "LOT_PROGRESS",
    event: "LOT_PROGRESS",
    lotId: String(lotId),
    stage,
    status,
    progress,
    message,
    data,
    timestamp: new Date().toISOString(),
  };
}

// Backward-compatible alias
export const lotProcessingEvent = lotProgressEvent;
