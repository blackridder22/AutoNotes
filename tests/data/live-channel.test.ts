import { describe, expect, it, vi } from "vitest";

import { LiveChannel } from "../../src/data";

describe("LiveChannel", () => {
  it("delivers typed events to other surfaces without echoing to the sender", () => {
    const channelName = `autonotes:test:${crypto.randomUUID()}`;
    const popup = new LiveChannel({
      channelName,
      sourceId: "popup",
      now: () => 10,
    });
    const sidePanel = new LiveChannel({
      channelName,
      sourceId: "sidepanel",
      now: () => 20,
    });
    const popupListener = vi.fn();
    const sidePanelListener = vi.fn();
    popup.subscribe(popupListener);
    sidePanel.subscribe(sidePanelListener);

    popup.publish({
      type: "note-changed",
      noteId: "note-1",
      version: 4,
    });

    expect(popupListener).not.toHaveBeenCalled();
    expect(sidePanelListener).toHaveBeenCalledWith({
      type: "note-changed",
      noteId: "note-1",
      version: 4,
      sourceId: "popup",
      occurredAt: 10,
    });

    popup.close();
    sidePanel.close();
  });
});
