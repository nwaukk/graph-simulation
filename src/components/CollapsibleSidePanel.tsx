import { useEffect, useRef, type ReactNode } from 'react';
import { ChevronRight, X } from 'lucide-react';
import type { ThemePalette } from '../core/themes';

export interface SidePanelTabItem {
  id: string;
  label: string;
  icon: ReactNode;
  badge?: number;
}

interface CollapsibleSidePanelProps {
  tabs: ReadonlyArray<SidePanelTabItem>;
  activeTabId: string;
  isOpen: boolean;
  widthPx: number;
  palette: ThemePalette;
  ariaLabel: string;
  onSelectTab: (tabId: string) => void;
  onToggleOpen: (open: boolean) => void;
  onResizeWidth: (widthPx: number) => void;
  children: ReactNode;
}

export function CollapsibleSidePanel({
  tabs,
  activeTabId,
  isOpen,
  widthPx,
  palette,
  ariaLabel,
  onSelectTab,
  onToggleOpen,
  onResizeWidth,
  children,
}: CollapsibleSidePanelProps) {
  const dragStartRef = useRef<{ startX: number; startWidth: number } | null>(null);

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragStartRef.current = { startX: e.clientX, startWidth: widthPx };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const dx = dragStartRef.current.startX - e.clientX;
    const nextWidth = Math.max(220, Math.min(440, dragStartRef.current.startWidth + dx));
    onResizeWidth(nextWidth);
  };

  const handleResizePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    dragStartRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && window.innerWidth < 768) {
        e.preventDefault();
        onToggleOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onToggleOpen]);

  if (!isOpen) {
    return (
      <aside
        aria-label={`${ariaLabel} (collapsed)`}
        onPointerDown={(e) => e.stopPropagation()}
        className="hidden md:flex w-10 shrink-0 flex-col items-center gap-1.5 border-l py-2"
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        }}
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              onSelectTab(tab.id);
              onToggleOpen(true);
            }}
            title={`Open ${tab.label}`}
            aria-label={`Open ${tab.label}`}
            className="relative inline-flex h-8 w-8 items-center justify-center rounded border hover:opacity-90"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            {tab.icon}
            {typeof tab.badge === 'number' && tab.badge > 0 && (
              <span
                className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold tabular-nums"
                style={{
                  backgroundColor: palette.accent,
                  color: palette.accentContrast,
                }}
              >
                {tab.badge > 99 ? '99+' : tab.badge}
              </span>
            )}
          </button>
        ))}
      </aside>
    );
  }

  const panelInner = (
    <>
      <div
        className="flex shrink-0 items-center justify-between gap-1 border-b px-1.5 py-1.5"
        style={{ borderColor: palette.borderColor }}
      >
        <div
          role="tablist"
          aria-label={ariaLabel}
          className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
        >
          {tabs.map((tab) => {
            const selected = tab.id === activeTab?.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => onSelectTab(tab.id)}
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded border px-2 text-xs font-bold transition-colors hover:opacity-90"
                style={
                  selected
                    ? {
                        backgroundColor: palette.accent,
                        borderColor: palette.accent,
                        color: palette.accentContrast,
                      }
                    : {
                        backgroundColor: palette.surfaceAltBg,
                        borderColor: palette.borderColor,
                        color: palette.textPrimary,
                      }
                }
              >
                {tab.icon}
                <span>{tab.label}</span>
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span className="tabular-nums opacity-85">({tab.badge})</span>
                )}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => onToggleOpen(false)}
          title="Collapse side panel"
          aria-label="Collapse side panel"
          className="inline-flex h-11 w-11 md:h-8 md:w-8 shrink-0 items-center justify-center rounded hover:opacity-80"
          style={{ color: palette.textMuted }}
        >
          <ChevronRight className="hidden md:block h-4 w-4" aria-hidden="true" />
          <X className="md:hidden h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
    </>
  );

  return (
    <>
      {/* Desktop / Tablet docked side panel */}
      <aside
        aria-label={ariaLabel}
        onPointerDown={(e) => e.stopPropagation()}
        className="relative hidden md:flex h-full shrink-0 flex-col border-l"
        style={{
          width: `${widthPx}px`,
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        }}
      >
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize side panel"
          onPointerDown={handleResizePointerDown}
          onPointerMove={handleResizePointerMove}
          onPointerUp={handleResizePointerUp}
          onPointerCancel={handleResizePointerUp}
          className="absolute inset-y-0 left-0 z-10 w-1.5 cursor-col-resize hover:bg-[#1F5FBF]/30"
        />
        {panelInner}
      </aside>

      {/* Phone bottom sheet */}
      <div className="md:hidden">
        <div
          className="fixed inset-0 z-[54] bg-black/35"
          onPointerDown={(e) => {
            e.stopPropagation();
            onToggleOpen(false);
          }}
        />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed inset-x-0 bottom-0 z-[55] flex max-h-[68vh] flex-col rounded-t-lg border-t shadow-[0_-10px_28px_rgba(15,23,42,0.28)]"
          style={{
            backgroundColor: palette.surfaceBg,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          {panelInner}
        </aside>
      </div>
    </>
  );
}
