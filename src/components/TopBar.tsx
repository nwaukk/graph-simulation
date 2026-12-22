import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  Columns2,
  FileText,
  Focus,
  Grid3x3,
  Menu,
  NotebookPen,
  PanelRight,
  Redo2,
  Search,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CatalogIcon } from '../core/catalogIcons';
import { computeAnchoredMenuRect, type ComputedMenuLayout } from '../core/menuPositioning';
import { resolveThemePalette } from '../core/themes';
import {
  TOP_MENU_META,
  TOP_MENU_ORDER,
  getTopMenuCommands,
  type TopMenuId,
} from '../core/toolCatalog';
import {
  WORKSPACE_LAYOUT_PRESETS,
  getPanelZoomPct,
  getViewPanelPrefs,
  resolveActivePanel,
  resolveActiveWorkspaceView,
  resolveLayoutPreset,
  type WorkspaceLayoutPresetId,
} from '../core/workspace';
import { useTopMenuCommandRunner } from '../features/dock/useTopMenuCommandRunner';
import { isDesktopBuild } from '../core/desktop';
import { IosInstallModal } from '../features/pwa/PwaStatusBar';
import { useAppStore } from '../state/useAppStore';

const PRESET_ICON_MAP: Record<WorkspaceLayoutPresetId, typeof Grid3x3> = {
  'graph-only': Grid3x3,
  'writing-only': NotebookPen,
  'reference-only': FileText,
  'graph-writing': Columns2,
  'reference-writing': Columns2,
  'reference-graph': Columns2,
  'graph-solver': Columns2,
};

