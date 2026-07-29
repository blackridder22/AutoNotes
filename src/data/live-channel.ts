export type LiveEventPayload =
  | {
      type: "note-changed";
      noteId: string;
      version: number;
    }
  | {
      type: "note-deleted";
      noteId: string;
    }
  | {
      type: "settings-changed";
    }
  | {
      type: "conflict-created";
      originalNoteId: string;
      conflictNoteId: string;
    }
  | {
      type: "data-reset";
    };

export type LiveEvent = LiveEventPayload & {
  sourceId: string;
  occurredAt: number;
};

export type LiveEventListener = (event: LiveEvent) => void;

export interface LiveEventPublisher {
  publish(event: LiveEventPayload): void;
}

export interface LiveChannelOptions {
  channelName?: string;
  sourceId?: string;
  now?: () => number;
}

const DEFAULT_CHANNEL_NAME = "autonotes:v1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isLiveEvent(value: unknown): value is LiveEvent {
  if (!isRecord(value)) return false;
  if (
    typeof value.sourceId !== "string" ||
    typeof value.occurredAt !== "number"
  ) {
    return false;
  }

  switch (value.type) {
    case "note-changed":
      return (
        typeof value.noteId === "string" && typeof value.version === "number"
      );
    case "note-deleted":
      return typeof value.noteId === "string";
    case "settings-changed":
    case "data-reset":
      return true;
    case "conflict-created":
      return (
        typeof value.originalNoteId === "string" &&
        typeof value.conflictNoteId === "string"
      );
    default:
      return false;
  }
}

export class LiveChannel implements LiveEventPublisher {
  readonly sourceId: string;

  private readonly channel: BroadcastChannel;
  private readonly listeners = new Set<LiveEventListener>();
  private readonly now: () => number;
  private closed = false;

  constructor(options: LiveChannelOptions = {}) {
    this.sourceId = options.sourceId ?? crypto.randomUUID();
    this.now = options.now ?? Date.now;
    this.channel = new BroadcastChannel(
      options.channelName ?? DEFAULT_CHANNEL_NAME,
    );
    this.channel.onmessage = (message: MessageEvent<unknown>) => {
      if (
        !isLiveEvent(message.data) ||
        message.data.sourceId === this.sourceId
      ) {
        return;
      }

      for (const listener of this.listeners) {
        listener(message.data);
      }
    };
  }

  publish(event: LiveEventPayload): void {
    if (this.closed) return;
    this.channel.postMessage({
      ...event,
      sourceId: this.sourceId,
      occurredAt: this.now(),
    } satisfies LiveEvent);
  }

  subscribe(listener: LiveEventListener): () => void {
    if (this.closed) return () => undefined;
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.listeners.clear();
    this.channel.close();
  }
}
