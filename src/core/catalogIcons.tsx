import {
  Activity,
  AlertCircle,
  AlignJustify,
  ArrowRightLeft,
  ArrowUpRight,
  BookMarked,
  BookOpen,
  BoxSelect,
  Calculator,
  CheckSquare,
  Circle,
  Columns2,
  Compass,
  Crosshair,
  CornerDownRight,
  Download,
  DraftingCompass,
  Eraser,
  Expand,
  FilePlus2,
  FileText,
  FlaskConical,
  FolderOpen,
  GitCommitHorizontal,
  Grid,
  Hand,
  HelpCircle,
  Highlighter,
  Keyboard,
  Lasso,
  Layers,
  MapPin,
  Maximize,
  MousePointer2,
  MoveHorizontal,
  Palette,
  PanelLeft,
  PanelRight,
  Pen,
  Pentagon,
  PenTool,
  Play,
  Pointer,
  Presentation,
  Printer,
  RotateCcw,
  Ruler,
  Scaling,
  Scan,
  Scissors,
  Search,
  Sigma,
  Slash,
  Sliders,
  SlidersHorizontal,
  Spline,
  Square,
  Table2,
  Tag,
  Tangent,
  Trash2,
  Triangle,
  Type,
  Upload,
  Waypoints,
  ZoomIn,
  ZoomOut,
  ListChecks,
} from 'lucide-react';
import type { CatalogIconId } from './toolCatalog';

interface CatalogIconProps {
  id: CatalogIconId;
  className?: string;
}

