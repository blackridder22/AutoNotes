import "@testing-library/jest-dom/vitest";
import "fake-indexeddb/auto";

class BroadcastChannelStub implements BroadcastChannel {
  static channels = new Map<string, Set<BroadcastChannelStub>>();

  readonly name: string;
  onmessage: ((this: BroadcastChannel, ev: MessageEvent) => unknown) | null =
    null;
  onmessageerror:
    ((this: BroadcastChannel, ev: MessageEvent) => unknown) | null = null;

  constructor(name: string) {
    this.name = name;
    const channels =
      BroadcastChannelStub.channels.get(name) ??
      new Set<BroadcastChannelStub>();
    channels.add(this);
    BroadcastChannelStub.channels.set(name, channels);
  }

  postMessage(message: unknown): void {
    const channels = BroadcastChannelStub.channels.get(this.name);
    if (!channels) return;
    for (const channel of channels) {
      if (channel !== this) {
        channel.onmessage?.call(
          channel,
          new MessageEvent("message", { data: message }),
        );
      }
    }
  }

  close(): void {
    BroadcastChannelStub.channels.get(this.name)?.delete(this);
  }

  addEventListener(): void {}
  removeEventListener(): void {}
  dispatchEvent(): boolean {
    return true;
  }
}

Object.defineProperty(globalThis, "BroadcastChannel", {
  configurable: true,
  value: BroadcastChannelStub,
});

Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
  configurable: true,
  value(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  },
});

Object.defineProperty(HTMLDialogElement.prototype, "close", {
  configurable: true,
  value(this: HTMLDialogElement) {
    this.removeAttribute("open");
  },
});
