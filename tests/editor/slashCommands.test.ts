import {
  filterSlashCommands,
  SLASH_COMMANDS,
} from "../../src/editor/slashCommands";

describe("slash commands", () => {
  it("provides the complete minimal block set", () => {
    expect(SLASH_COMMANDS.map((command) => command.id)).toEqual([
      "paragraph",
      "heading-1",
      "heading-2",
      "heading-3",
      "bullet-list",
      "ordered-list",
      "task-list",
      "properties",
      "blockquote",
      "code-block",
      "divider",
      "table",
      "hard-break",
    ]);
  });

  it("filters by label, description, and aliases", () => {
    expect(filterSlashCommands("h2").map((command) => command.id)).toEqual([
      "heading-2",
    ]);
    expect(
      filterSlashCommands("checkbox").map((command) => command.id),
    ).toEqual(["task-list"]);
    expect(
      filterSlashCommands("separator").map((command) => command.id),
    ).toEqual(["divider"]);
    expect(filterSlashCommands("grid").map((command) => command.id)).toEqual([
      "table",
    ]);
    expect(filterSlashCommands("yaml").map((command) => command.id)).toEqual([
      "properties",
    ]);
  });

  it("returns all commands for a blank query", () => {
    expect(filterSlashCommands("   ")).toHaveLength(SLASH_COMMANDS.length);
  });
});