interface TopBarProps {
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

export function TopBar({ isFullscreen, onToggleFullscreen }: TopBarProps) {
  const appearance = useAppStore((s) => s.appearance);
  const openMenuId = useAppStore((s) => s.openMenuId);
  const setOpenMenuId = useAppStore((s) => s.setOpenMenuId);
  const setFindToolOpen = useAppStore((s) => s.setFindToolOpen);
  const layout = useAppStore((s) => s.layout);
  const setLayoutPreset = useAppStore((s) => s.setLayoutPreset);
  const toggleFocusMode = useAppStore((s) => s.toggleFocusMode);
  const updateViewPanelPrefs = useAppStore((s) => s.updateViewPanelPrefs);
  const undo = useAppStore((s) => s.undo);
  const redo = useAppStore((s) => s.redo);
  const undoCount = useAppStore((s) => s.undoStack.length);
  const redoCount = useAppStore((s) => s.redoStack.length);
  const refUndoCount = useAppStore((s) => s.referenceUndoStack.length);
  const refRedoCount = useAppStore((s) => s.referenceRedoStack.length);
  const activePageKind = useAppStore((s) => s.activePageKind);
  const views = useAppStore((s) => s.views);
  const zoomPanelByFactor = useAppStore((s) => s.zoomPanelByFactor);
  const referenceDoc = useAppStore((s) => s.referenceDoc);
  const setReferenceViewState = useAppStore((s) => s.setReferenceViewState);

  const activePreset = resolveLayoutPreset(layout);
  const activeView = resolveActiveWorkspaceView(layout);
  const panelPrefs = getViewPanelPrefs(layout, activeView);
  const activePanelKind = resolveActivePanel(layout, activePageKind);
  const isRefActive = activePanelKind === 'reference';
  const focusMode = Boolean(layout.focusMode);
  const canUndo = isRefActive ? refUndoCount > 0 || undoCount > 0 : undoCount > 0 || refUndoCount > 0;
  const canRedo = isRefActive ? refRedoCount > 0 || redoCount > 0 : redoCount > 0 || refRedoCount > 0;
  const zoomTargetPanel: 'graph' | 'writing' = activePanelKind === 'writing' ? 'writing' : 'graph';
  const zoomPct = getPanelZoomPct(activePanelKind, views, referenceDoc?.zoom ?? 1);

  const handleZoomStep = (factor: number) => {
    if (isRefActive) {
      const current = referenceDoc?.zoom ?? 1;
      const next = Math.max(0.25, Math.min(4, Number((current * factor).toFixed(2))));
      setReferenceViewState({ zoom: next, fitMode: 'custom' });
      return;
    }
    zoomPanelByFactor(zoomTargetPanel, factor);
  };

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
  const triggerRefs = useRef<Partial<Record<TopMenuId, HTMLButtonElement | null>>>({});
  const mobileMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const mobileSheetRef = useRef<HTMLDivElement | null>(null);

  const [menuLayout, setMenuLayout] = useState<ComputedMenuLayout | null>(null);

  const activeTopMenu: TopMenuId | null = openMenuId?.startsWith('top:')
    ? (TOP_MENU_ORDER.find((id) => openMenuId === `top:${id}`) ?? null)
    : null;
  const mobileSheetOpen = openMenuId === 'top:mobile-all';

  // Position desktop portal menu cleanly inside viewport
  useLayoutEffect(() => {
    if (!activeTopMenu || typeof window === 'undefined') {
      setMenuLayout(null);
      return;
    }

    const updatePos = () => {
      const btn = triggerRefs.current[activeTopMenu];
      const rect = btn?.getBoundingClientRect() ?? {
        left: 12,
        top: 56,
        right: 120,
        bottom: 56,
        width: 108,
        height: 44,
      };
      const desktopMode = isDesktopBuild();
      const cmds = getTopMenuCommands(activeTopMenu).filter(
        (c) =>
          (c.id !== 'cmd-help-install-app' || installAvailable) &&
          ((c.id !== 'cmd-help-troubleshooting' && c.id !== 'cmd-help-about') || desktopMode),
      );
      setMenuLayout(
        computeAnchoredMenuRect({
          anchorRect: rect,
          menuSize: {
            width: 288,
            height: Math.min(480, 24 + cmds.length * 48),
          },
          viewport: { width: window.innerWidth, height: window.innerHeight },
          preferredSide: 'bottom',
          phoneBreakpointPx: 768,
          edgeMarginPx: 8,
          gapPx: 6,
        }),
      );
    };

    updatePos();
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [activeTopMenu, installAvailable]);

  // Outside click & Escape handling for both desktop dropdown & mobile bottom sheet
  useEffect(() => {
    if (!activeTopMenu && !mobileSheetOpen) return;

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (activeTopMenu && dropdownRef.current?.contains(target)) return;
      if (mobileSheetOpen && mobileSheetRef.current?.contains(target)) return;
      if (
        target instanceof HTMLElement &&
        target.closest('[data-topmenu-trigger="true"]')
      ) {
        return;
      }
      setOpenMenuId(null);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        const prevTop = activeTopMenu;
        const wasMobile = mobileSheetOpen;
        setOpenMenuId(null);
        if (prevTop) {
          triggerRefs.current[prevTop]?.focus();
        } else if (wasMobile) {
          mobileMenuBtnRef.current?.focus();
        }
      }
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeTopMenu, mobileSheetOpen, setOpenMenuId]);

  // Move focus to first menuitem when opening a desktop menu
  useEffect(() => {
    if (!activeTopMenu) return;
    requestAnimationFrame(() => {
      const first = dropdownRef.current?.querySelector<HTMLButtonElement>(
        '[role="menuitem"]',
      );
      first?.focus();
    });
  }, [activeTopMenu]);

  const moveAcrossTopMenus = (currentId: TopMenuId, delta: number) => {
    const idx = TOP_MENU_ORDER.indexOf(currentId);
    const nextId =
      TOP_MENU_ORDER[(idx + delta + TOP_MENU_ORDER.length) % TOP_MENU_ORDER.length];
    if (activeTopMenu !== null) {
      setOpenMenuId(`top:${nextId}`);
    } else {
      triggerRefs.current[nextId]?.focus();
    }
  };

  const renderDesktopMenuPortal = () => {
    if (!activeTopMenu || !menuLayout || typeof document === 'undefined') return null;

    const menuMeta = TOP_MENU_META[activeTopMenu];
    const desktopMode = isDesktopBuild();
    const commands = getTopMenuCommands(activeTopMenu).filter(
      (c) =>
        (c.id !== 'cmd-help-install-app' || installAvailable) &&
        ((c.id !== 'cmd-help-troubleshooting' && c.id !== 'cmd-help-about') || desktopMode),
    );

    const handleDropdownKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      const items = Array.from(
        dropdownRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [],
      );
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        moveAcrossTopMenus(activeTopMenu, 1);
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        moveAcrossTopMenus(activeTopMenu, -1);
        return;
      }
      if (items.length === 0) return;
      const idx = items.findIndex((el) => el === document.activeElement);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        items[(idx + 1) % items.length].focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        items[(idx - 1 + items.length) % items.length].focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        items[0].focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        items[items.length - 1].focus();
      }
    };

    return createPortal(
      <div
        ref={dropdownRef}
        data-menu-portal="true"
        role="menu"
        aria-label={`${menuMeta.label} menu`}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={handleDropdownKeyDown}
        className="fixed z-[60] flex flex-col overflow-y-auto rounded border p-1 shadow-[0_12px_32px_rgba(15,23,42,0.24)]"
        style={{
          left: `${menuLayout.left}px`,
          top: `${menuLayout.top}px`,
          width: `${menuLayout.width}px`,
          maxHeight: `${menuLayout.maxHeight}px`,
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        }}
      >
        {commands.map((cmd, idx) => {
          const active = isCommandActive(cmd.id);
          return (
            <div key={cmd.id}>
              {cmd.dividerBefore && idx > 0 && (
                <div
                  role="separator"
                  className="my-1 border-t"
                  style={{ borderColor: palette.borderColor }}
                />
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => void runCommand(cmd.id)}
                title={cmd.description}
                className="flex min-h-[44px] w-full items-center gap-2.5 rounded px-2.5 py-1.5 text-left text-xs font-bold hover:opacity-85"
                style={
                  active
                    ? {
                        backgroundColor: palette.surfaceAltBg,
                        color: palette.accent,
                      }
                    : { color: palette.textPrimary }
                }
              >
                <CatalogIcon id={cmd.icon} className="h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{cmd.label}</span>
                {active && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                {cmd.shortcut && (
                  <kbd
                    className="shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-bold"
                    style={{
                      backgroundColor: palette.surfaceAltBg,
                      borderColor: palette.borderColor,
                      color: palette.textMuted,
                    }}
                  >
                    {cmd.shortcut}
                  </kbd>
                )}
              </button>
            </div>
          );
        })}
      </div>,
      document.body,
    );
  };

  const renderMobileMenuSheetPortal = () => {
    if (!mobileSheetOpen || typeof document === 'undefined') return null;

    return createPortal(
      <>
        <div
          data-menu-portal="true"
          className="fixed inset-0 z-[59] bg-black/35"
          onPointerDown={(e) => {
            e.stopPropagation();
            setOpenMenuId(null);
          }}
        />
        <div
          ref={mobileSheetRef}
          data-menu-portal="true"
          role="dialog"
          aria-modal="true"
          aria-label="GraphBook Pro menus"
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed inset-x-0 bottom-0 z-[60] flex max-h-[82vh] flex-col rounded-t-lg border-t shadow-[0_-12px_32px_rgba(15,23,42,0.28)]"
          style={{
            backgroundColor: palette.surfaceBg,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          <div
            className="flex shrink-0 items-center justify-between border-b px-4 py-2.5"
            style={{ borderColor: palette.borderColor }}
          >
            <span className="text-sm font-bold">Menu — All Commands</span>
            <button
              type="button"
              onClick={() => {
                setOpenMenuId(null);
                mobileMenuBtnRef.current?.focus();
              }}
              aria-label="Close menu"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
              style={{ color: palette.textMuted }}
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
            {TOP_MENU_ORDER.map((menuId) => {
              const meta = TOP_MENU_META[menuId];
              const desktopMode = isDesktopBuild();
              const commands = getTopMenuCommands(menuId).filter(
                (c) =>
                  (c.id !== 'cmd-help-install-app' || installAvailable) &&
                  ((c.id !== 'cmd-help-troubleshooting' && c.id !== 'cmd-help-about') || desktopMode),
              );
              return (
                <section
                  key={menuId}
                  className="rounded border p-2"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                  }}
                >
                  <h3
                    className="mb-1.5 px-1 text-xs font-bold uppercase tracking-wide"
                    style={{ color: palette.accent }}
                  >
                    {meta.label}
                  </h3>
                  <div className="space-y-1">
                    {commands.map((cmd) => {
                      const active = isCommandActive(cmd.id);
                      return (
                        <button
                          key={cmd.id}
                          type="button"
                          onClick={() => void runCommand(cmd.id)}
                          className="flex min-h-[44px] w-full items-center gap-2.5 rounded border px-2.5 py-1.5 text-left text-xs font-bold"
                          style={
                            active
                              ? {
                                  backgroundColor: palette.accent,
                                  borderColor: palette.accent,
                                  color: palette.accentContrast,
                                }
                              : {
                                  backgroundColor: palette.surfaceBg,
                                  borderColor: palette.borderColor,
                                  color: palette.textPrimary,
                                }
                          }
                        >
                          <CatalogIcon id={cmd.icon} className="h-4 w-4 shrink-0" />
                          <span className="min-w-0 flex-1 truncate">{cmd.label}</span>
                          {active && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      </>,
      document.body,
    );
  };

  return (
    <header
      onPointerDown={(e) => e.stopPropagation()}
      className="flex h-14 shrink-0 items-center justify-between gap-2 border-b px-2.5 sm:px-4"
      style={{
        backgroundColor: palette.surfaceBg,
        borderColor: palette.borderColor,
        color: palette.textPrimary,
      }}
    >
      {/* Zone 1: Brand title */}
      <span className="shrink-0 whitespace-nowrap text-base sm:text-lg font-bold tracking-tight">
        GraphBook Pro
      </span>

      {/* Zone 2: Desktop / Tablet 6 Top Menus */}
      <nav
        aria-label="Main menu bar"
        role="menubar"
        className="hidden md:flex min-w-0 items-center gap-0.5 overflow-x-auto"
      >
        {TOP_MENU_ORDER.map((menuId) => {
          const meta = TOP_MENU_META[menuId];
          const isOpen = activeTopMenu === menuId;
          return (
            <button
              key={menuId}
              ref={(el) => {
                triggerRefs.current[menuId] = el;
              }}
              type="button"
              role="menuitem"
              data-topmenu-trigger="true"
              aria-haspopup="menu"
              aria-expanded={isOpen}
              onClick={() => setOpenMenuId(isOpen ? null : `top:${menuId}`)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  moveAcrossTopMenus(menuId, 1);
                } else if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  moveAcrossTopMenus(menuId, -1);
                } else if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setOpenMenuId(`top:${menuId}`);
                }
              }}
              title={meta.description}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 whitespace-nowrap rounded border px-2 text-xs font-bold transition-colors hover:opacity-85"
              style={
                isOpen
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
              <span className="hidden xl:inline">{meta.label}</span>
              <span className="xl:hidden">{meta.shortLabel}</span>
              <ChevronDown className="h-3 w-3 opacity-80" aria-hidden="true" />
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Segmented Layout Switcher (all single & split views) */}
      <div
        role="tablist"
        aria-label="Workspace layouts"
        className="hidden md:flex min-w-0 shrink items-center overflow-x-auto rounded border p-0.5"
        style={{
          backgroundColor: palette.surfaceAltBg,
          borderColor: palette.borderColor,
        }}
      >
        {WORKSPACE_LAYOUT_PRESETS.map((item) => {
          const Icon = PRESET_ICON_MAP[item.id];
          const active = activePreset === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setLayoutPreset(item.id)}
              title={`${item.label}${item.shortcut ? ` (${item.shortcut})` : ''}`}
              aria-label={`${item.label}${item.shortcut ? ` (${item.shortcut})` : ''}`}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1 whitespace-nowrap rounded px-1.5 lg:px-2 text-xs font-bold transition-colors hover:opacity-90"
              style={
                active
                  ? {
                      backgroundColor: palette.accent,
                      color: palette.accentContrast,
                    }
                  : {
                      color: palette.textPrimary,
                    }
              }
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline">{item.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Zone 4: Undo/Redo, Zoom, Focus, Find a tool (Ctrl+K) + Mobile Single Menu Button */}
      <div className="flex shrink-0 items-center gap-1">
        <div className="hidden sm:flex items-center gap-0.5">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo (Ctrl+Z)"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded border hover:opacity-85 disabled:opacity-40"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            aria-label="Redo (Ctrl+Y)"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded border hover:opacity-85 disabled:opacity-40"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            <Redo2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="hidden xl:flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => handleZoomStep(0.85)}
            title="Zoom out (−)"
            aria-label="Zoom out"
            className="inline-flex min-h-[44px] min-w-[36px] items-center justify-center rounded border hover:opacity-85"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span
            className="min-w-[42px] text-center text-xs font-bold tabular-nums"
            style={{ color: palette.textMuted }}
            aria-label={`Zoom ${zoomPct} percent`}
          >
            {zoomPct}%
          </span>
          <button
            type="button"
            onClick={() => handleZoomStep(1.18)}
            title="Zoom in (+)"
            aria-label="Zoom in"
            className="inline-flex min-h-[44px] min-w-[36px] items-center justify-center rounded border hover:opacity-85"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={toggleFocusMode}
          aria-pressed={focusMode}
          title={focusMode ? 'Exit focus mode (F)' : 'Focus mode — hide panels (F)'}
          aria-label={focusMode ? 'Exit focus mode' : 'Enter focus mode'}
          className="hidden sm:inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded border hover:opacity-85"
          style={
            focusMode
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
          <Focus className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() =>
            updateViewPanelPrefs(activeView, { sidePanelOpen: !panelPrefs.sidePanelOpen })
          }
          aria-pressed={panelPrefs.sidePanelOpen}
          title={panelPrefs.sidePanelOpen ? 'Hide side panel' : 'Show side panel'}
          aria-label={panelPrefs.sidePanelOpen ? 'Hide side panel' : 'Show side panel'}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded border px-2 text-xs font-bold hover:opacity-85"
          style={
            panelPrefs.sidePanelOpen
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
          <PanelRight className="h-4 w-4" aria-hidden="true" />
          <span className="hidden 2xl:inline">Panel</span>
        </button>

        <button
          type="button"
          onClick={() => setFindToolOpen(true)}
          title="Find a tool or command (Ctrl+K)"
          aria-label="Find a tool or command (Ctrl+K)"
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded border px-2 text-xs font-bold hover:opacity-85"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="hidden 2xl:inline">Find a tool</span>
        </button>

        <button
          ref={mobileMenuBtnRef}
          type="button"
          data-topmenu-trigger="true"
          onClick={() =>
            setOpenMenuId(mobileSheetOpen ? null : 'top:mobile-all')
          }
          aria-haspopup="dialog"
          aria-expanded={mobileSheetOpen}
          aria-label="Open menu"
          className="md:hidden inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded border px-3 text-xs font-bold"
          style={
            mobileSheetOpen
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
          <Menu className="h-4 w-4" aria-hidden="true" />
          <span>Menu</span>
        </button>
      </div>

      {renderDesktopMenuPortal()}
      {renderMobileMenuSheetPortal()}
      <IosInstallModal
        open={iosInstallOpen}
        onClose={() => setIosInstallOpen(false)}
      />
    </header>
  );
}