export function CatalogIcon({ id, className = 'h-4 w-4 shrink-0' }: CatalogIconProps) {
  switch (id) {
    case 'mouse-pointer':
      return <MousePointer2 className={className} aria-hidden="true" />;
    case 'box-select':
      return <BoxSelect className={className} aria-hidden="true" />;
    case 'lasso':
      return <Lasso className={className} aria-hidden="true" />;
    case 'hand':
      return <Hand className={className} aria-hidden="true" />;
    case 'pen-fountain':
      return <PenTool className={className} aria-hidden="true" />;
    case 'pen-ballpoint':
      return <Pen className={className} aria-hidden="true" />;
    case 'highlighter':
      return <Highlighter className={className} aria-hidden="true" />;
    case 'slash':
      return <Slash className={className} aria-hidden="true" />;
    case 'arrow-up-right':
      return <ArrowUpRight className={className} aria-hidden="true" />;
    case 'move-horizontal':
      return <MoveHorizontal className={className} aria-hidden="true" />;
    case 'spline':
      return <Waypoints className={className} aria-hidden="true" />;
    case 'wave-curve':
      return <Spline className={className} aria-hidden="true" />;
    case 'pentagon':
      return <Pentagon className={className} aria-hidden="true" />;
    case 'rectangle':
      return <Square className={className} aria-hidden="true" />;
    case 'triangle':
      return <Triangle className={className} aria-hidden="true" />;
    case 'circle':
      return <Circle className={className} aria-hidden="true" />;
    case 'ellipse':
      return <Circle className={`${className} scale-x-125`} aria-hidden="true" />;
    case 'arc':
      return <CornerDownRight className={className} aria-hidden="true" />;
    case 'text':
      return <Type className={className} aria-hidden="true" />;
    case 'eraser':
      return <Eraser className={className} aria-hidden="true" />;
    case 'eraser-partial':
      return <Scissors className={className} aria-hidden="true" />;
    case 'eraser-object':
      return <Trash2 className={className} aria-hidden="true" />;
    case 'eraser-rect':
      return <BoxSelect className={className} aria-hidden="true" />;
    case 'eraser-lasso':
      return <Lasso className={className} aria-hidden="true" />;
    case 'ruler':
      return <Ruler className={className} aria-hidden="true" />;
    case 'ruler-cm':
      return <Scaling className={className} aria-hidden="true" />;
    case 'protractor':
      return <DraftingCompass className={className} aria-hidden="true" />;
    case 'compass':
      return <Compass className={className} aria-hidden="true" />;
    case 'axis-x':
      return <MoveHorizontal className={className} aria-hidden="true" />;
    case 'axis-y':
      return <MoveHorizontal className={`${className} rotate-90`} aria-hidden="true" />;
    case 'crosshair':
      return <Crosshair className={className} aria-hidden="true" />;
    case 'tag':
      return <Tag className={className} aria-hidden="true" />;
    case 'projection':
      return <Layers className={className} aria-hidden="true" />;
    case 'intercept':
      return <GitCommitHorizontal className={className} aria-hidden="true" />;
    case 'angle':
      return <DraftingCompass className={className} aria-hidden="true" />;
    case 'parallel':
      return <ArrowRightLeft className={className} aria-hidden="true" />;
    case 'perpendicular':
      return <CornerDownRight className={className} aria-hidden="true" />;
    case 'gradient':
      return <Triangle className={className} aria-hidden="true" />;
    case 'tangent':
      return <Tangent className={className} aria-hidden="true" />;
    case 'normal':
      return <Crosshair className={className} aria-hidden="true" />;
    case 'trace':
      return <Activity className={className} aria-hidden="true" />;
    case 'book':
      return <BookOpen className={className} aria-hidden="true" />;
    case 'file-plus':
      return <FilePlus2 className={className} aria-hidden="true" />;
    case 'folder-open':
      return <FolderOpen className={className} aria-hidden="true" />;
    case 'upload':
      return <Upload className={className} aria-hidden="true" />;
    case 'download':
      return <Download className={className} aria-hidden="true" />;
    case 'printer':
      return <Printer className={className} aria-hidden="true" />;
    case 'columns':
      return <Columns2 className={className} aria-hidden="true" />;
    case 'panel-left':
      return <PanelLeft className={className} aria-hidden="true" />;
    case 'panel-right':
      return <PanelRight className={className} aria-hidden="true" />;
    case 'calculator':
      return <Calculator className={className} aria-hidden="true" />;
    case 'file-text':
      return <FileText className={className} aria-hidden="true" />;
    case 'sigma':
      return <Sigma className={className} aria-hidden="true" />;
    case 'play':
      return <Play className={className} aria-hidden="true" />;
    case 'maximize':
      return <Maximize className={className} aria-hidden="true" />;
    case 'zoom-in':
      return <ZoomIn className={className} aria-hidden="true" />;
    case 'zoom-out':
      return <ZoomOut className={className} aria-hidden="true" />;
    case 'scan':
      return <Scan className={className} aria-hidden="true" />;
    case 'expand':
      return <Expand className={className} aria-hidden="true" />;
    case 'rotate-ccw':
      return <RotateCcw className={className} aria-hidden="true" />;
    case 'palette':
      return <Palette className={className} aria-hidden="true" />;
    case 'sliders':
      return <Sliders className={className} aria-hidden="true" />;
    case 'grid':
      return <Grid className={className} aria-hidden="true" />;
    case 'align-justify':
      return <AlignJustify className={className} aria-hidden="true" />;
    case 'map-pin':
      return <MapPin className={className} aria-hidden="true" />;
    case 'scaling':
      return <Scaling className={className} aria-hidden="true" />;
    case 'flask':
      return <FlaskConical className={className} aria-hidden="true" />;
    case 'table':
      return <Table2 className={className} aria-hidden="true" />;
    case 'activity':
      return <Activity className={className} aria-hidden="true" />;
    case 'sliders-horizontal':
      return <SlidersHorizontal className={className} aria-hidden="true" />;
    case 'presentation':
      return <Presentation className={className} aria-hidden="true" />;
    case 'pointer':
      return <Pointer className={className} aria-hidden="true" />;
    case 'list-checks':
      return <ListChecks className={className} aria-hidden="true" />;
    case 'book-marked':
      return <BookMarked className={className} aria-hidden="true" />;
    case 'search':
      return <Search className={className} aria-hidden="true" />;
    case 'keyboard':
      return <Keyboard className={className} aria-hidden="true" />;
    case 'help-circle':
      return <HelpCircle className={className} aria-hidden="true" />;
    case 'check-square':
      return <CheckSquare className={className} aria-hidden="true" />;
    case 'alert-circle':
      return <AlertCircle className={className} aria-hidden="true" />;
  }
}
