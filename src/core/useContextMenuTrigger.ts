import { useCallback, useEffect, useRef } from 'react';

let activeCanvasGestureCount = 0;

export function markCanvasGestureStart(): void {
  activeCanvasGestureCount += 1;
}

export function markCanvasGestureEnd(): void {
  activeCanvasGestureCount = Math.max(0, activeCanvasGestureCount - 1);
}

export function isCanvasGestureActive(): boolean {
  return activeCanvasGestureCount > 0;
}

const EDITABLE_SELECTOR =
  'input, textarea, select, [contenteditable=""], [contenteditable="true"], [data-native-contextmenu="true"]';

export function isEditableContextTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof Element)) return false;
  if (target.closest(EDITABLE_SELECTOR)) return true;
  return false;
}

export interface ContextMenuOpenArgs {
  clientX: number;
  clientY: number;
  target: EventTarget | null;
  source: 'mouse' | 'pen' | 'touch' | 'keyboard';
}

export interface UseContextMenuTriggerOptions {
  disabled?: boolean;
  allowInsideEditable?: boolean;
  longPressMs?: number;
  moveTolerancePx?: number;
  isDrawingActive?: () => boolean;
  onOpen: (args: ContextMenuOpenArgs) => void;
}

/**
 * Unified mouse right-click, stylus barrel-button, and touch long-press trigger.
 * - Preserves browser native context menu inside text inputs & editable fields unless allowInsideEditable is true.
 * - Cancels touch long-press whenever finger moves > moveTolerancePx, multi-touch occurs, or canvas drawing starts.
 */
export function useContextMenuTrigger(options: UseContextMenuTriggerOptions) {
  const {
    disabled = false,
    allowInsideEditable = false,
    longPressMs = 460,
    moveTolerancePx = 8,
    isDrawingActive,
    onOpen,
  } = options;

  const touchTimerRef = useRef<number | null>(null);
  const touchStartRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    target: EventTarget | null;
  } | null>(null);
  const lastPenBarrelOpenAtRef = useRef<number>(0);

  const clearTouchTimer = useCallback(() => {
    if (touchTimerRef.current !== null) {
      window.clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
    touchStartRef.current = null;
  }, []);

  useEffect(() => () => clearTouchTimer(), [clearTouchTimer]);

  const handleContextMenu = useCallback(
    (e: React.MouseEvent) => {
      if (disabled) return;
      if (!allowInsideEditable && isEditableContextTarget(e.target)) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();

      if (Date.now() - lastPenBarrelOpenAtRef.current < 450) {
        return;
      }
      clearTouchTimer();
      onOpen({
        clientX: e.clientX,
        clientY: e.clientY,
        target: e.target,
        source: 'mouse',
      });
    },
    [allowInsideEditable, clearTouchTimer, disabled, onOpen],
  );

  const handlePointerDownCapture = useCallback(
    (e: React.PointerEvent) => {
      if (disabled) return;
      if (!allowInsideEditable && isEditableContextTarget(e.target)) {
        return;
      }

      // Stylus barrel / secondary button (e.g. XButton2 / button 5 that may bypass native contextmenu)
      if (e.pointerType === 'pen' && e.button === 5) {
        lastPenBarrelOpenAtRef.current = Date.now();
        e.preventDefault();
        e.stopPropagation();
        onOpen({
          clientX: e.clientX,
          clientY: e.clientY,
          target: e.target,
          source: 'pen',
        });
        return;
      }

      if (e.pointerType !== 'touch' || !e.isPrimary) {
        clearTouchTimer();
        return;
      }

      // Never trigger touch long-press while drawing or during active multi-touch
      if (isCanvasGestureActive() || isDrawingActive?.()) {
        clearTouchTimer();
        return;
      }

      const startX = e.clientX;
      const startY = e.clientY;
      const pointerId = e.pointerId;
      const target = e.target;

      clearTouchTimer();
      touchStartRef.current = { pointerId, x: startX, y: startY, target };
      touchTimerRef.current = window.setTimeout(() => {
        touchTimerRef.current = null;
        const active = touchStartRef.current;
        touchStartRef.current = null;
        if (!active) return;
        if (isCanvasGestureActive() || isDrawingActive?.()) return;
        onOpen({
          clientX: active.x,
          clientY: active.y,
          target: active.target,
          source: 'touch',
        });
      }, longPressMs);
    },
    [allowInsideEditable, clearTouchTimer, disabled, isDrawingActive, longPressMs, onOpen],
  );

  const handlePointerMoveCapture = useCallback(
    (e: React.PointerEvent) => {
      const start = touchStartRef.current;
      if (!start) return;
      if (e.pointerType === 'touch' && !e.isPrimary) {
        clearTouchTimer();
        return;
      }
      if (e.pointerId !== start.pointerId) return;
      if (isCanvasGestureActive() || isDrawingActive?.()) {
        clearTouchTimer();
        return;
      }
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > moveTolerancePx) {
        clearTouchTimer();
      }
    },
    [clearTouchTimer, isDrawingActive, moveTolerancePx],
  );

  const handlePointerEndCapture = useCallback(
    (e: React.PointerEvent) => {
      const start = touchStartRef.current;
      if (start && e.pointerId === start.pointerId) {
        clearTouchTimer();
      }
    },
    [clearTouchTimer],
  );

  return {
    onContextMenu: handleContextMenu,
    onPointerDownCapture: handlePointerDownCapture,
    onPointerMoveCapture: handlePointerMoveCapture,
    onPointerUpCapture: handlePointerEndCapture,
    onPointerCancelCapture: handlePointerEndCapture,
  };
}
