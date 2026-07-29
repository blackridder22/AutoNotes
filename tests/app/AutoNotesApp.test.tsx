import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getPlainText } from "../../src/domain";
import { resetAutoNotesDatabaseForTests } from "../../src/data";

const emptyRect = new DOMRect(0, 0, 0, 0);
const emptyRectList = Object.assign([emptyRect], {
  item: (index: number) => (index === 0 ? emptyRect : null),
}) as unknown as DOMRectList;

beforeAll(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => true,
    }),
  });
  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    value: () => null,
  });
  Object.defineProperty(Range.prototype, "getBoundingClientRect", {
    configurable: true,
    value: () => emptyRect,
  });
  Object.defineProperty(Range.prototype, "getClientRects", {
    configurable: true,
    value: () => emptyRectList,
  });
});

afterEach(() => cleanup());

afterAll(async () => {
  await resetAutoNotesDatabaseForTests();
});

describe("AutoNotesApp integration", () => {
  it("shares saved notes across surfaces while private drafts perform no writes", async () => {
    await resetAutoNotesDatabaseForTests();
    const [{ AutoNotesApp }, { noteRepository }] = await Promise.all([
      import("../../src/app/AutoNotesApp"),
      import("../../src/app/services"),
    ]);
    const user = userEvent.setup();
    const popup = render(<AutoNotesApp surface="popup" />);

    const emptyState = await screen.findByRole("region", {
      name: "Your notes, ready when you are.",
    });
    await user.click(
      within(emptyState).getByRole("button", { name: "New note" }),
    );

    const title = await screen.findByRole("textbox", { name: "Note title" });
    fireEvent.change(title, { target: { value: "Persistent note" } });
    const editor = screen.getByRole("textbox", { name: "Note content" });
    await user.click(editor);
    await user.keyboard("P");

    await screen.findByText(/^Saved$/u);
    await waitFor(
      async () => {
        const snapshot = await noteRepository.getSnapshot();
        expect(snapshot.notes).toHaveLength(1);
        expect(snapshot.notes[0]!.title).toBe("Persistent note");
        expect(getPlainText(snapshot.notes[0]!.content)).toBe("P");
      },
      { timeout: 4_000 },
    );

    await user.click(screen.getByRole("button", { name: "New private draft" }));
    await user.type(
      screen.getByRole("textbox", { name: "Note title" }),
      "Secret",
    );
    await user.click(screen.getByRole("textbox", { name: "Note content" }));
    await user.keyboard("X");

    expect(
      screen.getByText("Private draft · never written to storage"),
    ).toBeInTheDocument();
    const duringDraft = await noteRepository.getSnapshot();
    expect(duringDraft.notes).toHaveLength(1);
    expect(duringDraft.notes[0]!.title).toBe("Persistent note");
    expect(getPlainText(duringDraft.notes[0]!.content)).toBe("P");

    await user.click(
      screen.getByRole("button", { name: "Leave private draft" }),
    );
    await user.click(await screen.findByRole("button", { name: "Discard" }));

    expect(screen.getByRole("textbox", { name: "Note title" })).toHaveValue(
      "Persistent note",
    );
    expect(
      screen.getByRole("textbox", { name: "Note content" }),
    ).toHaveTextContent("P");
    const afterDiscard = await noteRepository.getSnapshot();
    expect(afterDiscard.notes).toHaveLength(1);
    expect(afterDiscard.notes[0]!.title).toBe("Persistent note");
    expect(getPlainText(afterDiscard.notes[0]!.content)).toBe("P");

    popup.unmount();
    render(<AutoNotesApp surface="sidepanel" />);

    expect(
      await screen.findByRole("textbox", { name: "Note title" }),
    ).toHaveValue("Persistent note");
    expect(
      screen.getByRole("textbox", { name: "Note content" }),
    ).toHaveTextContent("P");
  });

  it("closes only the popup after Chrome opens the side panel", async () => {
    const closePopup = vi.spyOn(window, "close").mockImplementation(() => {});
    const { finishWorkspaceOpen } =
      await import("../../src/app/useAutoNotesController");

    await finishWorkspaceOpen("popup", Promise.resolve());
    expect(closePopup).toHaveBeenCalledOnce();
    await finishWorkspaceOpen("sidepanel", Promise.resolve());
    expect(closePopup).toHaveBeenCalledOnce();
    await expect(
      finishWorkspaceOpen(
        "popup",
        Promise.reject(new Error("Side panel unavailable")),
      ),
    ).rejects.toThrow("Side panel unavailable");
    expect(closePopup).toHaveBeenCalledOnce();

    closePopup.mockRestore();
  });
});
