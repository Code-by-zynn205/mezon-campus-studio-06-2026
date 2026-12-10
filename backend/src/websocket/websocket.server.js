// src/websocket/websocket.server.js
import { WebSocketServer } from "ws";
import websocketService from "./websocket.service.js";

let wssInstance = null;

export function attachWebSocketServer(httpServer) {
  if (wssInstance) {
    return wssInstance;
  }

  wssInstance = new WebSocketServer({ server: httpServer });

  wssInstance.on("connection", (socket) => {
    socket.on("message", (message) => {
      try {
        const data = JSON.parse(message.toString());
        const response = websocketService.subscribed(socket, data);
        if (response) {
          socket.send(response);
        }
      } catch (error) {
        console.error("[WS] Invalid WebSocket message:", error.message);
      }
    });

    socket.on("error", (error) => {
      console.error("[WS] Socket error:", error.message);
    });
  });

  console.log("[WS] WebSocket attached to HTTP server (ws://localhost:" + (process.env.PORT || 5000) + ")");
  return wssInstance;
}

export default { attachWebSocketServer };
