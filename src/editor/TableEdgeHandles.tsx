import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { Plus } from "lucide-react";

import "./TableEdgeHandles.css";

type DragAxis = "x" | "y";

interface DragGesture {
  pointerId: number;
  startCoordinate: number;
  pendingSteps: number;
  didDrag: boolean;
  step: number;
  maximumAdditions: number;
  maximumRemovals: number;
}

interface UseTableEdgeDragOptions {
  axis: DragAxis;
  disabled: boolean;
  dragStep: number;
  maximumAdditions: number;
  maximumRemovals: number;
  onResize: (delta: number) => void;
}

type TableEdgeButtonBindings = Pick<
  ButtonHTMLAttributes<HTMLButtonElement>,
  | "onClick"
  | "onPointerCancel"
  | "onPointerDown"
  | "onPointerMove"
  | "onPointerUp"
>;

interface TableEdgeDragResult {
  bindings: TableEdgeButtonBindings;
  isDragging: boolean;
  previewDelta: number;
}

function pointerCoordinate(
  event: PointerEvent<HTMLButtonElement>,
  axis: DragAxis,
) {
  return axis === "x" ? event.clientX : event.clientY;
}

/**
 * Converts a pointer drag into a single quantized table-resize command.
 *
 * Movement only updates a preview. The document is changed once on pointerup,
 * keeping the whole gesture to one autosave and one undo step.
 */
export function useTableEdgeDrag({
  axis,
  disabled,
  dragStep,
  maximumAdditions,
  maximumRemovals,
  onResize,
}: UseTableEdgeDragOptions): TableEdgeDragResult {
  const resizeRef = useRef(onResize);
  const gestureRef = useRef<DragGesture | null>(null);
  const suppressPointerClickUntilRef = useRef(0);
  const [isDragging, setIsDragging] = useState(false);
  const [previewDelta, setPreviewDelta] = useState(0);

  resizeRef.current = onResize;

  const releasePointer = useCallback(
    (event: PointerEvent<HTMLButtonElement>) => {
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    },
    [],
  );

  const onPointerDown = useCallback(
    (event: PointerEvent<HTMLButtonElement>) => {
      if (
        disabled ||
        event.button !== 0 ||
        event.isPrimary === false ||
        gestureRef.current
      ) {
        return;
      }

      event.preventDefault();
      event.currentTarget.setPointerCapture?.(event.pointerId);
      gestureRef.current = {
        pointerId: event.pointerId,
        startCoordinate: pointerCoordinate(event, axis),
        pendingSteps: 0,
        didDrag: false,
        step: Math.max(8, dragStep),
        maximumAdditions: Math.max(1, maximumAdditions),
        maximumRemovals: Math.max(0, maximumRemovals),
      };
      setIsDragging(true);
      setPreviewDelta(0);
    },
    [axis, disabled, dragStep, maximumAdditions, maximumRemovals],
  );

  const onPointerMove = useCallback(
    (event: PointerEvent<HTMLButtonElement>) => {
      const gesture = gestureRef.current;
      if (!gesture || gesture.pointerId !== event.pointerId) return;

      const distance = pointerCoordinate(event, axis) - gesture.startCoordinate;
      const requestedSteps = Math.max(
        -gesture.maximumRemovals,
        Math.min(gesture.maximumAdditions, Math.round(distance / gesture.step)),
      );

      if (Math.abs(distance) >= 4) gesture.didDrag = true;
      if (requestedSteps === gesture.pendingSteps) return;

      gesture.pendingSteps = requestedSteps;
      setPreviewDelta(requestedSteps);
    },
    [axis],
  );

  const onPointerUp = useCallback(
    (event: PointerEvent<HTMLButtonElement>) => {
      const gesture = gestureRef.current;
      if (!gesture || gesture.pointerId !== event.pointerId) return;

      if (gesture.pendingSteps !== 0) {
        resizeRef.current(gesture.pendingSteps);
      }

      if (gesture.didDrag || gesture.pendingSteps !== 0) {
        // The browser emits a click immediately after pointerup. Ignore only
        // that synthetic click so the drag does not add one extra row/column.
        suppressPointerClickUntilRef.current = Date.now() + 250;
      }

      gestureRef.current = null;
      setIsDragging(false);
      setPreviewDelta(0);
      releasePointer(event);
    },
    [releasePointer],
  );

  const onPointerCancel = useCallback(
    (event: PointerEvent<HTMLButtonElement>) => {
      const gesture = gestureRef.current;
      if (!gesture || gesture.pointerId !== event.pointerId) return;

      gestureRef.current = null;
      suppressPointerClickUntilRef.current = 0;
      setIsDragging(false);
      setPreviewDelta(0);
      releasePointer(event);
    },
    [releasePointer],
  );

  const onClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const isPointerClick = event.detail > 0;
      if (
        isPointerClick &&
        Date.now() <= suppressPointerClickUntilRef.current
      ) {
        suppressPointerClickUntilRef.current = 0;
        event.preventDefault();
        return;
      }

      suppressPointerClickUntilRef.current = 0;
      if (!disabled) resizeRef.current(1);
    },
    [disabled],
  );

  useEffect(() => {
    if (!disabled) return;
    gestureRef.current = null;
    suppressPointerClickUntilRef.current = 0;
    setIsDragging(false);
    setPreviewDelta(0);
  }, [disabled]);

  return {
    bindings: {
      onClick,
      onPointerCancel,
      onPointerDown,
      onPointerMove,
      onPointerUp,
    },
    isDragging,
    previewDelta,
  };
}

