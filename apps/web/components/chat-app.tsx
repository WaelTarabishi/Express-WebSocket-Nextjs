"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CHAT_ROOM, type ChatMessage, type ServerEvent } from "@repo/shared";
import { type ConnectionStatus, ReconnectingWsClient } from "../lib/ws-client";

const wsUrl = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:4000/ws";

const statusColor: Record<ConnectionStatus, string> = {
  connected: "#2fdd92",
  reconnecting: "#f7cf52",
  disconnected: "#f97066",
};

export function ChatApp() {
  const [status, setStatus] = useState<ConnectionStatus>("disconnected");
  const [username, setUsername] = useState("");
  const [joinedAs, setJoinedAs] = useState<string | null>(null);
  const [messageInput, setMessageInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [presence, setPresence] = useState<string[]>([]);
  const [serverTick, setServerTick] = useState<string>("-");

  const desiredUsernameRef = useRef<string>("");
  const clientRef = useRef<ReconnectingWsClient | null>(null);

  const canChat = status === "connected" && Boolean(joinedAs);

  const sendJoin = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed || !clientRef.current) return;

    desiredUsernameRef.current = trimmed;
    clientRef.current.send({
      type: "join",
      payload: {
        room: CHAT_ROOM,
        username: trimmed,
      },
    });
  };

  const client = useMemo(
    () =>
      // Shared message/event types from @repo/shared keep API and UI protocol in sync.
      new ReconnectingWsClient(wsUrl, {
        onStatusChange: setStatus,
        onOpen: () => {
          if (desiredUsernameRef.current) {
            sendJoin(desiredUsernameRef.current);
          }
        },
        onEvent: (event: ServerEvent) => {
          if (event.type === "join") {
            setJoinedAs(event.payload.username);
          }

          if (event.type === "message") {
            setMessages((prev) => [...prev.slice(-99), event.payload]);
          }

          if (event.type === "presence") {
            setPresence(event.payload.users);
          }

          if (event.type === "tick") {
            setServerTick(event.payload.isoTime);
          }
        },
      }),
    [],
  );

  useEffect(() => {
    clientRef.current = client;
    return () => {
      client.disconnect();
      clientRef.current = null;
    };
  }, [client]);

  const connect = () => {
    const trimmed = username.trim();
    if (!trimmed) return;

    desiredUsernameRef.current = trimmed;
    if (status === "disconnected") {
      client.connect();
      return;
    }

    sendJoin(trimmed);
  };

  const sendMessage = (text: string) => {
    if (!text.trim() || !clientRef.current) return;
    clientRef.current.send({
      type: "message",
      payload: {
        room: CHAT_ROOM,
        text: text.trim(),
      },
    });
  };

  return (
    <main style={{ maxWidth: 1000, margin: "0 auto", padding: "1rem" }}>
      <h1>Realtime Chat + Presence + Server Clock</h1>

      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
        <strong>Status:</strong>
        <span style={{ color: statusColor[status], textTransform: "capitalize", fontWeight: 700 }}>
          {status}
        </span>
        <span>Server tick: {serverTick}</span>
      </div>

      <section style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <input
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          placeholder="Pick a username"
        />
        <button onClick={connect}>Connect</button>
        <button
          onClick={() => {
            desiredUsernameRef.current = "";
            setJoinedAs(null);
            client.disconnect();
          }}
        >
          Disconnect
        </button>
      </section>

      <section style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 16 }}>
        <div style={{ border: "1px solid #2a3242", borderRadius: 10, padding: 12 }}>
          <h2 style={{ marginTop: 0 }}>Chat</h2>
          <div style={{ height: 360, overflow: "auto", border: "1px solid #2a3242", padding: 10 }}>
            {messages.map((message) => (
              <p key={message.id} style={{ margin: "0 0 8px" }}>
                <strong>{message.username}</strong> [{new Date(message.timestamp).toLocaleTimeString()}]: {message.text}
              </p>
            ))}
          </div>

          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <input
              style={{ flex: 1 }}
              value={messageInput}
              onChange={(event) => setMessageInput(event.target.value)}
              placeholder={canChat ? "Say something" : "Connect to chat"}
              onKeyDown={(event) => {
                if (event.key === "Enter" && canChat) {
                  sendMessage(messageInput);
                  setMessageInput("");
                }
              }}
            />
            <button
              disabled={!canChat}
              onClick={() => {
                sendMessage(messageInput);
                setMessageInput("");
              }}
            >
              Send
            </button>
            <button
              disabled={!canChat}
              onClick={() => {
                for (let i = 1; i <= 20; i += 1) {
                  sendMessage(`load burst #${i}`);
                }
              }}
            >
              Simulate load
            </button>
          </div>
        </div>

        <aside style={{ border: "1px solid #2a3242", borderRadius: 10, padding: 12 }}>
          <h2 style={{ marginTop: 0 }}>Presence ({presence.length})</h2>
          <ul>
            {presence.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
          <p style={{ opacity: 0.8 }}>Joined as: {joinedAs ?? "not joined"}</p>
        </aside>
      </section>
    </main>
  );
}
