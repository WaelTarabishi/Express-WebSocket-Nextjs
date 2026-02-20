import type { ClientEvent, ServerEvent } from "@repo/shared";

export type ConnectionStatus = "disconnected" | "reconnecting" | "connected";

type Handlers = {
  onStatusChange?: (status: ConnectionStatus) => void;
  onEvent?: (event: ServerEvent) => void;
  onOpen?: () => void;
};

const BASE_BACKOFF_MS = 500;
const MAX_BACKOFF_MS = 10_000;

// Reconnecting WebSocket wrapper with typed events + queueing while offline.
export class ReconnectingWsClient {
  private ws: WebSocket | null = null;
  private status: ConnectionStatus = "disconnected";
  private shouldReconnect = true;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private queue: ClientEvent[] = [];

  constructor(
    private readonly url: string,
    private readonly handlers: Handlers,
  ) {}

  connect() {
    this.shouldReconnect = true;
    this.openSocket();
  }

  disconnect() {
    this.shouldReconnect = false;
    this.clearTimer();
    this.ws?.close();
    this.ws = null;
    this.setStatus("disconnected");
  }

  send(event: ClientEvent) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(event));
      return;
    }

    this.queue.push(event);
  }

  private openSocket() {
    this.ws = new WebSocket(this.url);

    this.ws.onopen = () => {
      this.reconnectAttempts = 0;
      this.setStatus("connected");
      this.handlers.onOpen?.();
      this.flushQueue();
    };

    this.ws.onmessage = (event) => {
      try {
        const parsed: unknown = JSON.parse(event.data);
        if (parsed && typeof parsed === "object" && "type" in parsed && "payload" in parsed) {
          this.handlers.onEvent?.(parsed as ServerEvent);
        }
      } catch {
        // Ignore malformed server payloads to keep the client resilient.
      }
    };

    this.ws.onclose = () => {
      this.ws = null;
      if (!this.shouldReconnect) {
        this.setStatus("disconnected");
        return;
      }

      this.scheduleReconnect();
    };

    this.ws.onerror = () => {
      this.ws?.close();
    };
  }

  private flushQueue() {
    const pending = [...this.queue];
    this.queue = [];
    pending.forEach((event) => this.send(event));
  }

  private scheduleReconnect() {
    this.setStatus("reconnecting");
    this.reconnectAttempts += 1;

    // Exponential backoff + jitter avoids reconnect spikes when many clients drop.
    const exponential = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** this.reconnectAttempts);
    const jitter = Math.floor(Math.random() * 300);
    const waitMs = exponential + jitter;

    this.clearTimer();
    this.reconnectTimer = setTimeout(() => {
      this.openSocket();
    }, waitMs);
  }

  private clearTimer() {
    if (!this.reconnectTimer) return;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
  }

  private setStatus(status: ConnectionStatus) {
    this.status = status;
    this.handlers.onStatusChange?.(status);
  }
}