export interface TableEdgeHandlesProps {
  canResizeColumn?: boolean;
  canResizeRow?: boolean;
  columnDragStep?: number;
  maximumAdditionsPerGesture?: number;
  maximumColumnRemovals?: number;
  maximumRowRemovals?: number;
  onResizeColumn: (delta: number) => void;
  onResizeRow: (delta: number) => void;
  rowDragStep?: number;
}

interface TableEdgeButtonProps {
  axis: DragAxis;
  className: string;
  disabled: boolean;
  dragStep: number;
  label: string;
  maximumAdditions: number;
  maximumRemovals: number;
  noun: "column" | "row";
  onResize: (delta: number) => void;
}

function TableEdgeButton({
  axis,
  className,
  disabled,
  dragStep,
  label,
  maximumAdditions,
  maximumRemovals,
  noun,
  onResize,
}: TableEdgeButtonProps) {
  const { bindings, isDragging, previewDelta } = useTableEdgeDrag({
    axis,
    disabled,
    dragStep,
    maximumAdditions,
    maximumRemovals,
    onResize,
  });
  const previewLabel =
    previewDelta === 0
      ? label
      : `Release to ${previewDelta > 0 ? "add" : "remove"} ${Math.abs(previewDelta)} ${noun}${Math.abs(previewDelta) === 1 ? "" : "s"}.`;
  const previewStyle = {
    "--table-edge-preview-distance": `${previewDelta * dragStep}px`,
  } as CSSProperties;

  return (
    <button
      {...bindings}
      type="button"
      className={className}
      aria-label={previewLabel}
      disabled={disabled}
      data-dragging={isDragging ? "true" : "false"}
      data-preview-delta={previewDelta}
      style={previewStyle}
    >
      {previewDelta === 0 ? (
        <Plus size={14} strokeWidth={1.8} aria-hidden="true" />
      ) : (
        <span aria-hidden="true">
          {previewDelta > 0 ? "+" : "−"}
          {Math.abs(previewDelta)}
        </span>
      )}
    </button>
  );
}

/**
 * Edge controls for an overlay whose bounds match the currently selected
 * table. The parent overlay owns positioning; this component owns only the
 * accessible click/keyboard/drag interaction.
 */
export function TableEdgeHandles({
  canResizeColumn = true,
  canResizeRow = true,
  columnDragStep = 120,
  maximumAdditionsPerGesture = 20,
  maximumColumnRemovals = 0,
  maximumRowRemovals = 0,
  onResizeColumn,
  onResizeRow,
  rowDragStep = 31,
}: TableEdgeHandlesProps) {
  return (
    <div
      className="table-edge-handles"
      role="group"
      aria-label="Expand table"
      contentEditable={false}
    >
      <TableEdgeButton
        axis="y"
        className="table-edge-handles__button table-edge-handles__button--row"
        disabled={!canResizeRow}
        dragStep={rowDragStep}
        label="Resize rows. Click to add one row, or drag vertically."
        maximumAdditions={maximumAdditionsPerGesture}
        maximumRemovals={maximumRowRemovals}
        noun="row"
        onResize={onResizeRow}
      />
      <TableEdgeButton
        axis="x"
        className="table-edge-handles__button table-edge-handles__button--column"
        disabled={!canResizeColumn}
        dragStep={columnDragStep}
        label="Resize columns. Click to add one column, or drag horizontally."
        maximumAdditions={maximumAdditionsPerGesture}
        maximumRemovals={maximumColumnRemovals}
        noun="column"
        onResize={onResizeColumn}
      />
    </div>
  );
}
