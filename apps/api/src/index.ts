import http from "node:http";
import crypto from "node:crypto";
import express from "express";
import { WebSocketServer, type WebSocket } from "ws";
import {
  CHAT_ROOM,
  type ChatMessage,
  type ClientEvent,
  type MessagePayload,
  type ServerEvent,
  isObject,
} from "@repo/shared";

type ClientState = {
  username: string | null;
  room: typeof CHAT_ROOM;
};

const port = Number(process.env.PORT ?? 4000);
const app = express();

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

// Express handles HTTP while ws handles upgrades, both over the same Node HTTP server/port.
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });

const clients = new Map<WebSocket, ClientState>();

const sendToClient = (ws: WebSocket, event: ServerEvent) => {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(event));
  }
};

const broadcast = (event: ServerEvent) => {
  for (const ws of wss.clients) {
    sendToClient(ws, event);
  }
};

const currentPresence = () =>
  [...clients.values()].flatMap((client) => (client.username ? [client.username] : []));

const broadcastPresence = () => {
  broadcast({
    type: "presence",
    payload: {
      room: CHAT_ROOM,
      users: currentPresence(),
    },
  });
};

const parseClientEvent = (rawData: string): ClientEvent | null => {
  try {
    const parsed: unknown = JSON.parse(rawData);
    if (!isObject(parsed) || typeof parsed.type !== "string" || !isObject(parsed.payload)) {
      return null;
    }

    if (parsed.type === "join") {
      const { username, room } = parsed.payload;
      if (room !== CHAT_ROOM || typeof username !== "string" || !username.trim()) {
        return null;
      }
      return {
        type: "join",
        payload: {
          room,
          username: username.trim().slice(0, 24),
        },
      };
    }

    if (parsed.type === "message") {
      const payload = parsed.payload as Partial<MessagePayload>;
      if (
        payload.room !== CHAT_ROOM ||
        typeof payload.text !== "string" ||
        !payload.text.trim() ||
        payload.text.length > 400
      ) {
        return null;
      }
      return {
        type: "message",
        payload: {
          room: CHAT_ROOM,
          text: payload.text.trim(),
        },
      };
    }

    return null;
  } catch {
    return null;
  }
};

const handleClientMessage = (ws: WebSocket, event: ClientEvent) => {
  const state = clients.get(ws);
  if (!state) return;

  // Message routing is explicit by event type so we can validate each payload shape.
  if (event.type === "join") {
    state.username = event.payload.username;
    sendToClient(ws, {
      type: "join",
      payload: {
        ok: true,
        room: CHAT_ROOM,
        username: state.username,
      },
    });
    broadcastPresence();
    return;
  }

  if (!state.username) {
    sendToClient(ws, {
      type: "error",
      payload: { message: "You must join before sending messages." },
    });
    return;
  }

  const outgoing: ChatMessage = {
    id: crypto.randomUUID(),
    room: CHAT_ROOM,
    username: state.username,
    text: event.payload.text,
    timestamp: new Date().toISOString(),
  };

  broadcast({ type: "message", payload: outgoing });
};

wss.on("connection", (ws) => {
  clients.set(ws, { username: null, room: CHAT_ROOM });

  ws.on("message", (data) => {
    const event = parseClientEvent(data.toString());

    if (!event) {
      sendToClient(ws, {
        type: "error",
        payload: { message: "Invalid message format." },
      });
      return;
    }

    handleClientMessage(ws, event);
  });

  ws.on("close", () => {
    clients.delete(ws);
    broadcastPresence();
  });
});

setInterval(() => {
  broadcast({
    type: "tick",
    payload: {
      isoTime: new Date().toISOString(),
    },
  });
}, 1000);

server.listen(port, () => {
  console.log(`API + WS server listening on http://localhost:${port}`);
});
