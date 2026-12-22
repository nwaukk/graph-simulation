import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Search, Star, X } from 'lucide-react';
import { CatalogIcon } from '../../core/catalogIcons';
import { resolveThemePalette } from '../../core/themes';
import {
  MAX_PINNED_TOOLS,
  resolveActiveDockToolId,
  searchToolAndCommandCatalog,
  type CatalogSearchResult,
} from '../../core/toolCatalog';
import { useAppStore } from '../../state/useAppStore';
import { isDesktopBuild } from '../../core/desktop';
import { IosInstallModal } from '../pwa/PwaStatusBar';
import { useTopMenuCommandRunner } from './useTopMenuCommandRunner';

interface FindToolPaletteProps {
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

export function FindToolPalette({
  isFullscreen,
  onToggleFullscreen,
}: FindToolPaletteProps) {
  const findToolOpen = useAppStore((s) => s.findToolOpen);
  const setFindToolOpen = useAppStore((s) => s.setFindToolOpen);
  const appearance = useAppStore((s) => s.appearance);
  const dock = useAppStore((s) => s.dock);
  const activeTool = useAppStore((s) => s.activeTool);
  const selectionMode = useAppStore((s) => s.selectionMode);
  const inkSettings = useAppStore((s) => s.inkSettings);
  const shapeSettings = useAppStore((s) => s.shapeSettings);
  const activeMathsTool = useAppStore((s) => s.activeMathsTool);
  const tangentToolState = useAppStore((s) => s.tangentToolState);
  const activateDockTool = useAppStore((s) => s.activateDockTool);
  const togglePinnedTool = useAppStore((s) => s.togglePinnedTool);

  const {
    runCommand,
    isCommandActive,
    installAvailable,
    iosInstallOpen,
    setIosInstallOpen,
  } = useTopMenuCommandRunner({
    isFullscreen,
    onToggleFullscreen,
  });

  const palette = resolveThemePalette(appearance);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const priorFocusRef = useRef<HTMLElement | null>(null);

  const [query, setQuery] = useState('');
  const [highlightIndex, setHighlightIndex] = useState(0);

  const activeDockToolId = resolveActiveDockToolId({
    activeTool,
    selectionMode,
    penStyle: inkSettings.penStyle,
    eraserMode: inkSettings.eraserMode,
    shapeType: shapeSettings.shapeType,
    activeMathsTool,
    tangentShowTangent: tangentToolState.showTangent,
    tangentShowNormal: tangentToolState.showNormal,
  });

  const results = useMemo(
    () =>
      searchToolAndCommandCatalog(query, {
        installAvailable,
        desktopAvailable: isDesktopBuild(),
      }),
    [installAvailable, query],
  );

  useEffect(() => {
    setHighlightIndex(0);
  }, [query]);

  useEffect(() => {
    if (findToolOpen) {
      priorFocusRef.current = document.activeElement as HTMLElement | null;
      setQuery('');
      setHighlightIndex(0);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    } else if (priorFocusRef.current && document.body.contains(priorFocusRef.current)) {
      const target = priorFocusRef.current;
      priorFocusRef.current = null;
      target.focus();
    }
  }, [findToolOpen]);

  useEffect(() => {
    if (!findToolOpen || !listRef.current) return;
    const row = listRef.current.querySelector<HTMLElement>(
      `[data-palette-index="${highlightIndex}"]`,
    );
    row?.scrollIntoView({ block: 'nearest' });
  }, [findToolOpen, highlightIndex]);

  const closePalette = () => {
    setFindToolOpen(false);
  };

  const executeResult = (item: CatalogSearchResult) => {
    setFindToolOpen(false);
    if (item.kind === 'dock-tool') {
      activateDockTool(item.entry.id);
    } else {
      void runCommand(item.entry.id);
    }
  };

  if (!findToolOpen || typeof document === 'undefined') {
    return (
      <IosInstallModal
        open={iosInstallOpen}
        onClose={() => setIosInstallOpen(false)}
      />
    );
  }

  return (
    <>
      {createPortal(
        <div
          data-menu-portal="true"
          role="presentation"
          className="fixed inset-0 z-[70] flex items-start justify-center bg-black/40 p-3 pt-12 sm:p-6 sm:pt-16"
          onPointerDown={(e) => {
            e.stopPropagation();
            if (e.target === e.currentTarget) {
              closePalette();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="find-tool-title"
            className="flex max-h-[80vh] w-full max-w-xl flex-col overflow-hidden rounded border shadow-[0_16px_40px_rgba(15,23,42,0.28)]"
            style={{
              backgroundColor: palette.surfaceBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                closePalette();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setHighlightIndex((idx) =>
                  results.length === 0 ? 0 : (idx + 1) % results.length,
                );
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setHighlightIndex((idx) =>
                  results.length === 0 ? 0 : (idx - 1 + results.length) % results.length,
                );
              } else if (e.key === 'Home') {
                e.preventDefault();
                setHighlightIndex(0);
              } else if (e.key === 'End' && results.length > 0) {
                e.preventDefault();
                setHighlightIndex(results.length - 1);
              } else if (e.key === 'Enter' && results[highlightIndex]) {
                e.preventDefault();
                executeResult(results[highlightIndex]);
              }
            }}
          >
            <div
              className="flex items-center gap-2 border-b px-3 py-2.5"
              style={{ borderColor: palette.borderColor }}
            >
              <Search
                className="h-4 w-4 shrink-0"
                style={{ color: palette.accent }}
                aria-hidden="true"
              />
              <h2 id="find-tool-title" className="sr-only">
                Find a tool or command
              </h2>
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Find a tool, instrument, solver, scale or command…"
                aria-label="Search tools and commands"
                className="min-h-[44px] flex-1 bg-transparent text-sm outline-none placeholder:opacity-65"
                style={{ color: palette.textPrimary }}
              />
              <kbd
                className="hidden sm:inline-block rounded border px-1.5 py-0.5 text-[11px] font-bold"
                style={{
                  backgroundColor: palette.surfaceAltBg,
                  borderColor: palette.borderColor,
                  color: palette.textMuted,
                }}
              >
                Esc
              </kbd>
              <button
                type="button"
                onClick={closePalette}
                aria-label="Close Find a tool"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
                style={{ color: palette.textMuted }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div
              ref={listRef}
              role="listbox"
              aria-label="Matching tools and commands"
              className="flex-1 overflow-y-auto p-1.5"
            >
              {results.length === 0 ? (
                <div
                  className="px-4 py-8 text-center text-sm"
                  style={{ color: palette.textMuted }}
                >
                  No built tool or command matches &ldquo;{query.trim()}&rdquo;.
                </div>
              ) : (
                results.map((item, idx) => {
                  const highlighted = idx === highlightIndex;
                  const isDock = item.kind === 'dock-tool';
                  const isActive = isDock
                    ? activeDockToolId === item.entry.id
                    : isCommandActive(item.entry.id);
                  const isPinned = isDock && dock.pinnedTools.includes(item.entry.id);
                  const pinLimitReached =
                    !isPinned && dock.pinnedTools.length >= MAX_PINNED_TOOLS;

                  return (
                    <div
                      key={item.entry.id}
                      data-palette-index={idx}
                      className="flex items-center gap-1 rounded"
                      style={{
                        backgroundColor: highlighted ? palette.surfaceAltBg : 'transparent',
                      }}
                    >
                      <button
                        type="button"
                        role="option"
                        aria-selected={highlighted}
                        onMouseEnter={() => setHighlightIndex(idx)}
                        onClick={() => executeResult(item)}
                        className="flex min-h-[44px] flex-1 items-center gap-2.5 rounded px-2.5 py-1.5 text-left"
                      >
                        <span
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border"
                          style={
                            isActive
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
                          <CatalogIcon id={item.entry.icon} className="h-4 w-4" />
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5 text-sm font-bold">
                            <span className="truncate">{item.entry.label}</span>
                            {isActive && (
                              <Check
                                className="h-3.5 w-3.5 shrink-0"
                                style={{ color: palette.accent }}
                                aria-hidden="true"
                              />
                            )}
                          </span>
                          <span
                            className="block truncate text-xs"
                            style={{ color: palette.textMuted }}
                          >
                            {item.entry.description}
                          </span>
                        </span>

                        <span
                          className="hidden sm:inline-block shrink-0 rounded border px-1.5 py-0.5 text-[11px] font-bold"
                          style={{
                            backgroundColor: palette.surfaceAltBg,
                            borderColor: palette.borderColor,
                            color: palette.textMuted,
                          }}
                        >
                          {isDock ? item.groupLabel : item.menuLabel}
                        </span>

                        {item.entry.shortcut && (
                          <kbd
                            className="shrink-0 rounded border px-1.5 py-0.5 text-[11px] font-bold"
                            style={{
                              backgroundColor: palette.surfaceBg,
                              borderColor: palette.borderColor,
                              color: palette.textPrimary,
                            }}
                          >
                            {item.entry.shortcut}
                          </kbd>
                        )}
                      </button>

                      {isDock && (
                        <button
                          type="button"
                          disabled={pinLimitReached}
                          onClick={(e) => {
                            e.stopPropagation();
                            togglePinnedTool(item.entry.id);
                          }}
                          title={
                            isPinned
                              ? `Unpin ${item.entry.label}`
                              : pinLimitReached
                                ? `Maximum ${MAX_PINNED_TOOLS} pinned favourites reached`
                                : `Pin ${item.entry.label} to dock`
                          }
                          aria-label={
                            isPinned
                              ? `Unpin ${item.entry.label}`
                              : `Pin ${item.entry.label} to dock`
                          }
                          aria-pressed={isPinned}
                          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded hover:opacity-80 disabled:opacity-30"
                          style={{
                            color: isPinned ? palette.accent : palette.textMuted,
                          }}
                        >
                          <Star
                            className="h-4 w-4"
                            fill={isPinned ? 'currentColor' : 'none'}
                            aria-hidden="true"
                          />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div
              className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 text-[11px]"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
                color: palette.textMuted,
              }}
            >
              <span>↑↓ Move · Enter Open tool · ★ Pin up to {MAX_PINNED_TOOLS} favourites</span>
              <span className="tabular-nums">{results.length} tools &amp; commands</span>
            </div>
          </div>
        </div>,
        document.body,
      )}
      <IosInstallModal
        open={iosInstallOpen}
        onClose={() => setIosInstallOpen(false)}
      />
    </>
  );
}
