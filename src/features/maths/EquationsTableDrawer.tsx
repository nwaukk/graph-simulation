import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Minimize2,
  Move,
  PanelRight,
  Sigma,
  Table2,
  X,
} from 'lucide-react';
import { resolveThemePalette } from '../../core/themes';
import { clampFloatingDockPosition } from '../../core/workspace';
import { useAppStore } from '../../state/useAppStore';
import { DataTablePanel } from './DataTablePanel';
import { EquationsPanel } from './EquationsPanel';

export function EquationsTableDrawer() {
  const notebook = useAppStore((s) => s.notebook);
  const appearance = useAppStore((s) => s.appearance);
  const dataDrawerOpen = useAppStore((s) => s.dataDrawerOpen);
  const dataDrawerTab = useAppStore((s) => s.dataDrawerTab);
  const dataDrawerMode = useAppStore((s) => s.dataDrawerMode);
  const dataDrawerCollapsed = useAppStore((s) => s.dataDrawerCollapsed);
  const dataDrawerFloatingPos = useAppStore((s) => s.dataDrawerFloatingPos);

  const setDataDrawerOpen = useAppStore((s) => s.setDataDrawerOpen);
  const setDataDrawerTab = useAppStore((s) => s.setDataDrawerTab);
  const setDataDrawerMode = useAppStore((s) => s.setDataDrawerMode);
  const setDataDrawerCollapsed = useAppStore((s) => s.setDataDrawerCollapsed);
  const setDataDrawerFloatingPos = useAppStore((s) => s.setDataDrawerFloatingPos);
  const updateDataTable = useAppStore((s) => s.updateDataTable);

  const palette = resolveThemePalette(appearance);
  const graphPage = notebook.pages.find((p) => p.kind === 'graph');

  const floatingRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const isFloating = dataDrawerMode === 'floating';

  const clampFloating = () => {
    if (!floatingRef.current || useAppStore.getState().dataDrawerMode !== 'floating') return;
    const rect = floatingRef.current.getBoundingClientRect();
    const cur = useAppStore.getState().dataDrawerFloatingPos;
    const clamped = clampFloatingDockPosition(
      cur,
      { width: rect.width, height: rect.height },
      { width: window.innerWidth, height: window.innerHeight, topInsetPx: 64, edgeMarginPx: 8 },
    );
    if (clamped.x !== cur.x || clamped.y !== cur.y) {
      setDataDrawerFloatingPos(clamped);
    }
  };

  useLayoutEffect(() => {
    if (dataDrawerOpen && isFloating) {
      clampFloating();
    }
  });

  useEffect(() => {
    if (!dataDrawerOpen || !isFloating) return;
    const onResize = () => clampFloating();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataDrawerOpen, isFloating, dataDrawerCollapsed, dataDrawerTab]);

  if (!dataDrawerOpen || !graphPage || graphPage.kind !== 'graph') {
    return null;
  }

  const handleGenerateTableForEquation = (equationId: string) => {
    updateDataTable(graphPage.id, 'Select equation for table', (prev) => ({
      ...prev,
      genEquationId: equationId,
    }));
    setDataDrawerTab('table');
  };

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isFloating || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: dataDrawerFloatingPos.x,
      origY: dataDrawerFloatingPos.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = dragRef.current;
    if (!ds || ds.pointerId !== e.pointerId) return;
    const rect = floatingRef.current?.getBoundingClientRect() ?? { width: 380, height: 520 };
    const clamped = clampFloatingDockPosition(
      { x: ds.origX + (e.clientX - ds.startX), y: ds.origY + (e.clientY - ds.startY) },
      { width: rect.width, height: rect.height },
      { width: window.innerWidth, height: window.innerHeight, topInsetPx: 64, edgeMarginPx: 8 },
    );
    setDataDrawerFloatingPos(clamped);
  };

  const handleHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = dragRef.current;
    if (!ds || ds.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
  };

  const drawerInner = dataDrawerCollapsed ? (
    <div
      className={`flex flex-col items-center gap-1.5 border p-1.5 ${
        isFloating ? 'rounded shadow-lg' : 'h-full border-l'
      }`}
      style={{
        backgroundColor: palette.surfaceBg,
        borderColor: palette.borderColor,
        color: palette.textPrimary,
      }}
    >
      <button
        type="button"
        onClick={() => setDataDrawerCollapsed(false)}
        aria-label="Expand equations and table panel"
        title="Expand equations and table"
        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded"
        style={{ backgroundColor: palette.accent, color: palette.accentContrast }}
      >
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => setDataDrawerTab('equations')}
        aria-label="Open Equations tab"
        title="Equations"
        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded border"
        style={{
          backgroundColor: palette.surfaceAltBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        }}
      >
        <Sigma className="h-4 w-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => setDataDrawerTab('table')}
        aria-label="Open Data table tab"
        title="Data table"
        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded border"
        style={{
          backgroundColor: palette.surfaceAltBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        }}
      >
        <Table2 className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  ) : (
    <aside
      aria-label="Equations and data table"
      className={`flex flex-col overflow-hidden ${
        isFloating
          ? 'w-[min(410px,calc(100vw-16px))] max-h-[calc(100vh-80px)] rounded border shadow-[0_12px_32px_rgba(15,23,42,0.22)]'
          : 'h-full w-[min(395px,90vw)] shrink-0 border-l'
      }`}
      style={{
        backgroundColor: palette.surfaceBg,
        borderColor: palette.borderColor,
        color: palette.textPrimary,
      }}
    >
      {/* Header */}
      <div
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handleHeaderPointerMove}
        onPointerUp={handleHeaderPointerUp}
        onPointerCancel={handleHeaderPointerUp}
        className={`flex items-center justify-between gap-2 border-b px-3 py-2 ${
          isFloating ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
        style={{ borderColor: palette.borderColor }}
      >
        <div className="flex items-center gap-1.5">
          {isFloating && (
            <GripVertical className="h-4 w-4 shrink-0" style={{ color: palette.textMuted }} aria-hidden="true" />
          )}
          <span className="text-sm font-bold">
            {dataDrawerTab === 'equations' ? 'Equations' : 'Data table'}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setDataDrawerMode(isFloating ? 'docked' : 'floating')}
            aria-label={isFloating ? 'Dock panel to side' : 'Float panel'}
            title={isFloating ? 'Dock panel to side' : 'Float panel'}
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textMuted }}
          >
            {isFloating ? (
              <PanelRight className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Move className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setDataDrawerCollapsed(true)}
            aria-label="Collapse panel"
            title="Collapse panel"
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textMuted }}
          >
            {isFloating ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setDataDrawerOpen(false)}
            aria-label="Close equations and data table"
            title="Close"
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textMuted }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Mode tabs */}
      <div
        role="tablist"
        aria-label="Equations and table tabs"
        className="grid grid-cols-2 gap-1 border-b p-2"
        style={{
          backgroundColor: palette.surfaceAltBg,
          borderColor: palette.borderColor,
        }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={dataDrawerTab === 'equations'}
          onClick={() => setDataDrawerTab('equations')}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded border text-xs font-bold"
          style={
            dataDrawerTab === 'equations'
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
          <Sigma className="h-4 w-4" aria-hidden="true" />
          Equations
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={dataDrawerTab === 'table'}
          onClick={() => setDataDrawerTab('table')}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded border text-xs font-bold"
          style={
            dataDrawerTab === 'table'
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
          <Table2 className="h-4 w-4" aria-hidden="true" />
          Data table
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-3">
        {dataDrawerTab === 'equations' ? (
          <EquationsPanel
            graphPage={graphPage}
            palette={palette}
            onGenerateTableForEquation={handleGenerateTableForEquation}
          />
        ) : (
          <DataTablePanel graphPage={graphPage} palette={palette} />
        )}
      </div>
    </aside>
  );

  if (isFloating && typeof document !== 'undefined') {
    return createPortal(
      <div
        ref={floatingRef}
        className="fixed z-50"
        style={{
          left: `${dataDrawerFloatingPos.x}px`,
          top: `${dataDrawerFloatingPos.y}px`,
        }}
      >
        {drawerInner}
      </div>,
      document.body,
    );
  }

  return drawerInner;
}
