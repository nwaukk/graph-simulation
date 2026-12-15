import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Minimize2,
  Move,
  PanelRight,
  Sigma,
  SlidersHorizontal,
  Table2,
  X,
} from 'lucide-react';
import { resolveActiveGraphPage } from '../../core/notebooks';
import { resolveThemePalette } from '../../core/themes';
import { useContextMenuTrigger } from '../../core/useContextMenuTrigger';
import { clampFloatingDockPosition } from '../../core/workspace';
import { useAppStore } from '../../state/useAppStore';
import { AnalysisPanel } from './AnalysisPanel';
import { DataTablePanel } from './DataTablePanel';
import { EquationsPanel } from './EquationsPanel';
import { TransformLabPanel } from './TransformLabPanel';

export function EquationsTableDrawer() {
  const notebook = useAppStore((s) => s.notebook);
  const activeGraphPageId = useAppStore((s) => s.activeGraphPageId);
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
  const openContextMenu = useAppStore((s) => s.openContextMenu);

  const headerContextTrigger = useContextMenuTrigger({
    onOpen: ({ clientX, clientY }) => {
      openContextMenu(
        {
          area: 'panel-header',
          panelId: 'equations',
          panelTitle: 'Equations & Data Table',
        },
        clientX,
        clientY,
      );
    },
  });

  const palette = resolveThemePalette(appearance);
  const graphPage = resolveActiveGraphPage(notebook, activeGraphPageId);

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
    if (rect.width <= 0 || rect.height <= 0) return;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataDrawerOpen, isFloating, dataDrawerCollapsed, dataDrawerTab]);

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
    if (!isFloating || e.button !== 0 || (e.buttons & 2) !== 0) return;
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
      <button
        type="button"
        onClick={() => setDataDrawerTab('analysis')}
        aria-label="Open Graph analysis tab"
        title="Graph analysis"
        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded border"
        style={{
          backgroundColor: palette.surfaceAltBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        }}
      >
        <Activity className="h-4 w-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => setDataDrawerTab('transform')}
        aria-label="Open Transformation laboratory tab"
        title="Transformations"
        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded border"
        style={{
          backgroundColor: palette.surfaceAltBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        }}
      >
        <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  ) : (
    <aside
      aria-label="Equations and data table"
      className={`flex flex-col overflow-hidden ${
        isFloating
          ? 'w-[min(410px,calc(100vw-16px))] max-h-[calc(100vh-80px)] rounded border shadow-[0_12px_32px_rgba(15,23,42,0.22)]'
          : 'fixed right-2 top-16 bottom-2 z-40 w-[min(395px,calc(100vw-16px))] rounded border shadow-[0_12px_32px_rgba(15,23,42,0.22)] lg:static lg:right-auto lg:top-auto lg:bottom-auto lg:z-20 lg:h-full lg:w-[min(395px,36vw)] lg:max-w-[420px] lg:shrink-0 lg:rounded-none lg:border-y-0 lg:border-r-0 lg:border-l lg:shadow-none'
      }`}
      style={{
        backgroundColor: palette.surfaceBg,
        borderColor: palette.borderColor,
        color: palette.textPrimary,
      }}
    >
      {/* Header */}
      <div
        {...headerContextTrigger}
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
            {dataDrawerTab === 'equations'
              ? 'Equations'
              : dataDrawerTab === 'table'
                ? 'Data table'
                : dataDrawerTab === 'analysis'
                  ? 'Graph analysis'
                  : 'Transformation lab'}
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
        aria-label="Equations, table, analysis and transformations tabs"
        className="grid grid-cols-4 gap-1 border-b p-2"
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
          className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded border px-1 text-[11px] font-bold"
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
          <Sigma className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Eqns
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={dataDrawerTab === 'table'}
          onClick={() => setDataDrawerTab('table')}
          className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded border px-1 text-[11px] font-bold"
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
          <Table2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Table
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={dataDrawerTab === 'analysis'}
          onClick={() => setDataDrawerTab('analysis')}
          className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded border px-1 text-[11px] font-bold"
          style={
            dataDrawerTab === 'analysis'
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
          <Activity className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Analyse
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={dataDrawerTab === 'transform'}
          onClick={() => setDataDrawerTab('transform')}
          className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded border px-1 text-[11px] font-bold"
          style={
            dataDrawerTab === 'transform'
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
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Transform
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
        ) : dataDrawerTab === 'table' ? (
          <DataTablePanel graphPage={graphPage} palette={palette} />
        ) : dataDrawerTab === 'analysis' ? (
          <AnalysisPanel graphPage={graphPage} palette={palette} />
        ) : (
          <TransformLabPanel graphPage={graphPage} palette={palette} />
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
