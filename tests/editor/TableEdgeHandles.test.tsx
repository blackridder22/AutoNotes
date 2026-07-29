import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { TableEdgeHandles } from "../../src/editor/TableEdgeHandles";

describe("TableEdgeHandles", () => {
  it("adds one row on click and one column from the keyboard", async () => {
    const user = userEvent.setup();
    const onResizeRow = vi.fn();
    const onResizeColumn = vi.fn();

    render(
      <TableEdgeHandles
        onResizeRow={onResizeRow}
        onResizeColumn={onResizeColumn}
      />,
    );

    const rowHandle = screen.getByRole("button", {
      name: /resize rows/i,
    });
    const columnHandle = screen.getByRole("button", {
      name: /resize columns/i,
    });

    await user.click(rowHandle);
    columnHandle.focus();
    await user.keyboard("{Enter}");

    expect(onResizeRow).toHaveBeenCalledOnce();
    expect(onResizeRow).toHaveBeenCalledWith(1);
    expect(onResizeColumn).toHaveBeenCalledOnce();
    expect(onResizeColumn).toHaveBeenCalledWith(1);
  });

  it("commits a multi-row drag once on pointer release", () => {
    const onResizeRow = vi.fn();

    render(
      <TableEdgeHandles
        rowDragStep={31}
        onResizeRow={onResizeRow}
        onResizeColumn={vi.fn()}
      />,
    );

    const rowHandle = screen.getByRole("button", {
      name: /resize rows/i,
    });

    fireEvent.pointerDown(rowHandle, {
      button: 0,
      clientY: 100,
      isPrimary: true,
      pointerId: 7,
    });
    fireEvent.pointerMove(rowHandle, { clientY: 129, pointerId: 7 });
    fireEvent.pointerMove(rowHandle, { clientY: 161, pointerId: 7 });
    fireEvent.pointerMove(rowHandle, { clientY: 196, pointerId: 7 });
    expect(onResizeRow).not.toHaveBeenCalled();

    fireEvent.pointerUp(rowHandle, { clientY: 196, pointerId: 7 });
    fireEvent.click(rowHandle, { detail: 1 });

    expect(onResizeRow).toHaveBeenCalledOnce();
    expect(onResizeRow).toHaveBeenCalledWith(3);
  });

  it("uses the final drag distance when the pointer reverses", () => {
    const onResizeColumn = vi.fn();

    render(
      <TableEdgeHandles
        columnDragStep={120}
        onResizeRow={vi.fn()}
        onResizeColumn={onResizeColumn}
      />,
    );

    const columnHandle = screen.getByRole("button", {
      name: /resize columns/i,
    });

    fireEvent.pointerDown(columnHandle, {
      button: 0,
      clientX: 40,
      isPrimary: true,
      pointerId: 9,
    });
    fireEvent.pointerMove(columnHandle, { clientX: 290, pointerId: 9 });
    fireEvent.pointerMove(columnHandle, { clientX: 165, pointerId: 9 });
    fireEvent.pointerUp(columnHandle, { clientX: 165, pointerId: 9 });

    expect(onResizeColumn).toHaveBeenCalledOnce();
    expect(onResizeColumn).toHaveBeenCalledWith(1);
  });

  it("removes only up to the supplied safe limit", () => {
    const onResizeColumn = vi.fn();

    render(
      <TableEdgeHandles
        columnDragStep={120}
        maximumColumnRemovals={2}
        onResizeRow={vi.fn()}
        onResizeColumn={onResizeColumn}
      />,
    );

    const columnHandle = screen.getByRole("button", {
      name: /resize columns/i,
    });

    fireEvent.pointerDown(columnHandle, {
      button: 0,
      clientX: 300,
      isPrimary: true,
      pointerId: 11,
    });
    fireEvent.pointerMove(columnHandle, { clientX: 0, pointerId: 11 });
    fireEvent.pointerUp(columnHandle, { clientX: 0, pointerId: 11 });

    expect(onResizeColumn).toHaveBeenCalledOnce();
    expect(onResizeColumn).toHaveBeenCalledWith(-2);
  });

  it("does not resize when a drag is cancelled", () => {
    const onResizeRow = vi.fn();

    render(
      <TableEdgeHandles onResizeRow={onResizeRow} onResizeColumn={vi.fn()} />,
    );

    const rowHandle = screen.getByRole("button", {
      name: /resize rows/i,
    });
    fireEvent.pointerDown(rowHandle, {
      button: 0,
      clientY: 20,
      isPrimary: true,
      pointerId: 13,
    });
    fireEvent.pointerMove(rowHandle, { clientY: 120, pointerId: 13 });
    fireEvent.pointerCancel(rowHandle, { pointerId: 13 });

    expect(onResizeRow).not.toHaveBeenCalled();
  });
});
