export const CHAT_ROOM = "general" as const;

export type ChatMessage = {
  id: string;
  room: typeof CHAT_ROOM;
  username: string;
  text: string;
  timestamp: string;
};

export type PresencePayload = {
  room: typeof CHAT_ROOM;
  users: string[];
};

export type JoinPayload = {
  room: typeof CHAT_ROOM;
  username: string;
};

export type MessagePayload = {
  room: typeof CHAT_ROOM;
  text: string;
};

export type TickPayload = {
  isoTime: string;
};

export type ErrorPayload = {
  message: string;
};

export type ClientEvent =
  | { type: "join"; payload: JoinPayload }
  | { type: "message"; payload: MessagePayload };

export type ServerEvent =
  | { type: "join"; payload: { ok: true; room: typeof CHAT_ROOM; username: string } }
  | { type: "message"; payload: ChatMessage }
  | { type: "presence"; payload: PresencePayload }
  | { type: "tick"; payload: TickPayload }
  | { type: "error"; payload: ErrorPayload };

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;
