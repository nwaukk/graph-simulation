import { useRef, useState } from 'react';
import { GripHorizontal, RotateCw, X } from 'lucide-react';
import { getMmPerUnit } from '../../core/coordinates';
import { formatCleanNumber, formatScaleShort } from '../../core/scalesAndAxes';
import type { ThemePalette } from '../../core/themes';
import type { GraphPage } from '../../core/types';
import { useAppStore } from '../../state/useAppStore';

interface ScreenRulerOverlayProps {
  page: GraphPage;
  palette: ThemePalette;
}

export function ScreenRulerOverlay({ page, palette }: ScreenRulerOverlayProps) {
  const rulerVisible = useAppStore((s) => s.rulerVisible);
  const rulerOrientation = useAppStore((s) => s.rulerOrientation);
  const setRulerVisible = useAppStore((s) => s.setRulerVisible);
  const setRulerOrientation = useAppStore((s) => s.setRulerOrientation);
  const view = useAppStore((s) => s.views.graph);
  const size = useAppStore((s) => s.panelSizesPx.graph);

  const [pos, setPos] = useState<{ x: number; y: number }>({ x: 24, y: 84 });
  const [measureMm, setMeasureMm] = useState<number | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  if (!rulerVisible || size.width <= 0 || size.height <= 0) {
    return null;
  }

  const isHorizontal = rulerOrientation === 'horizontal';
  const activeScale = isHorizontal ? page.config.scaleX : page.config.scaleY;
  const mmPerUnit = getMmPerUnit(activeScale);
  const unitsPerCm = 10 / mmPerUnit;
  const pxPerMmScaled = view.pxPerMm * view.zoom;

  // Choose ruler length in cm so it fits comfortably inside the current panel
  const maxCmFit = Math.floor(
    ((isHorizontal ? size.width : size.height) - 96) / (10 * pxPerMmScaled),
  );
  const totalCm = Math.max(4, Math.min(isHorizontal ? 14 : 12, maxCmFit));
  const totalMm = totalCm * 10;
  const bodyPx = Math.round(totalMm * pxPerMmScaled);
  const padPx = 14;

  const clampedX = Math.max(8, Math.min(Math.max(8, size.width - (isHorizontal ? bodyPx + padPx * 2 : 96)), pos.x));
  const clampedY = Math.max(48, Math.min(Math.max(48, size.height - (isHorizontal ? 104 : bodyPx + padPx * 2)), pos.y));

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: clampedX,
      origY: clampedY,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const moveDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = dragRef.current;
    if (!ds || ds.pointerId !== e.pointerId) return;
    e.stopPropagation();
    setPos({
      x: ds.origX + (e.clientX - ds.startX),
      y: ds.origY + (e.clientY - ds.startY),
    });
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = dragRef.current;
    if (!ds || ds.pointerId !== e.pointerId) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
  };

  const cmSpacingPx = 10 * pxPerMmScaled;
  const cmLabelStride = cmSpacingPx < 28 ? 2 : 1;

  const handleScaleMeasure = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const offsetPx = isHorizontal
      ? e.clientX - rect.left - padPx
      : e.clientY - rect.top - padPx;
    const rawMm = Math.max(0, Math.min(totalMm, offsetPx / pxPerMmScaled));
    setMeasureMm(Math.round(rawMm * 2) / 2);
  };

  return (
    <div
      role="region"
      aria-label="On-screen centimetre ruler"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="absolute z-30 select-none rounded border shadow-[0_6px_20px_rgba(15,23,42,0.18)]"
      style={{
        left: `${clampedX}px`,
        top: `${clampedY}px`,
        backgroundColor: `${palette.surfaceBg}F2`,
        borderColor: palette.borderColor,
        color: palette.textPrimary,
      }}
    >
      {/* Ruler handle & info bar */}
      <div
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className="flex cursor-grab items-center justify-between gap-2 border-b px-2 py-1 text-[11px] font-bold active:cursor-grabbing"
        style={{
          backgroundColor: palette.surfaceAltBg,
          borderColor: palette.borderColor,
        }}
      >
        <div className="flex items-center gap-1.5 whitespace-nowrap tabular-nums">
          <GripHorizontal className="h-3.5 w-3.5 shrink-0" style={{ color: palette.textMuted }} aria-hidden="true" />
          <span>
            {isHorizontal ? 'X' : 'Y'} ruler ({formatScaleShort(activeScale)})
          </span>
          <span style={{ color: palette.accent }}>
            · 1 cm = {formatCleanNumber(unitsPerCm)} {Math.abs(unitsPerCm - 1) < 1e-9 ? 'unit' : 'units'}
          </span>
          {measureMm !== null && (
            <span style={{ color: palette.textMuted }}>
              · {formatCleanNumber(measureMm / 10)} cm = {formatCleanNumber((measureMm / 10) * unitsPerCm)} u
            </span>
          )}
        </div>

        <div className="flex items-center gap-1" onPointerDown={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setRulerOrientation(isHorizontal ? 'vertical' : 'horizontal')}
            title={`Switch to ${isHorizontal ? 'vertical (Y-axis)' : 'horizontal (X-axis)'} ruler`}
            aria-label="Rotate ruler"
            className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded border px-1.5 hover:opacity-80"
            style={{ borderColor: palette.borderColor, backgroundColor: palette.surfaceBg }}
          >
            <RotateCw className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setRulerVisible(false)}
            title="Hide ruler"
            aria-label="Hide ruler"
            className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded border px-1.5 hover:opacity-80"
            style={{ borderColor: palette.borderColor, backgroundColor: palette.surfaceBg }}
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Centimetre + graph-unit graduation surface */}
      <div
        onPointerMove={handleScaleMeasure}
        onPointerDown={handleScaleMeasure}
        onPointerLeave={() => setMeasureMm(null)}
        className="relative cursor-crosshair overflow-hidden"
        style={
          isHorizontal
            ? { width: `${bodyPx + padPx * 2}px`, height: '56px' }
            : { width: '92px', height: `${bodyPx + padPx * 2}px` }
        }
      >
        <svg
          width={isHorizontal ? bodyPx + padPx * 2 : 92}
          height={isHorizontal ? 56 : bodyPx + padPx * 2}
          className="block"
        >
          {Array.from({ length: totalMm + 1 }, (_, mm) => {
            const isCm = mm % 10 === 0;
            const isHalfCm = mm % 5 === 0 && !isCm;
            const posPx = padPx + mm * pxPerMmScaled;
            const cmVal = mm / 10;
            const showText = isCm && cmVal % cmLabelStride === 0;
            const unitsAtCm = cmVal * unitsPerCm;
            const tickSize = isCm ? 16 : isHalfCm ? 11 : 6;

            if (isHorizontal) {
              return (
                <g key={mm}>
                  <line
                    x1={posPx}
                    y1={0}
                    x2={posPx}
                    y2={tickSize}
                    stroke={isCm ? palette.inkColor : palette.textMuted}
                    strokeWidth={isCm ? 1.4 : 0.8}
                  />
                  {showText && (
                    <>
                      <text
                        x={posPx}
                        y={30}
                        textAnchor="middle"
                        fontSize={10}
                        fontWeight={700}
                        fill={palette.inkColor}
                        style={{ fontVariantNumeric: 'tabular-nums' }}
                      >
                        {`${cmVal}`}
                      </text>
                      <text
                        x={posPx}
                        y={45}
                        textAnchor="middle"
                        fontSize={9.5}
                        fontWeight={600}
                        fill={palette.accent}
                        style={{ fontVariantNumeric: 'tabular-nums' }}
                      >
                        {`${formatCleanNumber(unitsAtCm)}u`}
                      </text>
                    </>
                  )}
                </g>
              );
            }

            return (
              <g key={mm}>
                <line
                  x1={0}
                  y1={posPx}
                  x2={tickSize}
                  y2={posPx}
                  stroke={isCm ? palette.inkColor : palette.textMuted}
                  strokeWidth={isCm ? 1.4 : 0.8}
                />
                {showText && (
                  <text
                    x={22}
                    y={posPx + 3.5}
                    textAnchor="start"
                    fontSize={10}
                    fontWeight={600}
                    fill={palette.inkColor}
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {`${cmVal} cm · `}
                    <tspan fill={palette.accent} fontWeight={700}>
                      {`${formatCleanNumber(unitsAtCm)}u`}
                    </tspan>
                  </text>
                )}
              </g>
            );
          })}

          {/* Interactive measurement cursor line */}
          {measureMm !== null && (
            <line
              x1={isHorizontal ? padPx + measureMm * pxPerMmScaled : 0}
              y1={isHorizontal ? 0 : padPx + measureMm * pxPerMmScaled}
              x2={isHorizontal ? padPx + measureMm * pxPerMmScaled : 92}
              y2={isHorizontal ? 56 : padPx + measureMm * pxPerMmScaled}
              stroke={palette.accent}
              strokeWidth={1.5}
              strokeDasharray="3 2"
            />
          )}
        </svg>
      </div>
    </div>
  );
}
