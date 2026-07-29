import {
  useCallback,
  useLayoutEffect,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import type { Editor } from "@tiptap/react";

import { TableEdgeHandles } from "./TableEdgeHandles";
import {
  getSelectedTablePosition,
  getTableEdgeResizeLimits,
  resizeTableAtEdge,
} from "./tableExpansion";

interface TableEdgeOverlayProps {
  containerRef: RefObject<HTMLElement | null>;
  editor: Editor;
}

interface ActiveTable {
  height: number;
  left: number;
  maximumColumnRemovals: number;
  maximumRowRemovals: number;
  tablePos: number;
  top: number;
  width: number;
}

function getElement(node: Node | null): Element | null {
  if (node instanceof Element) return node;
  return node?.parentElement ?? null;
}

function getTableWrapper(editor: Editor, tablePos: number): HTMLElement | null {
  const node = getElement(editor.view.nodeDOM(tablePos));
  if (!node) return null;

  const wrapper = node.matches(".tableWrapper")
    ? node
    : (node.closest(".tableWrapper") ?? node.querySelector(".tableWrapper"));

  return wrapper instanceof HTMLElement ? wrapper : null;
}

function roundToDevicePixel(value: number) {
  const ratio = Math.max(1, window.devicePixelRatio || 1);
  return Math.round(value * ratio) / ratio;
}

function sameActiveTable(
  previous: ActiveTable | null,
  next: ActiveTable | null,
) {
  if (previous === next) return true;
  if (!previous || !next) return false;

  return (
    previous.tablePos === next.tablePos &&
    previous.maximumColumnRemovals === next.maximumColumnRemovals &&
    previous.maximumRowRemovals === next.maximumRowRemovals &&
    previous.top === next.top &&
    previous.left === next.left &&
    previous.width === next.width &&
    previous.height === next.height
  );
}

export function TableEdgeOverlay({
  containerRef,
  editor,
}: TableEdgeOverlayProps) {
  const [activeTable, setActiveTable] = useState<ActiveTable | null>(null);

  const measure = useCallback(() => {
    const container = containerRef.current;
    const tablePos = getSelectedTablePosition(editor);

    if (!container || tablePos === null) {
      setActiveTable((current) => (current === null ? current : null));
      return;
    }

    const wrapper = getTableWrapper(editor, tablePos);
    if (!wrapper?.isConnected) {
      setActiveTable((current) => (current === null ? current : null));
      return;
    }

    const containerRect = container.getBoundingClientRect();
    const tableRect = wrapper.getBoundingClientRect();
    const resizeLimits = getTableEdgeResizeLimits(editor, tablePos);
    const next = {
      height: roundToDevicePixel(tableRect.height),
      left: roundToDevicePixel(tableRect.left - containerRect.left),
      maximumColumnRemovals: resizeLimits.columns,
      maximumRowRemovals: resizeLimits.rows,
      tablePos,
      top: roundToDevicePixel(tableRect.top - containerRect.top),
      width: roundToDevicePixel(tableRect.width),
    };

    setActiveTable((current) =>
      sameActiveTable(current, next) ? current : next,
    );
  }, [containerRef, editor]);

  useLayoutEffect(() => {
    let animationFrame = 0;
    const scheduleMeasure = () => {
      cancelAnimationFrame(animationFrame);
      animationFrame = requestAnimationFrame(measure);
    };

    editor.on("selectionUpdate", scheduleMeasure);
    editor.on("transaction", scheduleMeasure);
    window.addEventListener("resize", scheduleMeasure);
    window.addEventListener("scroll", scheduleMeasure, true);

    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(scheduleMeasure);
    if (containerRef.current) resizeObserver?.observe(containerRef.current);
    resizeObserver?.observe(editor.view.dom);

    scheduleMeasure();

    return () => {
      cancelAnimationFrame(animationFrame);
      editor.off("selectionUpdate", scheduleMeasure);
      editor.off("transaction", scheduleMeasure);
      window.removeEventListener("resize", scheduleMeasure);
      window.removeEventListener("scroll", scheduleMeasure, true);
      resizeObserver?.disconnect();
    };
  }, [containerRef, editor, measure]);

  if (!activeTable) return null;

  const style = {
    height: `${activeTable.height}px`,
    left: `${activeTable.left}px`,
    top: `${activeTable.top}px`,
    width: `${activeTable.width}px`,
  } satisfies CSSProperties;

  return (
    <div className="table-edge-overlay" style={style}>
      <TableEdgeHandles
        maximumColumnRemovals={activeTable.maximumColumnRemovals}
        maximumRowRemovals={activeTable.maximumRowRemovals}
        onResizeColumn={(delta) => {
          resizeTableAtEdge(editor, activeTable.tablePos, "column", delta);
        }}
        onResizeRow={(delta) => {
          resizeTableAtEdge(editor, activeTable.tablePos, "row", delta);
        }}
      />
    </div>
  );
}
