import type { DockPosition } from './workspace';

export interface AnchorRectLike {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface ViewportSizeLike {
  width: number;
  height: number;
}

export interface MenuSizeEstimate {
  width: number;
  height: number;
}

export type AnchoredMenuPlacement =
  | 'right'
  | 'left'
  | 'bottom'
  | 'top'
  | 'bottom-sheet';

export interface ComputedMenuLayout {
  mode: 'popover' | 'bottom-sheet';
  placement: AnchoredMenuPlacement;
  left: number;
  top: number;
  width: number;
  maxHeight: number;
}

export interface ComputeMenuPositionOptions {
  anchorRect: AnchorRectLike;
  menuSize: MenuSizeEstimate;
  viewport: ViewportSizeLike;
  dockPosition?: DockPosition;
  /** Explicit preference (e.g. 'bottom' for TopBar dropdowns). */
  preferredSide?: 'left' | 'right' | 'top' | 'bottom';
  /** Below this width, non-floating menus (or all phone menus) can render as bottom sheets. */
  phoneBreakpointPx?: number;
  /** Override to force popover positioning even on narrow viewports (e.g. 360px floating tests). */
  forcePopover?: boolean;
  edgeMarginPx?: number;
  gapPx?: number;
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.max(min, Math.min(max, value));
}

function getPreferredSidesOrder(
  anchorRect: AnchorRectLike,
  viewport: ViewportSizeLike,
  dockPosition: DockPosition | undefined,
  preferredSide?: 'left' | 'right' | 'top' | 'bottom',
): Array<'left' | 'right' | 'top' | 'bottom'> {
  if (preferredSide) {
    switch (preferredSide) {
      case 'bottom':
        return ['bottom', 'top', 'right', 'left'];
      case 'top':
        return ['top', 'bottom', 'right', 'left'];
      case 'right':
        return ['right', 'left', 'bottom', 'top'];
      case 'left':
        return ['left', 'right', 'bottom', 'top'];
    }
  }

  switch (dockPosition) {
    case 'left':
      return ['right', 'left', 'bottom', 'top'];
    case 'right':
      return ['left', 'right', 'bottom', 'top'];
    case 'top':
      return ['bottom', 'top', 'right', 'left'];
    case 'bottom':
      return ['top', 'bottom', 'right', 'left'];
    case 'floating':
    default: {
      const spaceLeft = anchorRect.left;
      const spaceRight = viewport.width - anchorRect.right;
      const spaceTop = anchorRect.top;
      const spaceBottom = viewport.height - anchorRect.bottom;
      const horizFirst: 'right' | 'left' = spaceRight >= spaceLeft ? 'right' : 'left';
      const horizSecond: 'right' | 'left' = horizFirst === 'right' ? 'left' : 'right';
      const vertFirst: 'bottom' | 'top' = spaceBottom >= spaceTop ? 'bottom' : 'top';
      const vertSecond: 'bottom' | 'top' = vertFirst === 'bottom' ? 'top' : 'bottom';

      const bestHoriz = Math.max(spaceLeft, spaceRight);
      const bestVert = Math.max(spaceTop, spaceBottom);
      return bestHoriz >= bestVert
        ? [horizFirst, horizSecond, vertFirst, vertSecond]
        : [vertFirst, vertSecond, horizFirst, horizSecond];
    }
  }
}

/**
 * Computes a collision-free, viewport-clamped position for a top-level portal menu.
 * Guarantees that menus never clip off any viewport edge in any dock position
 * (left, right, top, bottom, or floating near any of the four corners) at 360 px,
 * 1366 px, or ultrawide 3440 px screens.
 */
export function computeAnchoredMenuRect(
  options: ComputeMenuPositionOptions,
): ComputedMenuLayout {
  const {
    anchorRect,
    menuSize,
    viewport,
    dockPosition,
    preferredSide,
    phoneBreakpointPx = 640,
    forcePopover = false,
    edgeMarginPx = 8,
    gapPx = 6,
  } = options;

  const vw = Math.max(240, Math.round(viewport.width));
  const vh = Math.max(240, Math.round(viewport.height));
  const margin = Math.max(4, edgeMarginPx);
  const availW = Math.max(160, vw - margin * 2);
  const availH = Math.max(160, vh - margin * 2);

  if (!forcePopover && vw < phoneBreakpointPx) {
    return {
      mode: 'bottom-sheet',
      placement: 'bottom-sheet',
      left: 0,
      top: Math.max(margin, vh - Math.min(menuSize.height, Math.round(vh * 0.78))),
      width: vw,
      maxHeight: Math.min(availH, Math.round(vh * 0.78)),
    };
  }

  const width = Math.min(Math.max(160, Math.round(menuSize.width)), availW);
  const maxHeight = Math.min(Math.max(160, Math.round(menuSize.height)), availH);

  const spaceRight = vw - margin - (anchorRect.right + gapPx);
  const spaceLeft = anchorRect.left - gapPx - margin;
  const spaceBottom = vh - margin - (anchorRect.bottom + gapPx);
  const spaceTop = anchorRect.top - gapPx - margin;

  const fitsSide = (side: 'left' | 'right' | 'top' | 'bottom'): boolean => {
    switch (side) {
      case 'right':
        return spaceRight >= width;
      case 'left':
        return spaceLeft >= width;
      case 'bottom':
        return spaceBottom >= Math.min(maxHeight, 220);
      case 'top':
        return spaceTop >= Math.min(maxHeight, 220);
    }
  };

  const candidates = getPreferredSidesOrder(
    anchorRect,
    viewport,
    dockPosition,
    preferredSide,
  );

  let chosenSide = candidates[0];
  const firstFitting = candidates.find((s) => fitsSide(s));
  if (firstFitting) {
    chosenSide = firstFitting;
  } else {
    // Pick the direction with maximum space along the primary axis or overall
    const primary = candidates[0];
    const secondary = candidates[1];
    if (primary === 'left' || primary === 'right') {
      const pSpace = primary === 'right' ? spaceRight : spaceLeft;
      const sSpace = secondary === 'right' ? spaceRight : spaceLeft;
      chosenSide = sSpace > pSpace ? secondary : primary;
      if (Math.max(pSpace, sSpace) < 180) {
        chosenSide = spaceBottom >= spaceTop ? 'bottom' : 'top';
      }
    } else {
      const pSpace = primary === 'bottom' ? spaceBottom : spaceTop;
      const sSpace = secondary === 'bottom' ? spaceBottom : spaceTop;
      chosenSide = sSpace > pSpace ? secondary : primary;
    }
  }

  let rawLeft = margin;
  let rawTop = margin;
  let resolvedMaxHeight = maxHeight;

  if (chosenSide === 'right') {
    rawLeft = anchorRect.right + gapPx;
    rawTop = anchorRect.top;
  } else if (chosenSide === 'left') {
    rawLeft = anchorRect.left - gapPx - width;
    rawTop = anchorRect.top;
  } else if (chosenSide === 'bottom') {
    rawLeft = anchorRect.left;
    rawTop = anchorRect.bottom + gapPx;
    const clampedBelowAvail = vh - margin - Math.max(margin, rawTop);
    if (clampedBelowAvail >= 180) {
      resolvedMaxHeight = Math.min(maxHeight, clampedBelowAvail);
    }
  } else {
    rawLeft = anchorRect.left;
    rawTop = anchorRect.top - gapPx - maxHeight;
    const clampedAboveAvail = anchorRect.top - gapPx - margin;
    if (clampedAboveAvail >= 180 && rawTop < margin) {
      resolvedMaxHeight = Math.min(maxHeight, clampedAboveAvail);
      rawTop = anchorRect.top - gapPx - resolvedMaxHeight;
    }
  }

  // Final hard clamp inside [margin, viewport - size - margin]
  const finalLeft = Math.round(clamp(rawLeft, margin, vw - width - margin));
  const finalTop = Math.round(clamp(rawTop, margin, vh - resolvedMaxHeight - margin));
  const finalMaxHeight = Math.max(140, Math.min(resolvedMaxHeight, vh - finalTop - margin));

  return {
    mode: 'popover',
    placement: chosenSide,
    left: finalLeft,
    top: finalTop,
    width,
    maxHeight: finalMaxHeight,
  };
}
