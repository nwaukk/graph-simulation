import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Menu, Search, X } from 'lucide-react';
import { CatalogIcon } from '../core/catalogIcons';
import { computeAnchoredMenuRect, type ComputedMenuLayout } from '../core/menuPositioning';
import { resolveThemePalette } from '../core/themes';
import {
  TOP_MENU_META,
  TOP_MENU_ORDER,
  getTopMenuCommands,
  type TopMenuId,
} from '../core/toolCatalog';
import { useTopMenuCommandRunner } from '../features/dock/useTopMenuCommandRunner';
import { IosInstallModal } from '../features/pwa/PwaStatusBar';
import { useAppStore } from '../state/useAppStore';

interface TopBarProps {
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

export function TopBar({ isFullscreen, onToggleFullscreen }: TopBarProps) {
  const appearance = useAppStore((s) => s.appearance);
  const openMenuId = useAppStore((s) => s.openMenuId);
  const setOpenMenuId = useAppStore((s) => s.setOpenMenuId);
  const setFindToolOpen = useAppStore((s) => s.setFindToolOpen);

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
      const cmds = getTopMenuCommands(activeTopMenu).filter(
        (c) => c.id !== 'cmd-help-install-app' || installAvailable,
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
    const commands = getTopMenuCommands(activeTopMenu).filter(
      (c) => c.id !== 'cmd-help-install-app' || installAvailable,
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
              const commands = getTopMenuCommands(menuId).filter(
                (c) => c.id !== 'cmd-help-install-app' || installAvailable,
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
        className="hidden md:flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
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
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 whitespace-nowrap rounded border px-2.5 text-xs font-bold transition-colors hover:opacity-85"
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
              <span className="hidden lg:inline">{meta.label}</span>
              <span className="lg:hidden">{meta.shortLabel}</span>
              <ChevronDown className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Find a tool (Ctrl+K) + Mobile Single Menu Button */}
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => setFindToolOpen(true)}
          title="Find a tool or command (Ctrl+K)"
          aria-label="Find a tool or command (Ctrl+K)"
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded border px-2.5 text-xs font-bold hover:opacity-85"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Find a tool</span>
          <kbd
            className="hidden lg:inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold"
            style={{
              backgroundColor: palette.surfaceBg,
              borderColor: palette.borderColor,
              color: palette.textMuted,
            }}
          >
            Ctrl+K
          </kbd>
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
