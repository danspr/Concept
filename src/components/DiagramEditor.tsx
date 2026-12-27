import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Check,
  ChevronDown,
  ChevronRight,
  Clipboard,
  Clock,
  Code2,
  Copy,
  Download,
  FileCode2,
  FileInput,
  FileUp,
  FlipHorizontal2,
  FlipVertical2,
  Group,
  Hand,
  Image as ImageIcon,
  LayoutGrid,
  Library,
  Lock,
  Map as MapIcon,
  Maximize2,
  Minus,
  MoreHorizontal,
  MousePointer2,
  Move,
  Paintbrush,
  PanelLeft,
  PanelRight,
  PenLine,
  Plus,
  PlusCircle,
  Printer,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Search,
  Settings,
  SlidersHorizontal,
  Spline,
  Square,
  Trash2,
  TrendingUp,
  Type,
  Undo2,
  Ungroup,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  Cell,
  CircleLayout,
  Codec,
  CompactTreeLayout,
  ConnectionConstraint,
  constants,
  EdgeHandlerConfig,
  getDefaultPlugins,
  Graph,
  GraphDataModel,
  HierarchicalLayout,
  ImageExport,
  InternalEvent,
  ModelXmlSerializer,
  Outline,
  Point,
  RubberBandHandler,
  SelectionHandler,
  SvgCanvas2D,
  UndoManager,
  VertexHandlerConfig,
  xmlUtils,
} from '@maxgraph/core';
import type { CellStyle, GraphPluginConstructor, StyleArrowValue } from '@maxgraph/core';
import '@maxgraph/core/css/common.css';
import type { DiagramScene } from '../types';
import { extractDrawioFromClipboard, parseDrawioImport } from '../utils/importHelpers';
import {
  BUILTIN_LIBRARIES,
  EXTRA_SHAPES,
  parseCustomLibraryFile,
  type CustomShapeLibrary,
  type ExtraShapeDef,
  type ShapeLibraryMeta,
} from '../data/diagramLibraries';
import {
  DiagramExportModal,
  DiagramLibrariesModal,
  DiagramPropertiesModal,
  DiagramTextPromptModal,
  type DiagramExportOptions,
} from './DiagramModals';

interface DiagramEditorProps {
  content: string;
  isEditing: boolean;
  darkMode?: boolean;
  onChangeContent: (content: string) => void;
  onRequestEdit?: () => void;
}

interface DiagramPage {
  id: string;
  name: string;
  xml: string;
}

interface ShapeTemplate {
  id: string;
  label: string;
  category: 'general' | 'misc' | 'advanced' | 'flowchart' | 'cloud' | 'uml' | 'custom';
  defaultText: string;
  width: number;
  height: number;
  isEdge?: boolean;
  style: CellStyle;
  glyph: React.ReactNode;
}

function renderExtraGlyph(type: ExtraShapeDef['glyphType']): React.ReactNode {
  const cls = 'w-6 h-5 stroke-current fill-none stroke-[1.5]';
  switch (type) {
    case 'terminator':
      return <svg viewBox="0 0 28 20" className={cls}><rect x="2" y="4" width="24" height="12" rx="6" /></svg>;
    case 'decision':
    case 'diamond':
      return <svg viewBox="0 0 28 20" className={cls}><polygon points="14,2 25,10 14,18 3,10" /></svg>;
    case 'data':
      return <svg viewBox="0 0 28 20" className={cls}><polygon points="6,4 26,4 22,16 2,16" /></svg>;
    case 'predefined':
      return <svg viewBox="0 0 28 20" className={cls}><rect x="2" y="3" width="24" height="14" /><line x1="6" y1="3" x2="6" y2="17" /><line x1="22" y1="3" x2="22" y2="17" /></svg>;
    case 'stored':
    case 'database':
    case 'cylinder':
      return <svg viewBox="0 0 28 20" className={cls}><ellipse cx="14" cy="5" rx="9" ry="2.5" /><path d="M5 5v10c0 1.4 4 2.5 9 2.5s9-1.1 9-2.5V5" /></svg>;
    case 'internal':
      return <svg viewBox="0 0 28 20" className={cls}><rect x="3" y="3" width="22" height="14" /><line x1="8" y1="3" x2="8" y2="17" /><line x1="3" y1="8" x2="25" y2="8" /></svg>;
    case 'prep':
    case 'hex':
      return <svg viewBox="0 0 28 20" className={cls}><polygon points="7,3 21,3 26,10 21,17 7,17 2,10" /></svg>;
    case 'manual':
      return <svg viewBox="0 0 28 20" className={cls}><polygon points="2,7 26,3 26,17 2,17" /></svg>;
    case 'display':
    case 'delay':
      return <svg viewBox="0 0 28 20" className={cls}><rect x="3" y="4" width="22" height="12" rx="4" /></svg>;
    case 'junction':
    case 'ellipse':
      return <svg viewBox="0 0 28 20" className={cls}><ellipse cx="14" cy="10" rx="10" ry="6" /></svg>;
    case 'cloud':
      return <svg viewBox="0 0 28 20" className={cls}><path d="M8 15h12a4 4 0 0 0 .5-7.9A5.5 5.5 0 0 0 9.6 6a3.5 3.5 0 0 0-1.6 9z" /></svg>;
    case 'server':
      return <svg viewBox="0 0 28 20" className={cls}><rect x="4" y="3" width="20" height="6" rx="1" /><rect x="4" y="11" width="20" height="6" rx="1" /><circle cx="8" cy="6" r="0.8" /><circle cx="8" cy="14" r="0.8" /></svg>;
    case 'actor':
      return <svg viewBox="0 0 28 20" className={cls}><circle cx="14" cy="4.5" r="2.5" /><path d="M14 7v6M9 9.5h10M14 13l-4 5M14 13l4 5" /></svg>;
    case 'class':
      return <svg viewBox="0 0 28 20" className={cls}><rect x="3" y="2" width="22" height="16" /><line x1="3" y1="7" x2="25" y2="7" /><line x1="3" y1="12" x2="25" y2="12" /></svg>;
    case 'interface':
      return <svg viewBox="0 0 28 20" className={cls}><rect x="3" y="3" width="22" height="14" strokeDasharray="3 2" /></svg>;
    case 'component':
      return <svg viewBox="0 0 28 20" className={cls}><rect x="6" y="3" width="19" height="14" /><rect x="3" y="6" width="6" height="3" /><rect x="3" y="11" width="6" height="3" /></svg>;
    case 'package':
      return <svg viewBox="0 0 28 20" className={cls}><path d="M3 6h9V3h6v3h7v11H3z" /></svg>;
    case 'note':
      return <svg viewBox="0 0 28 20" className={cls}><path d="M4 3h15l5 5v9H4z" /><path d="M19 3v5h5" /></svg>;
    case 'bar':
      return <svg viewBox="0 0 28 20" className={cls}><rect x="10" y="2" width="8" height="16" strokeDasharray="2 2" /></svg>;
    default:
      return <svg viewBox="0 0 28 20" className={cls}><rect x="3" y="4" width="22" height="12" rx="1" /></svg>;
  }
}

const EXTRA_SHAPE_TEMPLATES: ShapeTemplate[] = EXTRA_SHAPES.map((s) => ({
  id: s.id,
  label: s.label,
  category: s.library,
  defaultText: s.value ?? s.label,
  width: s.width,
  height: s.height,
  style: s.style,
  glyph: renderExtraGlyph(s.glyphType),
}));

interface SelectionInspectorState {
  count: number;
  hasVertex: boolean;
  hasEdge: boolean;
  isGroup: boolean;
  label: string;
  shape: string;
  fillColor: string;
  gradientColor: string;
  gradientDirection: string;
  strokeColor: string;
  strokePattern: 'solid' | 'dashed' | 'dotted';
  fontColor: string;
  fontSize: number;
  fontFamily: string;
  strokeWidth: number;
  opacity: number;
  textOpacity: number;
  rounded: boolean;
  arcSize: number;
  dashed: boolean;
  shadow: boolean;
  glass: boolean;
  align: string;
  verticalAlign: string;
  labelPosition: string;
  verticalLabelPosition: string;
  labelBackgroundColor: string;
  labelBorderColor: string;
  spacing: number;
  whiteSpace: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikethrough: boolean;
  edgeStyle: string;
  curved: boolean;
  startArrow: string;
  endArrow: string;
  startSize: number;
  endSize: number;
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  locked: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

const PAPER_PRESETS = [
  { id: 'infinite', label: 'Infinite Canvas', width: 0, height: 0 },
  { id: 'letter', label: 'Letter (850 × 1100)', width: 850, height: 1100 },
  { id: 'a4', label: 'A4 (827 × 1169)', width: 827, height: 1169 },
  { id: 'a3', label: 'A3 (1169 × 1654)', width: 1169, height: 1654 },
  { id: 'slide', label: '16:9 Slide (1280 × 720)', width: 1280, height: 720 },
  { id: 'wide', label: 'Widescreen (1440 × 900)', width: 1440, height: 900 },
] as const;

const FONT_FAMILIES = [
  { label: 'Default (Sans)', value: 'inherit' },
  { label: 'Helvetica / Arial', value: 'Helvetica, Arial, sans-serif' },
  { label: 'Georgia / Serif', value: 'Georgia, serif' },
  { label: 'Monospace', value: 'JetBrains Mono, ui-monospace, monospace' },
  { label: 'Comic Sans', value: 'Comic Sans MS, cursive' },
];

const gSvg = (children: React.ReactNode) => (
  <svg viewBox="0 0 36 28" className="w-7 h-5 stroke-current fill-none" strokeWidth={1.6}>
    {children}
  </svg>
);

const SHAPE_LIBRARY: ShapeTemplate[] = [
  // General (matching draw.io General stencil grid)
  {
    id: 'rectangle',
    label: 'Rectangle',
    category: 'general',
    defaultText: 'Process',
    width: 140,
    height: 60,
    style: {
      shape: 'rectangle',
      perimeter: 'rectanglePerimeter',
      rounded: false,
      fillColor: '#eff6ff',
      strokeColor: '#3b82f6',
      fontColor: '#0f172a',
      strokeWidth: 1.8,
    },
    glyph: gSvg(<rect x="4" y="6" width="28" height="16" />),
  },
  {
    id: 'rounded',
    label: 'Rounded Rectangle',
    category: 'general',
    defaultText: 'Step',
    width: 140,
    height: 60,
    style: {
      shape: 'rectangle',
      perimeter: 'rectanglePerimeter',
      rounded: true,
      arcSize: 18,
      fillColor: '#f0fdf4',
      strokeColor: '#16a34a',
      fontColor: '#0f172a',
      strokeWidth: 1.8,
    },
    glyph: gSvg(<rect x="4" y="6" width="28" height="16" rx="5" />),
  },
  {
    id: 'text',
    label: 'Text',
    category: 'general',
    defaultText: 'Text',
    width: 110,
    height: 36,
    style: {
      shape: 'rectangle',
      perimeter: 'rectanglePerimeter',
      fillColor: 'none',
      strokeColor: 'none',
      fontColor: '#0f172a',
      fontSize: 13,
    },
    glyph: (
      <span className="text-[10px] font-medium tracking-tight leading-none select-none">Text</span>
    ),
  },
  {
    id: 'heading',
    label: 'Heading',
    category: 'general',
    defaultText: 'Heading',
    width: 160,
    height: 44,
    style: {
      shape: 'rectangle',
      perimeter: 'rectanglePerimeter',
      fillColor: 'none',
      strokeColor: 'none',
      fontColor: '#0f172a',
      fontSize: 16,
      fontStyle: 1,
      align: 'left',
    },
    glyph: (
      <div className="flex flex-col items-start w-7 leading-none gap-0.5">
        <span className="text-[7px] font-bold">Heading</span>
        <span className="w-6 h-[1px] bg-current opacity-50" />
        <span className="w-5 h-[1px] bg-current opacity-35" />
      </div>
    ),
  },
  {
    id: 'ellipse',
    label: 'Ellipse',
    category: 'general',
    defaultText: 'Start / End',
    width: 120,
    height: 64,
    style: {
      shape: 'ellipse',
      perimeter: 'ellipsePerimeter',
      fillColor: '#f0fdfa',
      strokeColor: '#0d9488',
      fontColor: '#0f172a',
      strokeWidth: 1.8,
    },
    glyph: gSvg(<ellipse cx="18" cy="14" rx="13" ry="8" />),
  },
  {
    id: 'square',
    label: 'Square',
    category: 'general',
    defaultText: 'Box',
    width: 90,
    height: 90,
    style: {
      shape: 'rectangle',
      perimeter: 'rectanglePerimeter',
      rounded: false,
      fillColor: '#f8fafc',
      strokeColor: '#475569',
      fontColor: '#0f172a',
      strokeWidth: 1.8,
    },
    glyph: gSvg(<rect x="9" y="4" width="18" height="20" />),
  },
  {
    id: 'circle',
    label: 'Circle',
    category: 'general',
    defaultText: 'Node',
    width: 80,
    height: 80,
    style: {
      shape: 'ellipse',
      perimeter: 'ellipsePerimeter',
      fillColor: '#eff6ff',
      strokeColor: '#2563eb',
      fontColor: '#0f172a',
      strokeWidth: 1.8,
    },
    glyph: gSvg(<circle cx="18" cy="14" r="9.5" />),
  },
  {
    id: 'processBox',
    label: 'Predefined Process',
    category: 'general',
    defaultText: 'Subroutine',
    width: 140,
    height: 60,
    style: {
      shape: 'rectangle',
      perimeter: 'rectanglePerimeter',
      fillColor: '#faf5ff',
      strokeColor: '#7c3aed',
      fontColor: '#0f172a',
      strokeWidth: 1.8,
    },
    glyph: gSvg(
      <>
        <rect x="4" y="6" width="28" height="16" />
        <line x1="9" y1="6" x2="9" y2="22" />
        <line x1="27" y1="6" x2="27" y2="22" />
      </>
    ),
  },
  {
    id: 'rhombus',
    label: 'Diamond',
    category: 'general',
    defaultText: 'Decision?',
    width: 120,
    height: 90,
    style: {
      shape: 'rhombus',
      perimeter: 'rhombusPerimeter',
      fillColor: '#fefce8',
      strokeColor: '#d97706',
      fontColor: '#0f172a',
      strokeWidth: 1.8,
    },
    glyph: gSvg(<polygon points="18,3 31,14 18,25 5,14" />),
  },
  {
    id: 'hexagon',
    label: 'Hexagon',
    category: 'general',
    defaultText: 'Prepare',
    width: 130,
    height: 76,
    style: {
      shape: 'hexagon',
      perimeter: 'hexagonPerimeter',
      fillColor: '#faf5ff',
      strokeColor: '#7c3aed',
      fontColor: '#0f172a',
      strokeWidth: 1.8,
    },
    glyph: gSvg(<polygon points="10,5 26,5 32,14 26,23 10,23 4,14" />),
  },
  {
    id: 'triangle',
    label: 'Triangle',
    category: 'general',
    defaultText: 'Signal',
    width: 96,
    height: 84,
    style: {
      shape: 'triangle',
      perimeter: 'trianglePerimeter',
      direction: 'east',
      fillColor: '#fff1f2',
      strokeColor: '#e11d48',
      fontColor: '#0f172a',
      strokeWidth: 1.8,
    },
    glyph: gSvg(<polygon points="8,4 29,14 8,24" />),
  },
  {
    id: 'cylinder',
    label: 'Cylinder (DB)',
    category: 'general',
    defaultText: 'Database',
    width: 110,
    height: 84,
    style: {
      shape: 'cylinder',
      perimeter: 'rectanglePerimeter',
      fillColor: '#eff6ff',
      strokeColor: '#1d4ed8',
      fontColor: '#0f172a',
      strokeWidth: 1.8,
    },
    glyph: gSvg(
      <>
        <ellipse cx="18" cy="7" rx="9" ry="3.5" />
        <path d="M9 7 v14 a9 3.5 0 0 0 18 0 v-14" />
      </>
    ),
  },
  {
    id: 'cloud',
    label: 'Cloud',
    category: 'general',
    defaultText: 'Cloud / API',
    width: 150,
    height: 90,
    style: {
      shape: 'cloud',
      perimeter: 'ellipsePerimeter',
      fillColor: '#f0f9ff',
      strokeColor: '#0284c7',
      fontColor: '#0f172a',
      strokeWidth: 1.8,
    },
    glyph: gSvg(
      <path d="M11 21h14a5 5 0 0 0 1-9.9 6 6 0 0 0-11.5-1.4A4.5 4.5 0 0 0 11 21z" />
    ),
  },
  {
    id: 'swimlane',
    label: 'Container',
    category: 'general',
    defaultText: 'Container',
    width: 240,
    height: 170,
    style: {
      shape: 'swimlane',
      perimeter: 'rectanglePerimeter',
      startSize: 28,
      fillColor: '#e2e8f0',
      swimlaneFillColor: '#ffffff',
      strokeColor: '#64748b',
      fontColor: '#0f172a',
      strokeWidth: 1.8,
    },
    glyph: gSvg(
      <>
        <rect x="6" y="4" width="24" height="20" />
        <line x1="6" y1="10" x2="30" y2="10" />
      </>
    ),
  },
  {
    id: 'actor',
    label: 'Actor',
    category: 'general',
    defaultText: 'User',
    width: 68,
    height: 94,
    style: {
      shape: 'actor',
      perimeter: 'rectanglePerimeter',
      verticalLabelPosition: 'bottom',
      verticalAlign: 'top',
      fillColor: '#f8fafc',
      strokeColor: '#475569',
      fontColor: '#0f172a',
      strokeWidth: 1.8,
    },
    glyph: gSvg(
      <>
        <circle cx="18" cy="7" r="3.2" />
        <line x1="18" y1="10.5" x2="18" y2="18" />
        <line x1="12" y1="13" x2="24" y2="13" />
        <line x1="18" y1="18" x2="13" y2="24" />
        <line x1="18" y1="18" x2="23" y2="24" />
      </>
    ),
  },
  {
    id: 'doubleEllipse',
    label: 'Double Circle',
    category: 'general',
    defaultText: 'End',
    width: 86,
    height: 86,
    style: {
      shape: 'doubleEllipse',
      perimeter: 'ellipsePerimeter',
      fillColor: '#fefce8',
      strokeColor: '#ca8a04',
      fontColor: '#0f172a',
      strokeWidth: 1.8,
    },
    glyph: gSvg(
      <>
        <circle cx="18" cy="14" r="9.5" />
        <circle cx="18" cy="14" r="6.2" />
      </>
    ),
  },
  {
    id: 'callout',
    label: 'Note / Label',
    category: 'general',
    defaultText: 'Note',
    width: 140,
    height: 70,
    style: {
      shape: 'label',
      perimeter: 'rectanglePerimeter',
      rounded: true,
      fillColor: '#fefce8',
      strokeColor: '#eab308',
      fontColor: '#0f172a',
      strokeWidth: 1.6,
    },
    glyph: gSvg(
      <path d="M6 5h24v14H15l-5 4v-4H6z" />
    ),
  },
  {
    id: 'card',
    label: 'Card',
    category: 'general',
    defaultText: 'Card Title',
    width: 160,
    height: 90,
    style: {
      shape: 'rectangle',
      perimeter: 'rectanglePerimeter',
      rounded: true,
      arcSize: 10,
      shadow: true,
      fillColor: '#ffffff',
      strokeColor: '#94a3b8',
      fontColor: '#0f172a',
      strokeWidth: 1.5,
    },
    glyph: gSvg(
      <>
        <rect x="7" y="4" width="22" height="20" rx="2" />
        <line x1="7" y1="10" x2="29" y2="10" />
      </>
    ),
  },
  {
    id: 'connectorOrtho',
    label: 'Orthogonal Connector',
    category: 'general',
    defaultText: '',
    width: 120,
    height: 60,
    isEdge: true,
    style: {
      edgeStyle: 'orthogonalEdgeStyle',
      rounded: true,
      strokeColor: '#475569',
      strokeWidth: 2,
      endArrow: 'classic',
    },
    glyph: gSvg(
      <>
        <path d="M7 22 H18 V7 H29" />
        <polyline points="25,4 29,7 25,10" />
      </>
    ),
  },
  {
    id: 'connectorDouble',
    label: 'Bidirectional Arrow',
    category: 'general',
    defaultText: '',
    width: 120,
    height: 40,
    isEdge: true,
    style: {
      edgeStyle: 'none',
      strokeColor: '#475569',
      strokeWidth: 2,
      startArrow: 'classic',
      endArrow: 'classic',
    },
    glyph: gSvg(
      <>
        <line x1="7" y1="22" x2="29" y2="6" />
        <polyline points="7,17 7,22 12,22" />
        <polyline points="24,6 29,6 29,11" />
      </>
    ),
  },
  {
    id: 'connectorDashed',
    label: 'Dashed Connector',
    category: 'general',
    defaultText: '',
    width: 120,
    height: 40,
    isEdge: true,
    style: {
      edgeStyle: 'orthogonalEdgeStyle',
      dashed: true,
      strokeColor: '#64748b',
      strokeWidth: 2,
      endArrow: 'open',
    },
    glyph: gSvg(
      <>
        <line x1="7" y1="22" x2="29" y2="6" strokeDasharray="3 2.5" />
        <polyline points="24,6 29,6 29,11" />
      </>
    ),
  },
  {
    id: 'connectorStraight',
    label: 'Straight Line',
    category: 'general',
    defaultText: '',
    width: 120,
    height: 20,
    isEdge: true,
    style: {
      edgeStyle: 'none',
      strokeColor: '#475569',
      strokeWidth: 2,
      endArrow: 'none',
    },
    glyph: gSvg(<line x1="6" y1="14" x2="30" y2="14" />),
  },

  // Misc shapes
  {
    id: 'verticalSwimlane',
    label: 'Vertical Lane',
    category: 'misc',
    defaultText: 'Phase 1',
    width: 180,
    height: 240,
    style: {
      shape: 'swimlane',
      perimeter: 'rectanglePerimeter',
      horizontal: true,
      startSize: 28,
      fillColor: '#e2e8f0',
      swimlaneFillColor: '#ffffff',
      strokeColor: '#64748b',
      fontColor: '#0f172a',
      strokeWidth: 1.8,
    },
    glyph: gSvg(
      <>
        <rect x="8" y="3" width="20" height="22" />
        <line x1="8" y1="9" x2="28" y2="9" />
      </>
    ),
  },
  {
    id: 'horizontalLane',
    label: 'Horizontal Lane',
    category: 'misc',
    defaultText: 'Pool',
    width: 280,
    height: 130,
    style: {
      shape: 'swimlane',
      perimeter: 'rectanglePerimeter',
      horizontal: false,
      startSize: 28,
      fillColor: '#e2e8f0',
      swimlaneFillColor: '#ffffff',
      strokeColor: '#64748b',
      fontColor: '#0f172a',
      strokeWidth: 1.8,
    },
    glyph: gSvg(
      <>
        <rect x="4" y="6" width="28" height="16" />
        <line x1="10" y1="6" x2="10" y2="22" />
      </>
    ),
  },
  {
    id: 'calloutCloud',
    label: 'Service / SaaS',
    category: 'misc',
    defaultText: 'External API',
    width: 150,
    height: 85,
    style: {
      shape: 'cloud',
      perimeter: 'ellipsePerimeter',
      dashed: true,
      fillColor: '#f8fafc',
      strokeColor: '#64748b',
      fontColor: '#0f172a',
      strokeWidth: 1.8,
    },
    glyph: gSvg(
      <path
        d="M11 21h14a5 5 0 0 0 1-9.9 6 6 0 0 0-11.5-1.4A4.5 4.5 0 0 0 11 21z"
        strokeDasharray="2.5 2"
      />
    ),
  },
  {
    id: 'curvedArrow',
    label: 'Curved Connector',
    category: 'misc',
    defaultText: '',
    width: 120,
    height: 60,
    isEdge: true,
    style: {
      edgeStyle: 'orthogonalEdgeStyle',
      curved: true,
      strokeColor: '#2563eb',
      strokeWidth: 2,
      endArrow: 'classic',
    },
    glyph: gSvg(
      <>
        <path d="M7 22 C 7 8, 29 20, 29 6" />
        <polyline points="24,6 29,6 29,11" />
      </>
    ),
  },

  // Advanced shapes
  {
    id: 'entityBox',
    label: 'Entity / Table',
    category: 'advanced',
    defaultText: 'Entity',
    width: 160,
    height: 120,
    style: {
      shape: 'swimlane',
      perimeter: 'rectanglePerimeter',
      startSize: 28,
      fillColor: '#dbeafe',
      swimlaneFillColor: '#ffffff',
      strokeColor: '#2563eb',
      fontColor: '#0f172a',
      strokeWidth: 1.8,
    },
    glyph: gSvg(
      <>
        <rect x="6" y="4" width="24" height="20" />
        <line x1="6" y1="10" x2="30" y2="10" />
        <line x1="14" y1="10" x2="14" y2="24" />
      </>
    ),
  },
  {
    id: 'dataStore',
    label: 'Cache / Store',
    category: 'advanced',
    defaultText: 'Redis Cache',
    width: 120,
    height: 82,
    style: {
      shape: 'cylinder',
      perimeter: 'rectanglePerimeter',
      fillColor: '#fff1f2',
      strokeColor: '#dc2626',
      fontColor: '#0f172a',
      strokeWidth: 1.8,
    },
    glyph: gSvg(
      <>
        <ellipse cx="18" cy="7" rx="9" ry="3.5" />
        <path d="M9 7 v14 a9 3.5 0 0 0 18 0 v-14" />
      </>
    ),
  },
  {
    id: 'gateway',
    label: 'Gateway / XOR',
    category: 'advanced',
    defaultText: 'XOR',
    width: 72,
    height: 72,
    style: {
      shape: 'rhombus',
      perimeter: 'rhombusPerimeter',
      fillColor: '#fefce8',
      strokeColor: '#ca8a04',
      fontColor: '#0f172a',
      strokeWidth: 2,
    },
    glyph: gSvg(
      <>
        <polygon points="18,3 31,14 18,25 5,14" />
        <line x1="14" y1="10" x2="22" y2="18" />
        <line x1="22" y1="10" x2="14" y2="18" />
      </>
    ),
  },
  {
    id: 'erRelation',
    label: 'ER Relation',
    category: 'advanced',
    defaultText: '1..*',
    width: 120,
    height: 60,
    isEdge: true,
    style: {
      edgeStyle: 'entityRelationEdgeStyle',
      strokeColor: '#475569',
      strokeWidth: 2,
      endArrow: 'diamond',
    },
    glyph: gSvg(
      <>
        <path d="M6 19 H14 V9 H30" />
        <polygon points="24,9 27,6.5 30,9 27,11.5" />
      </>
    ),
  },
];

const DRAWIO_PALETTE_SWATCHES = [
  { name: 'Blue', fill: '#dae8fc', stroke: '#6c8ebf', font: '#0f172a' },
  { name: 'Green', fill: '#d5e8d4', stroke: '#82b366', font: '#0f172a' },
  { name: 'Yellow', fill: '#fff2cc', stroke: '#d6b656', font: '#0f172a' },
  { name: 'Orange', fill: '#ffe6cc', stroke: '#d79b00', font: '#0f172a' },
  { name: 'Red', fill: '#f8cecc', stroke: '#b85450', font: '#0f172a' },
  { name: 'Purple', fill: '#e1d5e7', stroke: '#9673a6', font: '#0f172a' },
  { name: 'Gray', fill: '#f5f5f5', stroke: '#666666', font: '#1e293b' },
  { name: 'Charcoal', fill: '#26292e', stroke: '#64748b', font: '#f8fafc' },
];

const EDGE_ROUTINGS = [
  { label: 'Orthogonal', value: 'orthogonalEdgeStyle' },
  { label: 'Manhattan', value: 'manhattanEdgeStyle' },
  { label: 'Elbow', value: 'elbowEdgeStyle' },
  { label: 'Entity Relation', value: 'entityRelationEdgeStyle' },
  { label: 'Segment', value: 'segmentEdgeStyle' },
  { label: 'Straight', value: 'none' },
];

const ARROW_OPTIONS: Array<{ label: string; value: StyleArrowValue }> = [
  { label: 'None', value: 'none' },
  { label: 'Classic', value: 'classic' },
  { label: 'Block', value: 'block' },
  { label: 'Open', value: 'open' },
  { label: 'Oval', value: 'oval' },
  { label: 'Diamond', value: 'diamond' },
];

const CARDINAL_CONSTRAINTS = [
  new ConnectionConstraint(new Point(0.5, 0), true, 'top'),
  new ConnectionConstraint(new Point(1, 0.5), true, 'right'),
  new ConnectionConstraint(new Point(0.5, 1), true, 'bottom'),
  new ConnectionConstraint(new Point(0, 0.5), true, 'left'),
];

function portSideToRelative(side: 'top' | 'right' | 'bottom' | 'left'): { x: number; y: number } {
  switch (side) {
    case 'top':
      return { x: 0.5, y: 0 };
    case 'right':
      return { x: 1, y: 0.5 };
    case 'bottom':
      return { x: 0.5, y: 1 };
    case 'left':
      return { x: 0, y: 0.5 };
  }
}

function legacyShapeToStyle(
  shape: string,
  fillColor: string,
  strokeColor: string,
  textColor: string,
  fontSize: number,
  dashed?: boolean
): CellStyle {
  const base: CellStyle = {
    fillColor: fillColor || '#eff6ff',
    strokeColor: strokeColor || '#2563eb',
    fontColor: textColor || '#0f172a',
    fontSize: fontSize || 13,
    strokeWidth: 2,
    dashed: Boolean(dashed),
  };
  switch (shape) {
    case 'rounded':
      return { ...base, shape: 'rectangle', perimeter: 'rectanglePerimeter', rounded: true, arcSize: 45 };
    case 'diamond':
      return { ...base, shape: 'rhombus', perimeter: 'rhombusPerimeter' };
    case 'cylinder':
      return { ...base, shape: 'cylinder', perimeter: 'rectanglePerimeter' };
    case 'cloud':
      return { ...base, shape: 'cloud', perimeter: 'ellipsePerimeter' };
    case 'group':
      return {
        ...base,
        shape: 'swimlane',
        perimeter: 'rectanglePerimeter',
        startSize: 30,
        swimlaneFillColor: 'none',
      };
    case 'document':
      return { ...base, shape: 'rectangle', perimeter: 'rectanglePerimeter', rounded: true, arcSize: 12 };
    default:
      return { ...base, shape: 'rectangle', perimeter: 'rectanglePerimeter', rounded: false };
  }
}

function parsePagesFromContent(raw: string): DiagramPage[] {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return [{ id: 'page-1', name: 'Page-1', xml: '' }];
  }

  if (trimmed.startsWith('<')) {
    try {
      const doc = xmlUtils.parseXml(trimmed);
      const rootTag = doc.documentElement?.tagName;
      if (rootTag === 'mxfile') {
        const diagrams = Array.from(doc.querySelectorAll('mxfile > diagram'));
        if (diagrams.length > 0) {
          return diagrams.map((diag, idx) => {
            const inner = diag.querySelector('GraphDataModel, mxGraphModel');
            return {
              id: diag.getAttribute('id') || `page-${idx + 1}`,
              name: diag.getAttribute('name') || `Page-${idx + 1}`,
              xml: inner ? xmlUtils.getXml(inner) : '',
            };
          });
        }
      }
      if (rootTag === 'GraphDataModel' || rootTag === 'mxGraphModel') {
        return [{ id: 'page-1', name: 'Page-1', xml: trimmed }];
      }
      const nested = doc.querySelector('GraphDataModel, mxGraphModel');
      if (nested) {
        return [{ id: 'page-1', name: 'Page-1', xml: xmlUtils.getXml(nested) }];
      }
    } catch {
      // fall through to JSON
    }
  }

  return [{ id: 'page-1', name: 'Page-1', xml: trimmed }];
}

function serializePagesToContent(pages: DiagramPage[]): string {
  const safePages = pages.map((p, idx) => ({
    ...p,
    name: p.name.trim() || `Page-${idx + 1}`,
  }));
  if (safePages.length === 1 && safePages[0].name === 'Page-1') {
    return safePages[0].xml;
  }
  const doc = xmlUtils.createXmlDocument();
  const mxfile = doc.createElement('mxfile');
  for (const page of safePages) {
    const diag = doc.createElement('diagram');
    diag.setAttribute('id', page.id);
    diag.setAttribute('name', page.name);
    if (page.xml.trim().startsWith('<')) {
      try {
        const innerDoc = xmlUtils.parseXml(page.xml);
        if (innerDoc.documentElement) {
          diag.appendChild(doc.importNode(innerDoc.documentElement, true));
        }
      } catch {
        // ignore invalid fragment
      }
    }
    mxfile.appendChild(diag);
  }
  return xmlUtils.getXml(mxfile);
}

function loadPageXmlIntoGraph(graph: Graph, rawXmlOrJson: string): void {
  const model = graph.getDataModel();
  const trimmed = (rawXmlOrJson || '').trim();
  if (!trimmed) {
    model.clear();
    return;
  }

  if (trimmed.startsWith('<')) {
    try {
      const doc = xmlUtils.parseXml(trimmed);
      const modelEl =
        doc.documentElement?.tagName === 'GraphDataModel' || doc.documentElement?.tagName === 'mxGraphModel'
          ? doc.documentElement
          : doc.querySelector('GraphDataModel, mxGraphModel');
      if (modelEl) {
        // Ensure codecs are registered, then decode the specific model element (avoids <mxfile> root mismatch)
        new ModelXmlSerializer(model);
        new Codec(doc).decode(modelEl, model);
        return;
      }
    } catch {
      // fall through
    }
  }

  try {
    const parsed = JSON.parse(trimmed) as DiagramScene;
    if (Array.isArray(parsed?.nodes) && Array.isArray(parsed?.edges)) {
      model.clear();
      const parent = graph.getDefaultParent();
      const cellMap = new Map<string, Cell>();

      graph.batchUpdate(() => {
        const sortedNodes = [...parsed.nodes].sort((a, b) =>
          a.shape === 'group' ? -1 : b.shape === 'group' ? 1 : 0
        );
        for (const node of sortedNodes) {
          const v = graph.insertVertex({
            parent,
            id: node.id,
            value: node.label,
            position: [node.x, node.y],
            size: [node.width, node.height],
            style: legacyShapeToStyle(
              node.shape,
              node.fillColor,
              node.strokeColor,
              node.textColor,
              node.fontSize,
              node.borderStyle === 'dashed'
            ),
          });
          cellMap.set(node.id, v);
        }

        for (const edge of parsed.edges) {
          const src = cellMap.get(edge.sourceId);
          const tgt = cellMap.get(edge.targetId);
          if (!src || !tgt) continue;
          const exitRel = portSideToRelative(edge.sourcePort);
          const entryRel = portSideToRelative(edge.targetPort);
          const edgeStyle: CellStyle = {
            strokeColor: edge.strokeColor || '#334155',
            strokeWidth: edge.strokeWidth || 2,
            dashed: Boolean(edge.dashed),
            startArrow: edge.arrowStart ? 'classic' : 'none',
            endArrow: edge.arrowEnd === false ? 'none' : 'classic',
            exitX: exitRel.x,
            exitY: exitRel.y,
            exitPerimeter: true,
            entryX: entryRel.x,
            entryY: entryRel.y,
            entryPerimeter: true,
            edgeStyle: edge.routing === 'straight' ? 'none' : 'orthogonalEdgeStyle',
            curved: edge.routing === 'curved',
          };
          graph.insertEdge({
            parent,
            id: edge.id,
            value: edge.label || '',
            source: src,
            target: tgt,
            style: edgeStyle,
          });
        }
      });
      return;
    }
  } catch {
    // ignore
  }

  model.clear();
}

export const DiagramEditor: React.FC<DiagramEditorProps> = ({
  content,
  isEditing,
  darkMode = false,
  onChangeContent,
  onRequestEdit,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const outlineContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bgImageInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const graphRef = useRef<Graph | null>(null);
  const undoManagerRef = useRef<UndoManager | null>(null);
  const outlineRef = useRef<Outline | null>(null);

  const onChangeContentRef = useRef(onChangeContent);
  onChangeContentRef.current = onChangeContent;
  const isEditingRef = useRef(isEditing);
  isEditingRef.current = isEditing;

  const isHydratingRef = useRef(false);
  const emitTimerRef = useRef<number | null>(null);
  const recentLocalPayloadsRef = useRef<Set<string>>(new Set());
  const insertOffsetRef = useRef(0);
  const spacePressedRef = useRef(false);

  // Multi-page model state
  const [pages, setPages] = useState<DiagramPage[]>(() => parsePagesFromContent(content));
  const [activePageIndex, setActivePageIndex] = useState(0);
  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  const activePageIndexRef = useRef(activePageIndex);
  activePageIndexRef.current = activePageIndex;

  // Draw.io Simple UI State
  const [activeTool, setActiveTool] = useState<'select' | 'pan'>('select');
  const activeToolRef = useRef(activeTool);
  activeToolRef.current = activeTool;
  const [isPanDragging, setIsPanDragging] = useState(false);

  const [showShapesPanel, setShowShapesPanel] = useState(
    () => typeof window === 'undefined' || window.innerWidth >= 768
  );
  const [showFormatPanel, setShowFormatPanel] = useState(false);
  const [formatEmptyTab, setFormatEmptyTab] = useState<'page' | 'diagram'>('page');
  const [formatSelectionTab, setFormatSelectionTab] = useState<'style' | 'text' | 'arrange'>('style');
  const [shapeQuery, setShapeQuery] = useState('');
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    recent: true,
    scratchpad: true,
    general: true,
    misc: false,
    advanced: false,
    flowchart: true,
    cloud: true,
    uml: true,
  });
  const [enabledLibraries, setEnabledLibraries] = useState<Record<ShapeLibraryMeta['id'], boolean>>(() => {
    const defaults: Record<ShapeLibraryMeta['id'], boolean> = {
      general: true,
      misc: false,
      advanced: false,
      flowchart: false,
      cloud: false,
      uml: false,
    };
    try {
      const saved = localStorage.getItem('kerno_diagram_libraries');
      return saved ? { ...defaults, ...JSON.parse(saved) } : defaults;
    } catch {
      return defaults;
    }
  });
  const [customLibraries, setCustomLibraries] = useState<CustomShapeLibrary[]>(() => {
    try {
      const saved = localStorage.getItem('kerno_diagram_custom_libraries');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [recentDiagrams, setRecentDiagrams] = useState<Array<{ id: string; name: string; savedAt: string; xml: string }>>(() => {
    try {
      const saved = localStorage.getItem('kerno_diagram_recent');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [recentShapeIds, setRecentShapeIds] = useState<string[]>([]);
  const [scratchpadShapes, setScratchpadShapes] = useState<
    Array<{ id: string; label: string; style: CellStyle; width: number; height: number }>
  >(() => {
    try {
      const saved = localStorage.getItem('kerno_diagram_scratchpad');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Floating pane drag offsets (movable panes like draw.io windows)
  const [shapesPaneOffset, setShapesPaneOffset] = useState({ x: 0, y: 0 });
  const [formatPaneOffset, setFormatPaneOffset] = useState({ x: 0, y: 0 });
  const [minimapOffset, setMinimapOffset] = useState({ x: 0, y: 0 });

  // Active shape drag-and-drop preview overlay
  const [shapeDragState, setShapeDragState] = useState<{
    template: ShapeTemplate;
    clientX: number;
    clientY: number;
    overCanvas: boolean;
    dropLeft: number;
    dropTop: number;
    dropWidth: number;
    dropHeight: number;
    graphX: number;
    graphY: number;
  } | null>(null);

  // Page & View options (matching right sidebar in app.diagrams.net)
  const [autoDefaultStyle, setAutoDefaultStyle] = useState(true);
  const [defaultShadow, setDefaultShadow] = useState(false);
  const [customBgEnabled, setCustomBgEnabled] = useState(false);
  const [customBgColor, setCustomBgColor] = useState('#ffffff');
  const [bgImageUrl, setBgImageUrl] = useState('');
  const [showBgImagePopover, setShowBgImagePopover] = useState(false);
  const [bgImageInput, setBgImageInput] = useState('');
  const [gridEnabled, setGridEnabled] = useState(true);
  const [gridSize, setGridSize] = useState(10);
  const [gridColor, setGridColor] = useState('');
  const [pageView, setPageView] = useState(true);
  const [paperPreset, setPaperPreset] = useState<string>('wide');
  const [paperOrientation, setPaperOrientation] = useState<'landscape' | 'portrait'>('landscape');
  const [customPaperWidth, setCustomPaperWidth] = useState(1440);
  const [customPaperHeight, setCustomPaperHeight] = useState(900);
  const [connectionArrows, setConnectionArrows] = useState(true);
  const [connectionPoints, setConnectionPoints] = useState(true);
  const [guidesEnabled, setGuidesEnabled] = useState(true);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [allowDanglingEdges, setAllowDanglingEdges] = useState(true);
  const [mathTypesetting, setMathTypesetting] = useState(false);
  const [aspectLocked, setAspectLocked] = useState(false);
  const [styleClipboard, setStyleClipboard] = useState<CellStyle | null>(null);

  const connectionPointsRef = useRef(connectionPoints);
  connectionPointsRef.current = connectionPoints;

  // Menus & Overlays
  const [showFileMenu, setShowFileMenu] = useState(false);
  const [fileSubmenu, setFileSubmenu] = useState<
    'openFrom' | 'openRecent' | 'embed' | 'importFrom' | 'libraries' | null
  >(null);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showPlusMenu, setShowPlusMenu] = useState(false);
  const [showPageMenu, setShowPageMenu] = useState(false);
  const [showRightPageMenu, setShowRightPageMenu] = useState(false);
  const [showMinimap, setShowMinimap] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showLibrariesModal, setShowLibrariesModal] = useState(false);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [showSaveAsModal, setShowSaveAsModal] = useState(false);
  const [showPropertiesModal, setShowPropertiesModal] = useState(false);

  const fileMenuRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const rightPageMenuRef = useRef<HTMLDivElement | null>(null);
  const bottomPageMenuRef = useRef<HTMLDivElement | null>(null);
  const libraryFileInputRef = useRef<HTMLInputElement | null>(null);

  const [pasteNotice, setPasteNotice] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const internalClipboardRef = useRef<Cell[]>([]);
  const pasteRepeatRef = useRef(0);
  const lastGraphPointRef = useRef<{ x: number; y: number } | null>(null);
  const lastPastePointRef = useRef<{ x: number; y: number; count: number } | null>(null);
  const saveActionRef = useRef<() => void>(() => {});
  const printActionRef = useRef<() => void>(() => {});

  const showNotice = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    setPasteNotice({ text, tone });
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setPasteNotice(null), 2200);
  }, []);

  // Close menus cleanly on outside click (never trapped by transformed floating panes)
  useEffect(() => {
    const handleDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (fileMenuRef.current && !fileMenuRef.current.contains(target)) {
        setShowFileMenu(false);
        setFileSubmenu(null);
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setShowMoreMenu(false);
      }
      if (rightPageMenuRef.current && !rightPageMenuRef.current.contains(target)) {
        setShowRightPageMenu(false);
      }
      if (bottomPageMenuRef.current && !bottomPageMenuRef.current.contains(target)) {
        setShowPageMenu(false);
      }
    };
    document.addEventListener('mousedown', handleDocMouseDown);
    return () => document.removeEventListener('mousedown', handleDocMouseDown);
  }, []);

  // Persist enabled & custom libraries
  useEffect(() => {
    try {
      localStorage.setItem('kerno_diagram_libraries', JSON.stringify(enabledLibraries));
    } catch {
      // ignore storage errors
    }
  }, [enabledLibraries]);

  useEffect(() => {
    try {
      localStorage.setItem('kerno_diagram_custom_libraries', JSON.stringify(customLibraries));
    } catch {
      // ignore storage errors
    }
  }, [customLibraries]);

  // Graph live viewport & stats
  const [zoomPct, setZoomPct] = useState(100);
  const [viewTranslate, setViewTranslate] = useState({ x: 0, y: 0 });
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [cellStats, setCellStats] = useState({ vertices: 0, edges: 0 });
  const [inspector, setInspector] = useState<SelectionInspectorState | null>(null);

  const rememberLocalPayload = useCallback((payload: string) => {
    const cache = recentLocalPayloadsRef.current;
    cache.add(payload);
    if (cache.size > 40) {
      const oldest = cache.values().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
  }, []);

  const exportCurrentGraphXml = useCallback((graph: Graph) => {
    return new ModelXmlSerializer(graph.getDataModel()).export({ pretty: false });
  }, []);

  const refreshStatsAndSelection = useCallback((graph: Graph) => {
    const parent = graph.getDefaultParent();
    const vertices = graph.getChildVertices(parent).length;
    const edges = graph.getChildEdges(parent).length;
    setCellStats({ vertices, edges });

    const cells = graph.getSelectionCells();
    if (!cells || cells.length === 0) {
      setInspector(null);
      return;
    }

    const hasVertex = cells.some((c) => c.isVertex());
    const hasEdge = cells.some((c) => c.isEdge());
    const primary = cells[0];
    const style = graph.getCurrentCellStyle(primary);
    const geo = primary.getGeometry();
    const fontStyleNum = Number(style.fontStyle || 0);
    const dashPatternStr = String(style.dashPattern || '');
    const strokePattern: 'solid' | 'dashed' | 'dotted' = !style.dashed
      ? 'solid'
      : dashPatternStr.startsWith('2') || dashPatternStr.startsWith('1')
      ? 'dotted'
      : 'dashed';

    setInspector({
      count: cells.length,
      hasVertex,
      hasEdge,
      isGroup: primary.getChildCount() > 0,
      label:
        typeof primary.getValue() === 'string'
          ? primary.getValue()
          : graph.convertValueToString(primary) || '',
      shape: String(style.shape || 'rectangle'),
      fillColor: String(style.fillColor || '#eff6ff'),
      gradientColor: String(style.gradientColor || 'none'),
      gradientDirection: String(style.gradientDirection || 'south'),
      strokeColor: String(style.strokeColor || '#3b82f6'),
      strokePattern,
      fontColor: String(style.fontColor || '#0f172a'),
      fontSize: Number(style.fontSize || 12),
      fontFamily: String(style.fontFamily || 'inherit'),
      strokeWidth: Number(style.strokeWidth ?? 2),
      opacity: Number(style.opacity ?? 100),
      textOpacity: Number(style.textOpacity ?? 100),
      rounded: Boolean(style.rounded),
      arcSize: Number(style.arcSize ?? 15),
      dashed: Boolean(style.dashed),
      shadow: Boolean(style.shadow),
      glass: Boolean(style.glass),
      align: String(style.align || 'center'),
      verticalAlign: String(style.verticalAlign || 'middle'),
      labelPosition: String(style.labelPosition || 'center'),
      verticalLabelPosition: String(style.verticalLabelPosition || 'middle'),
      labelBackgroundColor: String(style.labelBackgroundColor || 'none'),
      labelBorderColor: String(style.labelBorderColor || 'none'),
      spacing: Number(style.spacing ?? 2),
      whiteSpace: String(style.whiteSpace || 'wrap'),
      bold: (fontStyleNum & 1) === 1,
      italic: (fontStyleNum & 2) === 2,
      underline: (fontStyleNum & 4) === 4,
      strikethrough: (fontStyleNum & 8) === 8,
      edgeStyle:
        typeof style.edgeStyle === 'string'
          ? style.edgeStyle
          : style.edgeStyle
          ? 'orthogonalEdgeStyle'
          : 'none',
      curved: Boolean(style.curved),
      startArrow: String(style.startArrow || 'none'),
      endArrow: String(style.endArrow || 'classic'),
      startSize: Number(style.startSize ?? 6),
      endSize: Number(style.endSize ?? 6),
      rotation: Number(style.rotation ?? 0),
      flipH: Boolean(style.flipH),
      flipV: Boolean(style.flipV),
      locked: style.movable === false || style.resizable === false,
      x: Math.round(geo?.x ?? 0),
      y: Math.round(geo?.y ?? 0),
      width: Math.round(geo?.width ?? 0),
      height: Math.round(geo?.height ?? 0),
    });
  }, []);

  const buildCurrentSerializedPayload = useCallback(
    (graph: Graph) => {
      const currentXml = exportCurrentGraphXml(graph);
      const nextPages = pagesRef.current.map((p, idx) =>
        idx === activePageIndexRef.current ? { ...p, xml: currentXml } : p
      );
      pagesRef.current = nextPages;
      return serializePagesToContent(nextPages);
    },
    [exportCurrentGraphXml]
  );

  const flushPendingEmit = useCallback(() => {
    if (emitTimerRef.current) {
      window.clearTimeout(emitTimerRef.current);
      emitTimerRef.current = null;
    }
    const graph = graphRef.current;
    if (!graph) return;
    const payload = buildCurrentSerializedPayload(graph);
    rememberLocalPayload(payload);
    onChangeContentRef.current(payload);
  }, [buildCurrentSerializedPayload, rememberLocalPayload]);

  const scheduleEmit = useCallback(() => {
    if (isHydratingRef.current) return;
    if (emitTimerRef.current) {
      window.clearTimeout(emitTimerRef.current);
    }
    emitTimerRef.current = window.setTimeout(() => {
      emitTimerRef.current = null;
      const graph = graphRef.current;
      if (!graph) return;
      const payload = buildCurrentSerializedPayload(graph);
      rememberLocalPayload(payload);
      onChangeContentRef.current(payload);
    }, 180);
  }, [buildCurrentSerializedPayload, rememberLocalPayload]);

  // Mount maxGraph instance once per diagram note
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    InternalEvent.disableContextMenu(container);

    VertexHandlerConfig.rotationEnabled = true;
    VertexHandlerConfig.selectionColor = '#3b82f6';
    VertexHandlerConfig.selectionStrokeWidth = 1.5;
    EdgeHandlerConfig.virtualBendsEnabled = true;
    EdgeHandlerConfig.selectionColor = '#3b82f6';
    EdgeHandlerConfig.selectionStrokeWidth = 1.5;

    const plugins: GraphPluginConstructor[] = [...getDefaultPlugins(), RubberBandHandler];
    const graph = new Graph(container, undefined, plugins);
    graphRef.current = graph;

    // Disable scrollbars-for-panning so view.setTranslate pans infinitely even on empty canvas
    graph.useScrollbarsForPanning = false;
    graph.setGridEnabled(true);
    graph.setGridSize(10);
    graph.setMultigraph(true);
    graph.setAllowLoops(true);
    graph.setAllowDanglingEdges(true);
    graph.setDisconnectOnMove(false);
    graph.setTooltips(false);
    graph.setBorder(40);
    graph.centerZoom = true;

    const stylesheet = graph.getStylesheet();
    const defaultVertex = stylesheet.getDefaultVertexStyle();
    defaultVertex.shape = 'rectangle';
    defaultVertex.perimeter = 'rectanglePerimeter';
    defaultVertex.fillColor = '#eff6ff';
    defaultVertex.strokeColor = '#3b82f6';
    defaultVertex.fontColor = '#0f172a';
    defaultVertex.strokeWidth = 1.8;
    defaultVertex.fontSize = 13;
    defaultVertex.fontFamily = 'inherit';

    const defaultEdge = stylesheet.getDefaultEdgeStyle();
    defaultEdge.edgeStyle = 'orthogonalEdgeStyle';
    defaultEdge.rounded = true;
    defaultEdge.strokeColor = '#64748b';
    defaultEdge.strokeWidth = 2;
    defaultEdge.fontColor = '#0f172a';
    defaultEdge.fontSize = 11;
    defaultEdge.endArrow = 'classic';
    defaultEdge.labelBackgroundColor = '#ffffff';

    graph.getAllConnectionConstraints = (terminal) => {
      if (!connectionPointsRef.current) return null;
      if (terminal && terminal.cell.isVertex()) {
        return CARDINAL_CONSTRAINTS;
      }
      return null;
    };

    const selectionHandler = graph.getPlugin<SelectionHandler>('SelectionHandler');
    if (selectionHandler) {
      selectionHandler.guidesEnabled = true;
    }

    const undoManager = new UndoManager(60);
    undoManagerRef.current = undoManager;

    const undoListener = (_sender: unknown, evt: { getProperty: (k: string) => any }) => {
      undoManager.undoableEditHappened(evt.getProperty('edit'));
      setCanUndo(undoManager.canUndo());
      setCanRedo(undoManager.canRedo());
    };
    graph.getDataModel().addListener(InternalEvent.UNDO, undoListener);
    graph.getView().addListener(InternalEvent.UNDO, undoListener);

    const modelChangeListener = () => {
      refreshStatsAndSelection(graph);
      setCanUndo(undoManager.canUndo());
      setCanRedo(undoManager.canRedo());
      scheduleEmit();
    };
    graph.getDataModel().addListener(InternalEvent.CHANGE, modelChangeListener);

    const selectionChangeListener = () => {
      refreshStatsAndSelection(graph);
    };
    graph.getSelectionModel().addListener(InternalEvent.CHANGE, selectionChangeListener);

    const syncViewportState = () => {
      const view = graph.getView();
      setZoomPct(Math.round(view.scale * 100));
      setViewTranslate({ x: view.translate.x, y: view.translate.y });
    };
    graph.getView().addListener(InternalEvent.SCALE, syncViewportState);
    graph.getView().addListener(InternalEvent.TRANSLATE, syncViewportState);
    graph.getView().addListener(InternalEvent.SCALE_AND_TRANSLATE, syncViewportState);

    // Load initial page
    isHydratingRef.current = true;
    try {
      const initialPages = parsePagesFromContent(content);
      setPages(initialPages);
      pagesRef.current = initialPages;
      setActivePageIndex(0);
      activePageIndexRef.current = 0;
      loadPageXmlIntoGraph(graph, initialPages[0]?.xml || '');
      undoManager.clear();
      setCanUndo(false);
      setCanRedo(false);
      refreshStatsAndSelection(graph);
    } finally {
      isHydratingRef.current = false;
    }

    // Trackpad two-finger pan + Ctrl/Cmd wheel zoom anchored at cursor
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const view = graph.getView();
      if (e.ctrlKey || e.metaKey) {
        const rect = container.getBoundingClientRect();
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        const nextScale = Math.max(0.2, Math.min(4, view.scale * factor));
        const cursorX = e.clientX - rect.left;
        const cursorY = e.clientY - rect.top;
        const graphX = cursorX / view.scale - view.translate.x;
        const graphY = cursorY / view.scale - view.translate.y;
        const nextTx = cursorX / nextScale - graphX;
        const nextTy = cursorY / nextScale - graphY;
        view.scaleAndTranslate(nextScale, nextTx, nextTy);
      } else {
        const dx = e.deltaX / view.scale;
        const dy = e.deltaY / view.scale;
        view.setTranslate(view.translate.x - dx, view.translate.y - dy);
      }
    };
    container.addEventListener('wheel', handleWheel, { passive: false });

    // Custom pointer pan controller: works in Preview mode (!isEditing), Pan tool, Space+drag, or Middle-click
    let panSession: {
      startX: number;
      startY: number;
      startTx: number;
      startTy: number;
      pointerId: number;
    } | null = null;

    const handleCanvasPointerDown = (e: PointerEvent) => {
      const shouldPan =
        e.button === 1 ||
        spacePressedRef.current ||
        (!isEditingRef.current && e.button === 0) ||
        (activeToolRef.current === 'pan' && e.button === 0);

      if (!shouldPan) return;

      e.preventDefault();
      e.stopPropagation();
      const view = graph.getView();
      panSession = {
        startX: e.clientX,
        startY: e.clientY,
        startTx: view.translate.x,
        startTy: view.translate.y,
        pointerId: e.pointerId,
      };
      setIsPanDragging(true);
      try {
        container.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic events
      }
    };

    const handleCanvasPointerMove = (e: PointerEvent) => {
      if (!panSession || e.pointerId !== panSession.pointerId) return;
      const view = graph.getView();
      const dx = (e.clientX - panSession.startX) / view.scale;
      const dy = (e.clientY - panSession.startY) / view.scale;
      view.setTranslate(panSession.startTx + dx, panSession.startTy + dy);
    };

    const handleCanvasPointerEnd = (e: PointerEvent) => {
      if (!panSession || e.pointerId !== panSession.pointerId) return;
      try {
        container.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      panSession = null;
      setIsPanDragging(false);
    };

    container.addEventListener('pointerdown', handleCanvasPointerDown, true);
    container.addEventListener('pointermove', handleCanvasPointerMove);
    container.addEventListener('pointerup', handleCanvasPointerEnd);
    container.addEventListener('pointercancel', handleCanvasPointerEnd);

    return () => {
      container.removeEventListener('wheel', handleWheel);
      container.removeEventListener('pointerdown', handleCanvasPointerDown, true);
      container.removeEventListener('pointermove', handleCanvasPointerMove);
      container.removeEventListener('pointerup', handleCanvasPointerEnd);
      container.removeEventListener('pointercancel', handleCanvasPointerEnd);
      if (emitTimerRef.current) {
        flushPendingEmit();
      }
      outlineRef.current?.destroy();
      outlineRef.current = null;
      graph.destroy();
      graphRef.current = null;
      undoManagerRef.current = null;
    };
  }, []);

  // Sync Edit vs Preview & Select vs Pan tool behavior
  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;

    if (!isEditing) {
      graph.stopEditing(false);
      graph.clearSelection();
      if (emitTimerRef.current) {
        flushPendingEmit();
      }
    }

    const canInteractCells = isEditing && activeTool === 'select';
    graph.setEnabled(canInteractCells);
    graph.setConnectable(canInteractCells && connectionArrows);
    graph.setCellsSelectable(canInteractCells);
    graph.setCellsEditable(canInteractCells);
    graph.setCellsMovable(canInteractCells);
    graph.setCellsResizable(canInteractCells);
    graph.setPanning(false);

    const rubberBand = graph.getPlugin<RubberBandHandler>('RubberBandHandler');
    if (rubberBand) {
      rubberBand.setEnabled(canInteractCells);
    }
  }, [isEditing, activeTool, connectionArrows, flushPendingEmit]);

  // Sync Grid, Snap, Guides, and Dangling Edges
  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    graph.setGridEnabled(gridEnabled && snapToGrid);
    graph.setGridSize(gridSize);
    graph.setAllowDanglingEdges(allowDanglingEdges);
    const selectionHandler = graph.getPlugin<SelectionHandler>('SelectionHandler');
    if (selectionHandler) {
      selectionHandler.guidesEnabled = guidesEnabled;
    }
  }, [gridEnabled, gridSize, guidesEnabled, snapToGrid, allowDanglingEdges]);

  // Dark/light default edge visibility
  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    const defaultEdge = graph.getStylesheet().getDefaultEdgeStyle();
    defaultEdge.strokeColor = darkMode ? '#94a3b8' : '#475569';
    defaultEdge.fontColor = darkMode ? '#e2e8f0' : '#0f172a';
    defaultEdge.labelBackgroundColor = darkMode ? '#18191b' : '#ffffff';
    graph.refresh();
  }, [darkMode]);

  // External content sync (ignore local auto-save echo)
  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    if (recentLocalPayloadsRef.current.has(content)) return;

    isHydratingRef.current = true;
    try {
      const nextPages = parsePagesFromContent(content);
      setPages(nextPages);
      pagesRef.current = nextPages;
      const safeIdx = Math.min(activePageIndexRef.current, Math.max(0, nextPages.length - 1));
      setActivePageIndex(safeIdx);
      activePageIndexRef.current = safeIdx;
      loadPageXmlIntoGraph(graph, nextPages[safeIdx]?.xml || '');
      undoManagerRef.current?.clear();
      setCanUndo(false);
      setCanRedo(false);
      refreshStatsAndSelection(graph);
    } finally {
      isHydratingRef.current = false;
    }
  }, [content, refreshStatsAndSelection]);

  // Minimap outline lifecycle
  useEffect(() => {
    const graph = graphRef.current;
    const outlineEl = outlineContainerRef.current;
    if (!graph || !showMinimap || !outlineEl) {
      outlineRef.current?.destroy();
      outlineRef.current = null;
      return;
    }
    const outline = new Outline(graph, outlineEl);
    outline.updateOnPan = true;
    outline.update(true);
    outlineRef.current = outline;

    return () => {
      outline.destroy();
      outlineRef.current = null;
    };
  }, [showMinimap]);

  const computeStyleForInsert = useCallback(
    (templateStyle: CellStyle): CellStyle => {
      const base: CellStyle = autoDefaultStyle
        ? { ...templateStyle }
        : {
            ...templateStyle,
            ...(templateStyle.fillColor && templateStyle.fillColor !== 'none'
              ? { fillColor: darkMode ? '#1e2024' : '#ffffff' }
              : {}),
            ...(templateStyle.strokeColor && templateStyle.strokeColor !== 'none'
              ? { strokeColor: darkMode ? '#cbd5e1' : '#0f172a' }
              : {}),
            fontColor: darkMode ? '#f8fafc' : '#0f172a',
          };
      if (defaultShadow && base.shadow === undefined) {
        base.shadow = true;
      }
      return base;
    },
    [autoDefaultStyle, darkMode, defaultShadow]
  );

  const trackRecentShape = useCallback((shapeId: string) => {
    setRecentShapeIds((prev) => [shapeId, ...prev.filter((id) => id !== shapeId)].slice(0, 8));
  }, []);

  const snapCoord = useCallback(
    (val: number) => {
      if (!snapToGrid) return Math.round(val);
      return Math.round(val / gridSize) * gridSize;
    },
    [gridSize, snapToGrid]
  );

  const insertShapeTemplate = useCallback(
    (template: ShapeTemplate, rawX?: number, rawY?: number, targetParent?: Cell | null) => {
      const graph = graphRef.current;
      if (!graph || !isEditingRef.current) return;
      const parent =
        targetParent && graph.isValidDropTarget(targetParent, [])
          ? targetParent
          : graph.getDefaultParent();
      const view = graph.getView();
      const container = graph.getContainer();

      let x = rawX;
      let y = rawY;
      if (x === undefined || y === undefined) {
        const offset = (insertOffsetRef.current % 6) * 24;
        insertOffsetRef.current += 1;
        const centerX = (container.clientWidth / 2) / view.scale - view.translate.x;
        const centerY = (container.clientHeight / 2) / view.scale - view.translate.y;
        x = snapCoord(centerX - template.width / 2 + offset);
        y = snapCoord(centerY - template.height / 2 + offset);
      } else {
        x = snapCoord(x);
        y = snapCoord(y);
      }

      // If dropping inside a container parent, adjust to parent's relative coordinates
      if (parent !== graph.getDefaultParent()) {
        const pState = view.getState(parent);
        if (pState) {
          x -= pState.origin.x;
          y -= pState.origin.y;
        }
      }

      let inserted: Cell | null = null;
      graph.batchUpdate(() => {
        if (template.isEdge) {
          inserted = graph.insertEdge({
            parent,
            value: template.defaultText,
            style: computeStyleForInsert(template.style),
          });
          const geo = inserted.getGeometry()?.clone();
          if (geo) {
            geo.sourcePoint = new Point(x!, y! + Math.round(template.height * 0.65));
            geo.targetPoint = new Point(x! + template.width, y! + Math.round(template.height * 0.25));
            graph.getDataModel().setGeometry(inserted, geo);
          }
        } else {
          inserted = graph.insertVertex({
            parent,
            value: template.defaultText,
            position: [x!, y!],
            size: [template.width, template.height],
            style: computeStyleForInsert(template.style),
          });
        }
      });

      if (inserted) {
        graph.setSelectionCell(inserted);
        setActiveTool('select');
        if (!template.id.startsWith('sp-')) {
          trackRecentShape(template.id);
        }
        refreshStatsAndSelection(graph);
        scheduleEmit();
      }
    },
    [computeStyleForInsert, refreshStatsAndSelection, scheduleEmit, snapCoord, trackRecentShape]
  );

  // Unified Pointer Drag-and-Drop + Click handler for ALL palette items (General, Misc, Advanced, Recent, Scratchpad)
  const startPalettePointerGesture = useCallback(
    (e: React.PointerEvent, template: ShapeTemplate) => {
      if (e.button !== 0 || !isEditingRef.current) return;
      e.preventDefault();
      const startX = e.clientX;
      const startY = e.clientY;
      let dragging = false;

      const computeCanvasDrop = (clientX: number, clientY: number) => {
        const container = containerRef.current;
        const stage = stageRef.current;
        const graph = graphRef.current;
        if (!container || !stage || !graph) {
          return {
            overCanvas: false,
            dropLeft: 0,
            dropTop: 0,
            dropWidth: template.width,
            dropHeight: template.height,
            graphX: 0,
            graphY: 0,
          };
        }
        const rect = container.getBoundingClientRect();
        const stageRect = stage.getBoundingClientRect();
        const overCanvas =
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom;
        const view = graph.getView();
        const rawGraphX = (clientX - rect.left) / view.scale - view.translate.x - template.width / 2;
        const rawGraphY = (clientY - rect.top) / view.scale - view.translate.y - template.height / 2;
        const graphX = snapCoord(rawGraphX);
        const graphY = snapCoord(rawGraphY);
        const screenX = (graphX + view.translate.x) * view.scale + (rect.left - stageRect.left);
        const screenY = (graphY + view.translate.y) * view.scale + (rect.top - stageRect.top);
        return {
          overCanvas,
          dropLeft: screenX,
          dropTop: screenY,
          dropWidth: template.width * view.scale,
          dropHeight: template.height * view.scale,
          graphX,
          graphY,
        };
      };

      const onMove = (ev: PointerEvent) => {
        const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
        if (!dragging && dist > 6) {
          dragging = true;
        }
        if (!dragging) return;
        const pos = computeCanvasDrop(ev.clientX, ev.clientY);
        setShapeDragState({
          template,
          clientX: ev.clientX,
          clientY: ev.clientY,
          ...pos,
        });
      };

      const onUp = (ev: PointerEvent) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        setShapeDragState(null);

        if (!dragging) {
          insertShapeTemplate(template);
          return;
        }

        const pos = computeCanvasDrop(ev.clientX, ev.clientY);
        const graph = graphRef.current;
        const container = containerRef.current;
        if (pos.overCanvas && graph && container) {
          const rect = container.getBoundingClientRect();
          const dropCell = graph.getCellAt(ev.clientX - rect.left, ev.clientY - rect.top);
          insertShapeTemplate(template, pos.graphX, pos.graphY, dropCell);
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [insertShapeTemplate, snapCoord]
  );

  // Draggable helper for moving floating panes (Shapes, Format, Outline Minimap)
  const startPaneDrag = useCallback(
    (
      e: React.PointerEvent,
      currentOffset: { x: number; y: number },
      setOffset: React.Dispatch<React.SetStateAction<{ x: number; y: number }>>
    ) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, input, select')) return;

      e.preventDefault();
      const startX = e.clientX;
      const startY = e.clientY;
      const originX = currentOffset.x;
      const originY = currentOffset.y;

      const onMove = (ev: PointerEvent) => {
        const stage = stageRef.current;
        const maxDx = stage ? stage.clientWidth - 160 : 800;
        const maxDy = stage ? stage.clientHeight - 160 : 600;
        const dx = Math.max(-maxDx, Math.min(maxDx, originX + (ev.clientX - startX)));
        const dy = Math.max(-12, Math.min(maxDy, originY + (ev.clientY - startY)));
        setOffset({ x: dx, y: dy });
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    []
  );

  // Keyboard shortcuts (Space pan, Delete, Undo, Redo, Duplicate, '/' search)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (!inInput && e.code === 'Space') {
        spacePressedRef.current = true;
      }

      if (!inInput && e.key === '/' && isEditingRef.current) {
        e.preventDefault();
        setShowShapesPanel(true);
        searchInputRef.current?.focus();
        return;
      }

      const meta = e.metaKey || e.ctrlKey;
      if (meta && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (e.shiftKey) {
          setShowSaveAsModal(true);
        } else {
          saveActionRef.current();
        }
        return;
      }
      if (meta && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        printActionRef.current();
        return;
      }

      const graph = graphRef.current;
      if (!graph || !isEditingRef.current || inInput || graph.isEditing()) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        const selected = graph.getSelectionCells();
        if (selected.length > 0) {
          e.preventDefault();
          graph.removeCells(selected, true);
        }
      } else if (meta && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undoManagerRef.current?.undo();
      } else if ((meta && e.key.toLowerCase() === 'y') || (meta && e.shiftKey && e.key.toLowerCase() === 'z')) {
        e.preventDefault();
        undoManagerRef.current?.redo();
      } else if (meta && e.key.toLowerCase() === 'd') {
        const selected = graph.getSelectionCells();
        if (selected.length > 0) {
          e.preventDefault();
          const clones = graph.cloneCells(selected);
          graph.batchUpdate(() => {
            graph.addCells(clones, graph.getDefaultParent());
            graph.moveCells(clones, 24, 24);
          });
          graph.setSelectionCells(clones);
        }
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spacePressedRef.current = false;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Multi-page operations
  const switchToPage = (nextIdx: number) => {
    const graph = graphRef.current;
    if (!graph || nextIdx === activePageIndexRef.current) {
      setShowPageMenu(false);
      setShowRightPageMenu(false);
      return;
    }

    const currentXml = exportCurrentGraphXml(graph);
    const updated = pagesRef.current.map((p, idx) =>
      idx === activePageIndexRef.current ? { ...p, xml: currentXml } : p
    );

    isHydratingRef.current = true;
    try {
      setPages(updated);
      pagesRef.current = updated;
      setActivePageIndex(nextIdx);
      activePageIndexRef.current = nextIdx;
      loadPageXmlIntoGraph(graph, updated[nextIdx]?.xml || '');
      undoManagerRef.current?.clear();
      setCanUndo(false);
      setCanRedo(false);
      refreshStatsAndSelection(graph);
    } finally {
      isHydratingRef.current = false;
      setShowPageMenu(false);
      setShowRightPageMenu(false);
    }
  };

  const addNewPage = () => {
    const graph = graphRef.current;
    if (!graph || !isEditing) return;

    const currentXml = exportCurrentGraphXml(graph);
    const updated = pagesRef.current.map((p, idx) =>
      idx === activePageIndexRef.current ? { ...p, xml: currentXml } : p
    );
    const newPage: DiagramPage = {
      id: `page-${Date.now()}`,
      name: `Page-${updated.length + 1}`,
      xml: '',
    };
    const nextPages = [...updated, newPage];
    const nextIdx = nextPages.length - 1;

    isHydratingRef.current = true;
    try {
      setPages(nextPages);
      pagesRef.current = nextPages;
      setActivePageIndex(nextIdx);
      activePageIndexRef.current = nextIdx;
      graph.getDataModel().clear();
      undoManagerRef.current?.clear();
      setCanUndo(false);
      setCanRedo(false);
      refreshStatsAndSelection(graph);
    } finally {
      isHydratingRef.current = false;
    }
    const payload = serializePagesToContent(nextPages);
    rememberLocalPayload(payload);
    onChangeContentRef.current(payload);
  };

  const duplicateActivePage = () => {
    const graph = graphRef.current;
    if (!graph || !isEditing) return;
    const currentXml = exportCurrentGraphXml(graph);
    const updated = pagesRef.current.map((p, idx) =>
      idx === activePageIndexRef.current ? { ...p, xml: currentXml } : p
    );
    const copyPage: DiagramPage = {
      id: `page-${Date.now()}`,
      name: `${updated[activePageIndexRef.current]?.name || 'Page'} Copy`,
      xml: currentXml,
    };
    const nextPages = [...updated, copyPage];
    const nextIdx = nextPages.length - 1;
    isHydratingRef.current = true;
    try {
      setPages(nextPages);
      pagesRef.current = nextPages;
      setActivePageIndex(nextIdx);
      activePageIndexRef.current = nextIdx;
      loadPageXmlIntoGraph(graph, currentXml);
      refreshStatsAndSelection(graph);
    } finally {
      isHydratingRef.current = false;
    }
    const payload = serializePagesToContent(nextPages);
    rememberLocalPayload(payload);
    onChangeContentRef.current(payload);
  };

  const deleteActivePage = () => {
    const graph = graphRef.current;
    if (!graph || pagesRef.current.length <= 1) return;
    const idx = activePageIndexRef.current;
    const nextPages = pagesRef.current.filter((_, i) => i !== idx);
    const nextIdx = Math.max(0, idx - 1);

    isHydratingRef.current = true;
    try {
      setPages(nextPages);
      pagesRef.current = nextPages;
      setActivePageIndex(nextIdx);
      activePageIndexRef.current = nextIdx;
      loadPageXmlIntoGraph(graph, nextPages[nextIdx]?.xml || '');
      refreshStatsAndSelection(graph);
    } finally {
      isHydratingRef.current = false;
      setShowPageMenu(false);
      setShowRightPageMenu(false);
    }
    const payload = serializePagesToContent(nextPages);
    rememberLocalPayload(payload);
    onChangeContentRef.current(payload);
  };

  const renameActivePage = (newName: string) => {
    // Allow clearing all characters while typing; fallback is applied on blur or save
    const nextPages = pagesRef.current.map((p, idx) =>
      idx === activePageIndexRef.current ? { ...p, name: newName } : p
    );
    setPages(nextPages);
    pagesRef.current = nextPages;
    scheduleEmit();
  };

  const finalizeActivePageName = () => {
    const idx = activePageIndexRef.current;
    const current = pagesRef.current[idx];
    if (!current || current.name.trim()) return;
    const fallback = `Page-${idx + 1}`;
    const nextPages = pagesRef.current.map((p, i) => (i === idx ? { ...p, name: fallback } : p));
    setPages(nextPages);
    pagesRef.current = nextPages;
    scheduleEmit();
  };

  const handleSaveToScratchpad = () => {
    const graph = graphRef.current;
    if (!graph) return;
    const cell = graph.getSelectionCell();
    if (!cell || !cell.isVertex()) return;
    const geo = cell.getGeometry();
    const style = { ...cell.getClonedStyle() };
    const label = graph.convertValueToString(cell) || 'Custom';
    const next = [
      {
        id: `sp-${Date.now()}`,
        label,
        style,
        width: Math.round(geo?.width || 140),
        height: Math.round(geo?.height || 64),
      },
      ...scratchpadShapes,
    ].slice(0, 12);
    setScratchpadShapes(next);
    try {
      localStorage.setItem('kerno_diagram_scratchpad', JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
  };

  const handleDuplicateSelected = () => {
    const graph = graphRef.current;
    if (!graph) return;
    const selected = graph.getSelectionCells();
    if (selected.length === 0) return;
    const clones = graph.cloneCells(selected);
    graph.batchUpdate(() => {
      graph.addCells(clones, graph.getDefaultParent());
      graph.moveCells(clones, 24, 24);
    });
    graph.setSelectionCells(clones);
  };

  const handleDeleteSelected = () => {
    const graph = graphRef.current;
    if (!graph) return;
    const selected = graph.getSelectionCells();
    if (selected.length > 0) {
      graph.removeCells(selected, true);
      setInspector(null);
    }
  };

  const applyStyleUpdates = (updates: Record<string, any>) => {
    const graph = graphRef.current;
    if (!graph) return;
    const cells = graph.getSelectionCells();
    if (cells.length === 0) return;
    graph.batchUpdate(() => {
      for (const [key, value] of Object.entries(updates)) {
        graph.setCellStyles(key as any, value, cells);
      }
    });
    refreshStatsAndSelection(graph);
  };

  const updateSelectedLabel = (nextLabel: string) => {
    const graph = graphRef.current;
    if (!graph) return;
    const cells = graph.getSelectionCells();
    if (cells.length === 0) return;
    graph.batchUpdate(() => {
      graph.getDataModel().setValue(cells[0], nextLabel);
    });
    setInspector((prev) => (prev ? { ...prev, label: nextLabel } : null));
  };

  const updateSelectedGeometry = (patch: Partial<{ x: number; y: number; width: number; height: number }>) => {
    const graph = graphRef.current;
    if (!graph) return;
    const cell = graph.getSelectionCell();
    if (!cell) return;
    const geo = cell.getGeometry()?.clone();
    if (!geo) return;
    const oldW = Math.max(20, geo.width);
    const oldH = Math.max(20, geo.height);
    if (patch.x !== undefined) geo.x = patch.x;
    if (patch.y !== undefined) geo.y = patch.y;
    if (patch.width !== undefined) {
      const nextW = Math.max(20, patch.width);
      if (aspectLocked && patch.height === undefined) {
        geo.height = Math.max(20, Math.round((nextW * oldH) / oldW));
      }
      geo.width = nextW;
    }
    if (patch.height !== undefined) {
      const nextH = Math.max(20, patch.height);
      if (aspectLocked && patch.width === undefined) {
        geo.width = Math.max(20, Math.round((nextH * oldW) / oldH));
      }
      geo.height = nextH;
    }
    graph.getDataModel().setGeometry(cell, geo);
    refreshStatsAndSelection(graph);
  };

  const stepZOrder = (direction: 'forward' | 'backward') => {
    const graph = graphRef.current;
    if (!graph) return;
    const cells = graph.getSelectionCells();
    if (cells.length === 0) return;
    const model = graph.getDataModel();
    graph.batchUpdate(() => {
      for (const cell of cells) {
        const parent = cell.getParent();
        if (!parent) continue;
        const idx = parent.getIndex(cell);
        const maxIdx = parent.getChildCount() - 1;
        const targetIdx =
          direction === 'forward' ? Math.min(maxIdx, idx + 1) : Math.max(0, idx - 1);
        if (targetIdx !== idx) {
          model.add(parent, cell, targetIdx);
        }
      }
    });
  };

  const distributeSelected = (axis: 'horizontal' | 'vertical') => {
    const graph = graphRef.current;
    if (!graph) return;
    const cells = graph.getSelectionCells().filter((c) => c.isVertex());
    if (cells.length < 3) return;
    const sorted = [...cells].sort((a, b) => {
      const ga = a.getGeometry();
      const gb = b.getGeometry();
      return axis === 'horizontal' ? (ga?.x ?? 0) - (gb?.x ?? 0) : (ga?.y ?? 0) - (gb?.y ?? 0);
    });
    const first = sorted[0].getGeometry();
    const last = sorted[sorted.length - 1].getGeometry();
    if (!first || !last) return;

    graph.batchUpdate(() => {
      if (axis === 'horizontal') {
        const totalWidth = sorted.reduce((acc, c) => acc + (c.getGeometry()?.width ?? 0), 0);
        const span = last.x + last.width - first.x;
        const gap = (span - totalWidth) / (sorted.length - 1);
        let cursor = first.x;
        for (const c of sorted) {
          const g = c.getGeometry()?.clone();
          if (!g) continue;
          g.x = Math.round(cursor);
          graph.getDataModel().setGeometry(c, g);
          cursor += g.width + gap;
        }
      } else {
        const totalHeight = sorted.reduce((acc, c) => acc + (c.getGeometry()?.height ?? 0), 0);
        const span = last.y + last.height - first.y;
        const gap = (span - totalHeight) / (sorted.length - 1);
        let cursor = first.y;
        for (const c of sorted) {
          const g = c.getGeometry()?.clone();
          if (!g) continue;
          g.y = Math.round(cursor);
          graph.getDataModel().setGeometry(c, g);
          cursor += g.height + gap;
        }
      }
    });
  };

  const matchSelectedDimensions = (dim: 'width' | 'height') => {
    const graph = graphRef.current;
    if (!graph) return;
    const cells = graph.getSelectionCells().filter((c) => c.isVertex());
    if (cells.length < 2) return;
    const refGeo = cells[0].getGeometry();
    if (!refGeo) return;
    graph.batchUpdate(() => {
      for (let i = 1; i < cells.length; i += 1) {
        const g = cells[i].getGeometry()?.clone();
        if (!g) continue;
        if (dim === 'width') g.width = refGeo.width;
        else g.height = refGeo.height;
        graph.getDataModel().setGeometry(cells[i], g);
      }
    });
  };

  const groupSelectedCells = () => {
    const graph = graphRef.current;
    if (!graph) return;
    const cells = graph.getSelectionCells();
    if (cells.length < 2) return;
    const groupCell = new Cell('', undefined, {
      shape: 'rectangle',
      fillColor: 'none',
      strokeColor: '#94a3b8',
      dashed: true,
    });
    const grouped = graph.groupCells(groupCell, 16, cells);
    graph.setSelectionCell(grouped);
    refreshStatsAndSelection(graph);
  };

  const ungroupSelectedCells = () => {
    const graph = graphRef.current;
    if (!graph) return;
    const ungrouped = graph.ungroupCells();
    if (ungrouped.length > 0) {
      graph.setSelectionCells(ungrouped);
    }
    refreshStatsAndSelection(graph);
  };

  const copySelectedStyle = () => {
    const graph = graphRef.current;
    if (!graph) return;
    const primary = graph.getSelectionCell();
    if (!primary) return;
    setStyleClipboard({ ...graph.getCurrentCellStyle(primary) });
  };

  const pasteCopiedStyle = () => {
    if (!styleClipboard) return;
    applyStyleUpdates(styleClipboard);
  };

  const setAsDefaultStyleFromSelection = () => {
    const graph = graphRef.current;
    if (!graph) return;
    const primary = graph.getSelectionCell();
    if (!primary) return;
    const s = graph.getCurrentCellStyle(primary);
    const stylesheet = graph.getStylesheet();
    if (primary.isEdge()) {
      Object.assign(stylesheet.getDefaultEdgeStyle(), s);
    } else {
      Object.assign(stylesheet.getDefaultVertexStyle(), s);
    }
    graph.refresh();
  };

  const applyThemePaletteToAll = (palette: { fill: string; stroke: string; font: string }) => {
    const graph = graphRef.current;
    if (!graph || !isEditing) return;
    const vertices = graph.getChildVertices(graph.getDefaultParent());
    if (vertices.length === 0) return;
    graph.batchUpdate(() => {
      graph.setCellStyles('fillColor', palette.fill, vertices);
      graph.setCellStyles('strokeColor', palette.stroke, vertices);
      graph.setCellStyles('fontColor', palette.font, vertices);
    });
    refreshStatsAndSelection(graph);
  };

  const snapAllVerticesToGrid = () => {
    const graph = graphRef.current;
    if (!graph || !isEditing) return;
    const vertices = graph.getChildVertices(graph.getDefaultParent());
    graph.batchUpdate(() => {
      for (const v of vertices) {
        const g = v.getGeometry()?.clone();
        if (!g) continue;
        g.x = Math.round(g.x / gridSize) * gridSize;
        g.y = Math.round(g.y / gridSize) * gridSize;
        graph.getDataModel().setGeometry(v, g);
      }
    });
    refreshStatsAndSelection(graph);
  };

  const applyAutoLayout = (kind: 'hierarchical-tb' | 'hierarchical-lr' | 'tree' | 'circle') => {
    const graph = graphRef.current;
    if (!graph) return;
    const parent = graph.getDefaultParent();
    graph.batchUpdate(() => {
      if (kind === 'hierarchical-tb') {
        const layout = new HierarchicalLayout(graph, 'north');
        layout.intraCellSpacing = 45;
        layout.interRankCellSpacing = 70;
        layout.execute(parent);
      } else if (kind === 'hierarchical-lr') {
        const layout = new HierarchicalLayout(graph, 'west');
        layout.intraCellSpacing = 45;
        layout.interRankCellSpacing = 80;
        layout.execute(parent);
      } else if (kind === 'tree') {
        const layout = new CompactTreeLayout(graph, false);
        layout.levelDistance = 45;
        layout.nodeDistance = 28;
        layout.execute(parent);
      } else {
        const layout = new CircleLayout(graph);
        layout.execute(parent);
      }
    });
    refreshStatsAndSelection(graph);
  };

  const fitToScreen = () => {
    const graph = graphRef.current;
    if (!graph) return;
    const bounds = graph.getGraphBounds();
    const container = graph.getContainer();
    if (bounds.width <= 0 || bounds.height <= 0 || container.clientWidth <= 0 || container.clientHeight <= 0) {
      graph.getView().scaleAndTranslate(1, 0, 0);
      return;
    }
    const view = graph.getView();
    const currentScale = view.scale;
    const rawW = bounds.width / currentScale;
    const rawH = bounds.height / currentScale;
    const rawX = bounds.x / currentScale - view.translate.x;
    const rawY = bounds.y / currentScale - view.translate.y;

    const pad = 44;
    const scaleX = (container.clientWidth - pad * 2) / rawW;
    const scaleY = (container.clientHeight - pad * 2) / rawH;
    const nextScale = Math.max(0.25, Math.min(1.5, Math.min(scaleX, scaleY)));
    const tx = -rawX + (container.clientWidth / nextScale - rawW) / 2;
    const ty = -rawY + (container.clientHeight / nextScale - rawH) / 2;
    view.scaleAndTranslate(nextScale, tx, ty);
  };

  const buildSvgMarkup = (opts?: Partial<DiagramExportOptions>) => {
    const graph = graphRef.current;
    if (!graph) return null;
    const border = opts?.border ?? 24;
    const transparent = Boolean(opts?.transparent);
    const includeGrid = Boolean(opts?.includeGrid);
    const selectionOnly = Boolean(opts?.selectionOnly && graph.getSelectionCount() > 0);

    const bounds = selectionOnly
      ? graph.getBoundingBox(graph.getSelectionCells()) || graph.getGraphBounds()
      : graph.getGraphBounds();
    const scale = Math.max(0.25, opts?.scale ?? 1);
    const rawW = Math.max(160, Math.ceil(bounds.width) + border * 2);
    const rawH = Math.max(120, Math.ceil(bounds.height) + border * 2);
    const width = Math.round(rawW * scale);
    const height = Math.round(rawH * scale);

    const svgDoc = xmlUtils.createXmlDocument();
    const root = svgDoc.createElementNS(constants.NS_SVG, 'svg');
    root.setAttribute('xmlns', constants.NS_SVG);
    root.setAttribute('xmlns:xlink', constants.NS_XLINK);
    root.setAttribute('width', `${width}px`);
    root.setAttribute('height', `${height}px`);
    root.setAttribute('viewBox', `0 0 ${rawW} ${rawH}`);
    if (opts?.embedDiagramXml) {
      root.setAttribute('content', buildCurrentSerializedPayload(graph));
    }
    svgDoc.appendChild(root);

    if (includeGrid) {
      const defs = svgDoc.createElementNS(constants.NS_SVG, 'defs');
      const pattern = svgDoc.createElementNS(constants.NS_SVG, 'pattern');
      const gSize = Math.max(5, gridSize);
      pattern.setAttribute('id', 'kerno-grid');
      pattern.setAttribute('width', `${gSize}`);
      pattern.setAttribute('height', `${gSize}`);
      pattern.setAttribute('patternUnits', 'userSpaceOnUse');
      const pPath = svgDoc.createElementNS(constants.NS_SVG, 'path');
      pPath.setAttribute('d', `M ${gSize} 0 L 0 0 0 ${gSize}`);
      pPath.setAttribute('fill', 'none');
      pPath.setAttribute('stroke', darkMode ? '#334155' : '#cbd5e1');
      pPath.setAttribute('stroke-width', '0.6');
      pattern.appendChild(pPath);
      defs.appendChild(pattern);
      root.appendChild(defs);
    }

    if (!transparent) {
      const bgRect = svgDoc.createElementNS(constants.NS_SVG, 'rect');
      bgRect.setAttribute('width', '100%');
      bgRect.setAttribute('height', '100%');
      bgRect.setAttribute('fill', customBgEnabled ? customBgColor : darkMode ? '#18191b' : '#ffffff');
      root.appendChild(bgRect);
    }

    if (includeGrid) {
      const gridRect = svgDoc.createElementNS(constants.NS_SVG, 'rect');
      gridRect.setAttribute('width', '100%');
      gridRect.setAttribute('height', '100%');
      gridRect.setAttribute('fill', 'url(#kerno-grid)');
      root.appendChild(gridRect);
    }

    const svgCanvas = new SvgCanvas2D(root, false);
    svgCanvas.translate(Math.round(-bounds.x) + border, Math.round(-bounds.y) + border);

    const imgExport = new ImageExport();
    if (selectionOnly) {
      const states = graph
        .getSelectionCells()
        .map((c) => graph.getView().getState(c))
        .filter((s): s is NonNullable<typeof s> => Boolean(s));
      for (const st of states) {
        imgExport.drawState(st, svgCanvas);
      }
    } else {
      const rootState = graph.getView().getState(graph.getDefaultParent());
      if (rootState) {
        imgExport.drawState(rootState, svgCanvas);
      }
    }

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n${xmlUtils.getXml(root)}`;
    return { xml, rawSvg: xmlUtils.getXml(root), width, height, rawW, rawH };
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const buildHtmlWrapper = (svgMarkup: string, title: string) =>
    `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="UTF-8" />\n<title>${title}</title>\n<style>html,body{margin:0;padding:24px;display:flex;justify-content:center;align-items:center;min-height:100vh;background:${customBgEnabled ? customBgColor : '#ffffff'};box-sizing:border-box}svg{max-width:100%;height:auto}</style>\n</head>\n<body>\n${svgMarkup}\n</body>\n</html>`;

  const printDiagram = (opts?: Partial<DiagramExportOptions>) => {
    const built = buildSvgMarkup({ ...opts, transparent: false });
    if (!built) return;
    const html = buildHtmlWrapper(built.rawSvg, activePage.name || 'Diagram');
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();
    window.setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      window.setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }, 150);
  };

  const exportSvg = (opts?: Partial<DiagramExportOptions>) => {
    const built = buildSvgMarkup(opts);
    if (!built) return;
    const base = (opts?.filename || 'kerno-diagram').replace(/\.(svg|drawio)$/i, '');
    const ext = opts?.embedDiagramXml ? '.drawio.svg' : '.svg';
    triggerDownload(new Blob([built.xml], { type: 'image/svg+xml;charset=utf-8' }), `${base}${ext}`);
    showNotice(`Exported ${base}${ext}`);
  };

  const exportRaster = (format: 'png' | 'jpeg' | 'webp', opts?: Partial<DiagramExportOptions>) => {
    const built = buildSvgMarkup({
      ...opts,
      transparent: format === 'jpeg' ? false : Boolean(opts?.transparent),
    });
    if (!built) return;
    const base = (opts?.filename || 'kerno-diagram').replace(/\.(png|jpe?g|webp)$/i, '');
    const svgBlob = new Blob([built.rawSvg], { type: 'image/svg+xml;charset=utf-8' });
    const svgUrl = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = built.width;
      canvas.height = built.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        if (format === 'jpeg' || !opts?.transparent) {
          ctx.fillStyle = customBgEnabled ? customBgColor : darkMode ? '#18191b' : '#ffffff';
          ctx.fillRect(0, 0, built.width, built.height);
        }
        ctx.drawImage(img, 0, 0, built.width, built.height);
        const mime = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
        canvas.toBlob(
          (blob) => {
            if (blob) {
              triggerDownload(blob, `${base}.${format}`);
              showNotice(`Exported ${base}.${format}`);
            } else {
              showNotice('Could not generate image export.', 'err');
            }
          },
          mime,
          0.95
        );
      }
      URL.revokeObjectURL(svgUrl);
    };
    img.onerror = () => {
      URL.revokeObjectURL(svgUrl);
      showNotice('Image export failed. Try exporting as SVG.', 'err');
    };
    img.src = svgUrl;
  };

  const exportPng = (opts?: Partial<DiagramExportOptions>) => exportRaster('png', opts);

  const exportDrawioXml = (customName?: string) => {
    const graph = graphRef.current;
    if (!graph) return;
    const payload = buildCurrentSerializedPayload(graph);
    const base = (customName || 'kerno-diagram').replace(/\.(drawio|xml)$/i, '');
    triggerDownload(new Blob([payload], { type: 'application/xml;charset=utf-8' }), `${base}.drawio`);
    showNotice(`Saved ${base}.drawio`);
  };

  const handleExportWithOptions = (opts: DiagramExportOptions) => {
    if (opts.format === 'xml') {
      exportDrawioXml(opts.filename);
    } else if (opts.format === 'svg') {
      exportSvg(opts);
    } else if (opts.format === 'html') {
      const built = buildSvgMarkup(opts);
      if (!built) return;
      const base = opts.filename.replace(/\.html?$/i, '');
      const html = buildHtmlWrapper(built.rawSvg, base);
      triggerDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), `${base}.html`);
      showNotice(`Exported ${base}.html`);
    } else if (opts.format === 'pdf') {
      printDiagram(opts);
    } else {
      exportRaster(opts.format, opts);
    }
  };

  const handleCopyMarkupWithOptions = async (opts: DiagramExportOptions) => {
    const graph = graphRef.current;
    if (!graph) return;
    try {
      let text = '';
      if (opts.format === 'xml') {
        text = buildCurrentSerializedPayload(graph);
      } else if (opts.format === 'html') {
        const built = buildSvgMarkup(opts);
        if (!built) return;
        text = buildHtmlWrapper(built.rawSvg, opts.filename);
      } else {
        const built = buildSvgMarkup(opts);
        if (!built) return;
        text = built.xml;
      }
      await navigator.clipboard.writeText(text);
      showNotice(`Copied ${opts.format.toUpperCase()} to clipboard`);
    } catch {
      showNotice('Clipboard permission denied.', 'err');
    }
  };

  const saveRecentSnapshot = () => {
    const graph = graphRef.current;
    if (!graph) return;
    const xml = buildCurrentSerializedPayload(graph);
    const entry = {
      id: `rec-${Date.now()}`,
      name: activePage.name.trim() || 'Untitled Diagram',
      savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      xml,
    };
    setRecentDiagrams((prev) => {
      const next = [entry, ...prev.filter((r) => r.xml !== xml)].slice(0, 6);
      try {
        localStorage.setItem('kerno_diagram_recent', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    rememberLocalPayload(xml);
    onChangeContentRef.current(xml);
    showNotice('Diagram saved');
  };
  saveActionRef.current = saveRecentSnapshot;
  printActionRef.current = () => printDiagram();

  const handleImportLibraryFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseCustomLibraryFile(text, file.name);
      if (!parsed) {
        showNotice('Invalid shape library file (.xml / .json).', 'err');
        return;
      }
      setCustomLibraries((prev) => [...prev, parsed]);
      setOpenSections((prev) => ({ ...prev, [parsed.id]: true }));
      showNotice(`Added library "${parsed.name}" (${parsed.items.length} shapes)`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handlePasteFromClipboardAction = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        showNotice('Clipboard is empty.', 'err');
        return;
      }
      await applyImportedDiagramText(text, false);
    } catch {
      showNotice('Clipboard blocked. Press Ctrl+V / Cmd+V on the canvas instead.', 'err');
    }
  };

  const getUserTargetGraphPoint = useCallback((graph: Graph) => {
    if (lastGraphPointRef.current) return lastGraphPointRef.current;
    const container = containerRef.current;
    const view = graph.getView();
    const scale = view.scale || 1;
    if (!container) return { x: 240, y: 180 };
    const rect = container.getBoundingClientRect();
    return {
      x: rect.width / 2 / scale - view.translate.x,
      y: rect.height / 2 / scale - view.translate.y,
    };
  }, []);

  const moveCellsToUserPoint = useCallback(
    (graph: Graph, cells: Cell[]) => {
      if (cells.length === 0) return;
      const target = getUserTargetGraphPoint(graph);

      // Compute bounding box center of pasted cells directly from geometry
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const cell of cells) {
        const geo = cell.getGeometry();
        if (!geo) continue;
        if (!geo.relative && geo.width > 0 || geo.height > 0) {
          if (geo.x < minX) minX = geo.x;
          if (geo.y < minY) minY = geo.y;
          if (geo.x + geo.width > maxX) maxX = geo.x + geo.width;
          if (geo.y + geo.height > maxY) maxY = geo.y + geo.height;
        }
        if (geo.sourcePoint) {
          minX = Math.min(minX, geo.sourcePoint.x);
          minY = Math.min(minY, geo.sourcePoint.y);
          maxX = Math.max(maxX, geo.sourcePoint.x);
          maxY = Math.max(maxY, geo.sourcePoint.y);
        }
        if (geo.targetPoint) {
          minX = Math.min(minX, geo.targetPoint.x);
          minY = Math.min(minY, geo.targetPoint.y);
          maxX = Math.max(maxX, geo.targetPoint.x);
          maxY = Math.max(maxY, geo.targetPoint.y);
        }
        if (geo.points) {
          for (const pt of geo.points) {
            minX = Math.min(minX, pt.x);
            minY = Math.min(minY, pt.y);
            maxX = Math.max(maxX, pt.x);
            maxY = Math.max(maxY, pt.y);
          }
        }
      }

      if (!Number.isFinite(minX) || !Number.isFinite(minY)) return;
      const centerX = (minX + maxX) / 2;
      const centerY = (minY + maxY) / 2;

      let cascade = 0;
      const prev = lastPastePointRef.current;
      if (prev && Math.hypot(prev.x - target.x, prev.y - target.y) < 10) {
        cascade = prev.count;
        lastPastePointRef.current = { x: target.x, y: target.y, count: Math.min(prev.count + 1, 8) };
      } else {
        lastPastePointRef.current = { x: target.x, y: target.y, count: 1 };
      }

      let dx = target.x - centerX + cascade * 20;
      let dy = target.y - centerY + cascade * 20;
      if (snapToGrid && gridSize > 1) {
        dx = Math.round(dx / gridSize) * gridSize;
        dy = Math.round(dy / gridSize) * gridSize;
      }
      graph.moveCells(cells, dx, dy);
    },
    [getUserTargetGraphPoint, gridSize, snapToGrid]
  );

  const applyImportedDiagramText = useCallback(
    async (text: string, mergeIntoCurrent = false) => {
      if (!text || !graphRef.current) return;
      const graph = graphRef.current;
      const parsed = await parseDrawioImport(text);
      if (!parsed.ok) {
        showNotice(parsed.error, 'err');
        return;
      }

      const nextPages = parsePagesFromContent(parsed.content);
      const existingCells = graph.getChildCells(graph.getDefaultParent(), true, true);

      // Merge pasted shapes onto the current page at the user's cursor / viewport center
      if (mergeIntoCurrent && existingCells.length > 0 && nextPages.length === 1 && nextPages[0]?.xml) {
        const xml = nextPages[0].xml.trim();
        if (xml.startsWith('<')) {
          try {
            const doc = xmlUtils.parseXml(xml);
            const modelEl =
              doc.documentElement?.tagName === 'GraphDataModel' ||
              doc.documentElement?.tagName === 'mxGraphModel'
                ? doc.documentElement
                : doc.querySelector('GraphDataModel, mxGraphModel');
            if (modelEl) {
              const tempModel = new GraphDataModel();
              new ModelXmlSerializer(tempModel);
              new Codec(doc).decode(modelEl, tempModel);
              const root = tempModel.getRoot();
              const defaultLayer = root?.getChildAt(0);
              const incoming = defaultLayer ? defaultLayer.getChildren() : [];
              if (incoming.length > 0) {
                const cloned = graph.cloneCells(incoming);
                graph.batchUpdate(() => {
                  graph.addCells(cloned, graph.getDefaultParent());
                  moveCellsToUserPoint(graph, cloned);
                });
                graph.setSelectionCells(cloned);
                refreshStatsAndSelection(graph);
                scheduleEmit();
                showNotice(`Pasted ${cloned.length} shape${cloned.length === 1 ? '' : 's'}`);
                return;
              }
            }
          } catch {
            // fall through to full replace
          }
        }
      }

      isHydratingRef.current = true;
      try {
        setPages(nextPages);
        pagesRef.current = nextPages;
        setActivePageIndex(0);
        activePageIndexRef.current = 0;
        loadPageXmlIntoGraph(graph, nextPages[0]?.xml || '');
        if (mergeIntoCurrent) {
          const loadedCells = graph.getChildCells(graph.getDefaultParent(), true, true);
          if (loadedCells.length > 0) {
            graph.batchUpdate(() => {
              moveCellsToUserPoint(graph, loadedCells);
            });
            graph.setSelectionCells(loadedCells);
          }
        }
        refreshStatsAndSelection(graph);
      } finally {
        isHydratingRef.current = false;
      }
      scheduleEmit();
      if (mergeIntoCurrent) {
        const loadedCount = graph.getChildCells(graph.getDefaultParent(), true, true).length;
        showNotice(`Pasted ${loadedCount} shape${loadedCount === 1 ? '' : 's'}`);
      } else {
        requestAnimationFrame(() => {
          if (graphRef.current) fitToScreen();
        });
      }
    },
    [fitToScreen, moveCellsToUserPoint, refreshStatsAndSelection, scheduleEmit, showNotice]
  );

  const handleImportXmlFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !graphRef.current) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (text) void applyImportedDiagramText(text, false);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Track user's latest pointer position in graph coordinates for cursor-anchored pasting
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const updatePointer = (e: PointerEvent) => {
      const graph = graphRef.current;
      if (!graph) return;
      const rect = container.getBoundingClientRect();
      const view = graph.getView();
      const scale = view.scale || 1;
      lastGraphPointRef.current = {
        x: (e.clientX - rect.left) / scale - view.translate.x,
        y: (e.clientY - rect.top) / scale - view.translate.y,
      };
    };
    container.addEventListener('pointermove', updatePointer, { passive: true });
    container.addEventListener('pointerdown', updatePointer, { passive: true });
    return () => {
      container.removeEventListener('pointermove', updatePointer);
      container.removeEventListener('pointerdown', updatePointer);
    };
  }, []);

  // Support Ctrl/Cmd+C, Ctrl/Cmd+X, and Ctrl/Cmd+V in Edit mode (both internal shapes & external draw.io XML)
  useEffect(() => {
    if (!isEditing) return;

    const isEditableTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      return Boolean(
        el &&
          (el.tagName === 'INPUT' ||
            el.tagName === 'TEXTAREA' ||
            el.tagName === 'SELECT' ||
            el.isContentEditable)
      );
    };

    const serializeCellsToXml = (graph: Graph, cells: Cell[]): string => {
      const tempModel = new GraphDataModel();
      const tempRoot = tempModel.getRoot();
      const tempLayer = tempRoot?.getChildAt(0);
      if (!tempLayer) return '';
      const clones = graph.cloneCells(cells);
      for (const c of clones) {
        tempModel.add(tempLayer, c);
      }
      return new ModelXmlSerializer(tempModel).export({ pretty: false });
    };

    const handleCopyOrCut = (e: ClipboardEvent, isCut: boolean) => {
      const graph = graphRef.current;
      if (!graph || isEditableTarget(e.target) || graph.isEditing()) return;
      const selected = graph.getSelectionCells();
      if (selected.length === 0) return;

      e.preventDefault();
      internalClipboardRef.current = graph.cloneCells(selected);
      pasteRepeatRef.current = 0;
      lastPastePointRef.current = null;

      const xml = serializeCellsToXml(graph, selected);
      if (xml && e.clipboardData) {
        e.clipboardData.setData('text/plain', xml);
        e.clipboardData.setData('text/xml', xml);
      }

      if (isCut) {
        graph.removeCells(selected, true);
        refreshStatsAndSelection(graph);
        scheduleEmit();
        showNotice(`Cut ${selected.length} shape${selected.length === 1 ? '' : 's'}`);
      } else {
        showNotice(`Copied ${selected.length} shape${selected.length === 1 ? '' : 's'}`);
      }
    };

    const handleCopy = (e: ClipboardEvent) => handleCopyOrCut(e, false);
    const handleCut = (e: ClipboardEvent) => handleCopyOrCut(e, true);

    const handlePaste = (e: ClipboardEvent) => {
      const graph = graphRef.current;
      if (!graph || isEditableTarget(e.target) || graph.isEditing()) return;

      const external = extractDrawioFromClipboard(e.clipboardData);
      if (external) {
        e.preventDefault();
        void applyImportedDiagramText(external, true);
        return;
      }

      if (internalClipboardRef.current.length > 0) {
        e.preventDefault();
        const clones = graph.cloneCells(internalClipboardRef.current);
        graph.batchUpdate(() => {
          graph.addCells(clones, graph.getDefaultParent());
          moveCellsToUserPoint(graph, clones);
        });
        graph.setSelectionCells(clones);
        refreshStatsAndSelection(graph);
        scheduleEmit();
        showNotice(`Pasted ${clones.length} shape${clones.length === 1 ? '' : 's'}`);
      }
    };

    window.addEventListener('copy', handleCopy);
    window.addEventListener('cut', handleCut);
    window.addEventListener('paste', handlePaste);
    return () => {
      window.removeEventListener('copy', handleCopy);
      window.removeEventListener('cut', handleCut);
      window.removeEventListener('paste', handlePaste);
    };
  }, [isEditing, applyImportedDiagramText, moveCellsToUserPoint, refreshStatsAndSelection, scheduleEmit, showNotice]);

  const handleBgImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBgImageUrl(reader.result);
        setBgImageInput(reader.result);
        setShowBgImagePopover(false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const allShapeTemplates = useMemo(
    () => [...SHAPE_LIBRARY, ...EXTRA_SHAPE_TEMPLATES],
    []
  );

  const filteredShapes = useMemo(() => {
    const q = shapeQuery.trim().toLowerCase();
    if (!q) return allShapeTemplates;
    return allShapeTemplates.filter(
      (s) => s.label.toLowerCase().includes(q) || s.id.toLowerCase().includes(q)
    );
  }, [shapeQuery, allShapeTemplates]);

  const generalShapes = useMemo(() => filteredShapes.filter((s) => s.category === 'general'), [filteredShapes]);
  const miscShapes = useMemo(() => filteredShapes.filter((s) => s.category === 'misc'), [filteredShapes]);
  const advancedShapes = useMemo(() => filteredShapes.filter((s) => s.category === 'advanced'), [filteredShapes]);
  const flowchartShapes = useMemo(() => filteredShapes.filter((s) => s.category === 'flowchart'), [filteredShapes]);
  const cloudShapes = useMemo(() => filteredShapes.filter((s) => s.category === 'cloud'), [filteredShapes]);
  const umlShapes = useMemo(() => filteredShapes.filter((s) => s.category === 'uml'), [filteredShapes]);
  const recentTemplates = useMemo(
    () =>
      recentShapeIds
        .map((id) => allShapeTemplates.find((s) => s.id === id))
        .filter((s): s is ShapeTemplate => Boolean(s)),
    [recentShapeIds, allShapeTemplates]
  );

  const activePage = pages[activePageIndex] || { id: 'page-1', name: 'Page-1', xml: '' };

  const effectivePaperDims = useMemo(() => {
    if (!pageView || paperPreset === 'infinite') return null;
    const preset = PAPER_PRESETS.find((p) => p.id === paperPreset);
    const baseW = preset ? preset.width : customPaperWidth;
    const baseH = preset ? preset.height : customPaperHeight;
    if (!baseW || !baseH) return null;
    const w = paperOrientation === 'landscape' ? Math.max(baseW, baseH) : Math.min(baseW, baseH);
    const h = paperOrientation === 'landscape' ? Math.min(baseW, baseH) : Math.max(baseW, baseH);
    return { width: w, height: h };
  }, [pageView, paperPreset, paperOrientation, customPaperWidth, customPaperHeight]);

  const scaleFactor = zoomPct / 100;
  const canvasSurfaceStyle: React.CSSProperties = {
    ...(gridEnabled
      ? ({
          '--drawio-grid': `${Math.max(4, gridSize * scaleFactor)}px`,
          '--drawio-grid-x': `${Math.round(viewTranslate.x * scaleFactor)}px`,
          '--drawio-grid-y': `${Math.round(viewTranslate.y * scaleFactor)}px`,
          ...(gridColor
            ? {
                '--drawio-grid-minor': `${gridColor}26`,
                '--drawio-grid-major': `${gridColor}55`,
              }
            : {}),
        } as React.CSSProperties)
      : {}),
    ...(customBgEnabled ? { backgroundColor: customBgColor } : {}),
  };

  return (
    <div
      tabIndex={-1}
      className="h-full flex flex-col bg-slate-100 dark:bg-[#1e2022] text-slate-900 dark:text-slate-100 select-none overflow-hidden focus:outline-none relative"
    >
      {/* Hidden XML, Library & Background image inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xml,.drawio,text/xml,application/xml"
        onChange={handleImportXmlFile}
        className="hidden"
      />
      <input
        ref={libraryFileInputRef}
        type="file"
        accept=".xml,.json,.drawio,text/xml,application/json"
        onChange={handleImportLibraryFile}
        className="hidden"
      />
      <input
        ref={bgImageInputRef}
        type="file"
        accept="image/*"
        onChange={handleBgImageFile}
        className="hidden"
      />

      {/* Top Draw.io "Simple" Header Bar */}
      <header className="h-12 shrink-0 px-3 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#1e2022] flex items-center justify-between gap-2 z-30">
        {/* Left cluster: File + Sidebar Toggle + Undo/Redo + Layout */}
        <div className="flex items-center gap-1 min-w-0">
          <div className="relative" ref={fileMenuRef}>
            <button
              type="button"
              onClick={() => {
                setShowFileMenu((v) => !v);
                setFileSubmenu(null);
              }}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                showFileMenu
                  ? 'bg-[#4a7cff]/20 text-[#4a7cff]'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
            >
              File
            </button>
            {showFileMenu && (
              <div className="absolute left-0 top-full mt-1.5 w-60 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#232529] shadow-2xl py-1.5 z-50 text-xs text-slate-800 dark:text-slate-100">
                {/* New... */}
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    setFileSubmenu(null);
                    if (isEditing) {
                      addNewPage();
                    }
                  }}
                  disabled={!isEditing}
                  className="w-full flex items-center gap-3 px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 text-left"
                >
                  <PlusCircle className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>New...</span>
                </button>

                {/* Open from > */}
                <div
                  className="relative"
                  onMouseEnter={() => setFileSubmenu('openFrom')}
                >
                  <button
                    type="button"
                    onClick={() => setFileSubmenu((s) => (s === 'openFrom' ? null : 'openFrom'))}
                    className="w-full flex items-center justify-between gap-2 px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-white/10 text-left"
                  >
                    <span className="flex items-center gap-3">
                      <FileInput className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>Open from</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                  {fileSubmenu === 'openFrom' && (
                    <div className="absolute left-full top-0 ml-1 w-52 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#232529] shadow-2xl p-1.5 z-50 space-y-0.5">
                      <button
                        type="button"
                        disabled={!isEditing}
                        onClick={() => {
                          setShowFileMenu(false);
                          setFileSubmenu(null);
                          fileInputRef.current?.click();
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 text-left"
                      >
                        <Upload className="w-3.5 h-3.5 text-slate-400" />
                        <span>Device (.drawio / .xml)</span>
                      </button>
                      <button
                        type="button"
                        disabled={!isEditing}
                        onClick={() => {
                          setShowFileMenu(false);
                          setFileSubmenu(null);
                          void handlePasteFromClipboardAction();
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 text-left"
                      >
                        <Clipboard className="w-3.5 h-3.5 text-slate-400" />
                        <span>Clipboard XML</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Open recent > */}
                <div
                  className="relative"
                  onMouseEnter={() => setFileSubmenu('openRecent')}
                >
                  <button
                    type="button"
                    onClick={() => setFileSubmenu((s) => (s === 'openRecent' ? null : 'openRecent'))}
                    className="w-full flex items-center justify-between gap-2 px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-white/10 text-left"
                  >
                    <span className="flex items-center gap-3">
                      <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>Open recent</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                  {fileSubmenu === 'openRecent' && (
                    <div className="absolute left-full top-0 ml-1 w-56 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#232529] shadow-2xl p-1.5 z-50 space-y-0.5">
                      {recentDiagrams.length === 0 ? (
                        <p className="px-2.5 py-2 text-[11px] text-slate-400">No recent snapshots</p>
                      ) : (
                        recentDiagrams.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            disabled={!isEditing}
                            onClick={() => {
                              setShowFileMenu(false);
                              setFileSubmenu(null);
                              void applyImportedDiagramText(item.xml, false);
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 text-left"
                          >
                            <span className="truncate">{item.name}</span>
                            <span className="text-[10px] text-slate-400 shrink-0">{item.savedAt}</span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>

                <div className="my-1 border-t border-slate-200 dark:border-white/10" />

                {/* Save & Save as... */}
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    setFileSubmenu(null);
                    saveRecentSnapshot();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-white/10 text-left"
                >
                  <span className="flex items-center gap-3">
                    <Save className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Save</span>
                  </span>
                  <span className="text-[11px] text-slate-400">⌘+S</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    setFileSubmenu(null);
                    setShowSaveAsModal(true);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-white/10 text-left"
                >
                  <span className="flex items-center gap-3">
                    <FileCode2 className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Save as...</span>
                  </span>
                  <span className="text-[11px] text-slate-400">⌘+⇧+S</span>
                </button>

                <div className="my-1 border-t border-slate-200 dark:border-white/10" />

                {/* Rename & Make a copy */}
                <button
                  type="button"
                  disabled={!isEditing}
                  onClick={() => {
                    setShowFileMenu(false);
                    setFileSubmenu(null);
                    setShowRenameModal(true);
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 text-left"
                >
                  <PenLine className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Rename...</span>
                </button>
                <button
                  type="button"
                  disabled={!isEditing}
                  onClick={() => {
                    setShowFileMenu(false);
                    setFileSubmenu(null);
                    duplicateActivePage();
                    showNotice('Page duplicated');
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 text-left"
                >
                  <Copy className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Make a copy...</span>
                </button>

                <div className="my-1 border-t border-slate-200 dark:border-white/10" />

                {/* Properties... */}
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    setFileSubmenu(null);
                    setShowPropertiesModal(true);
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-white/10 text-left"
                >
                  <Settings className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Properties...</span>
                </button>

                <div className="my-1 border-t border-slate-200 dark:border-white/10" />

                {/* Export... */}
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    setFileSubmenu(null);
                    setShowExportModal(true);
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-white/10 text-left"
                >
                  <Download className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Export...</span>
                </button>

                {/* Embed > */}
                <div
                  className="relative"
                  onMouseEnter={() => setFileSubmenu('embed')}
                >
                  <button
                    type="button"
                    onClick={() => setFileSubmenu((s) => (s === 'embed' ? null : 'embed'))}
                    className="w-full flex items-center justify-between gap-2 px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-white/10 text-left"
                  >
                    <span className="flex items-center gap-3">
                      <Code2 className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>Embed</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                  {fileSubmenu === 'embed' && (
                    <div className="absolute left-full top-0 ml-1 w-44 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#232529] shadow-2xl p-1.5 z-50 space-y-0.5">
                      {(['html', 'svg', 'xml'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => {
                            setShowFileMenu(false);
                            setFileSubmenu(null);
                            void handleCopyMarkupWithOptions({
                              format: fmt,
                              scale: 1,
                              border: 24,
                              transparent: false,
                              includeGrid: false,
                              selectionOnly: false,
                              embedDiagramXml: fmt === 'svg',
                              filename: activePage.name || 'kerno-diagram',
                            });
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-left"
                        >
                          <Code2 className="w-3.5 h-3.5 text-slate-400" />
                          <span>Copy as {fmt.toUpperCase()}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Import from > */}
                <div
                  className="relative"
                  onMouseEnter={() => setFileSubmenu('importFrom')}
                >
                  <button
                    type="button"
                    onClick={() => setFileSubmenu((s) => (s === 'importFrom' ? null : 'importFrom'))}
                    className="w-full flex items-center justify-between gap-2 px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-white/10 text-left"
                  >
                    <span className="flex items-center gap-3">
                      <FileUp className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>Import from</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                  {fileSubmenu === 'importFrom' && (
                    <div className="absolute left-full top-0 ml-1 w-52 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#232529] shadow-2xl p-1.5 z-50 space-y-0.5">
                      <button
                        type="button"
                        disabled={!isEditing}
                        onClick={() => {
                          setShowFileMenu(false);
                          setFileSubmenu(null);
                          fileInputRef.current?.click();
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 text-left"
                      >
                        <Upload className="w-3.5 h-3.5 text-slate-400" />
                        <span>Device (.drawio / .xml)</span>
                      </button>
                      <button
                        type="button"
                        disabled={!isEditing}
                        onClick={() => {
                          setShowFileMenu(false);
                          setFileSubmenu(null);
                          libraryFileInputRef.current?.click();
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 text-left"
                      >
                        <Library className="w-3.5 h-3.5 text-slate-400" />
                        <span>Shape Library (.xml)</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="my-1 border-t border-slate-200 dark:border-white/10" />

                {/* Libraries > */}
                <div
                  className="relative"
                  onMouseEnter={() => setFileSubmenu('libraries')}
                >
                  <button
                    type="button"
                    onClick={() => setFileSubmenu((s) => (s === 'libraries' ? null : 'libraries'))}
                    className="w-full flex items-center justify-between gap-2 px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-white/10 text-left"
                  >
                    <span className="flex items-center gap-3">
                      <Library className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>Libraries</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                  {fileSubmenu === 'libraries' && (
                    <div className="absolute left-full top-0 ml-1 w-56 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#232529] shadow-2xl p-1.5 z-50 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setShowFileMenu(false);
                          setFileSubmenu(null);
                          setShowLibrariesModal(true);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 font-medium text-left"
                      >
                        <Library className="w-3.5 h-3.5 text-[#4a7cff]" />
                        <span>Manage Shape Libraries…</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowFileMenu(false);
                          setFileSubmenu(null);
                          libraryFileInputRef.current?.click();
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-left"
                      >
                        <Upload className="w-3.5 h-3.5 text-slate-400" />
                        <span>Import Library (.xml / .json)</span>
                      </button>
                      <div className="my-1 border-t border-slate-200 dark:border-white/10" />
                      {BUILTIN_LIBRARIES.filter((l) => l.id !== 'general').map((lib) => (
                        <button
                          key={lib.id}
                          type="button"
                          onClick={() =>
                            setEnabledLibraries((prev) => ({ ...prev, [lib.id]: !prev[lib.id] }))
                          }
                          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-left"
                        >
                          <span>{lib.name}</span>
                          {enabledLibraries[lib.id] && <Check className="w-3.5 h-3.5 text-[#4a7cff]" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="my-1 border-t border-slate-200 dark:border-white/10" />

                {/* Print... */}
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    setFileSubmenu(null);
                    printDiagram();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-white/10 text-left"
                >
                  <span className="flex items-center gap-3">
                    <Printer className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Print...</span>
                  </span>
                  <span className="text-[11px] text-slate-400">⌘+P</span>
                </button>

                <div className="my-1 border-t border-slate-200 dark:border-white/10" />

                {/* Close */}
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    setFileSubmenu(null);
                    setShowFormatPanel(false);
                    setShowShapesPanel(false);
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-white/10 text-left"
                >
                  <X className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Close</span>
                </button>
              </div>
            )}
          </div>

          {isEditing && (
            <>
              <div className="w-px h-5 bg-slate-200 dark:bg-white/10 mx-1" />
              <button
                type="button"
                onClick={() => setShowShapesPanel((v) => !v)}
                className={`p-1.5 rounded-lg border transition-colors ${
                  showShapesPanel
                    ? 'border-[#4a7cff] bg-[#4a7cff]/15 text-[#4a7cff]'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10'
                }`}
                title="Toggle Shapes Sidebar"
              >
                <PanelLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => undoManagerRef.current?.undo()}
                disabled={!canUndo}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30"
                title="Undo (Ctrl+Z)"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => undoManagerRef.current?.redo()}
                disabled={!canRedo}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30"
                title="Redo (Ctrl+Y)"
              >
                <Redo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => applyAutoLayout('hierarchical-tb')}
                className="hidden sm:inline-flex p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
                title="Auto Arrange Layout"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        {/* Center Floating Tool Dock (matches app.diagrams.net center pill) */}
        {isEditing ? (
          <div className="flex items-center gap-0.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100/90 dark:bg-[#2a2c30] p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setActiveTool('select')}
              className={`p-1.5 rounded-lg transition-colors ${
                activeTool === 'select'
                  ? 'bg-[#4a7cff]/20 text-[#4a7cff]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10'
              }`}
              title="Select & Connect (Pointer)"
            >
              <MousePointer2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTool('pan')}
              className={`p-1.5 rounded-lg transition-colors ${
                activeTool === 'pan'
                  ? 'bg-[#4a7cff]/20 text-[#4a7cff]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10'
              }`}
              title="Pan Canvas (Hand / Space+Drag)"
            >
              <Hand className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => insertShapeTemplate(SHAPE_LIBRARY[0])}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10"
              title="Insert Rectangle"
            >
              <Square className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => insertShapeTemplate(SHAPE_LIBRARY.find((s) => s.id === 'connectorOrtho')!)}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10"
              title="Insert Connector"
            >
              <TrendingUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => insertShapeTemplate(SHAPE_LIBRARY.find((s) => s.id === 'text')!)}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10"
              title="Insert Text"
            >
              <Type className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => insertShapeTemplate(SHAPE_LIBRARY.find((s) => s.id === 'curvedArrow')!)}
              className="hidden sm:inline-flex p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10"
              title="Insert Curved Connector"
            >
              <Spline className="w-4 h-4" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowPlusMenu((v) => !v)}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10"
                title="Insert More Shapes"
              >
                <Plus className="w-4 h-4" />
              </button>
              {showPlusMenu && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setShowPlusMenu(false)} />
                  <div className="absolute right-0 mt-2 w-48 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#25272b] shadow-xl p-1.5 z-40 text-xs space-y-0.5">
                    {['rhombus', 'ellipse', 'cylinder', 'cloud', 'swimlane', 'actor', 'card', 'callout'].map((id) => {
                      const tpl = SHAPE_LIBRARY.find((s) => s.id === id);
                      if (!tpl) return null;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            setShowPlusMenu(false);
                            insertShapeTemplate(tpl);
                          }}
                          className="w-full flex items-center gap-2 text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
                        >
                          <span className="text-slate-500 dark:text-slate-300 scale-75">{tpl.glyph}</span>
                          <span>{tpl.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Hand className="w-3.5 h-3.5 text-slate-400" />
              <span>Preview · Drag to pan · {cellStats.vertices} shape(s)</span>
            </span>
          </div>
        )}

        {/* Right cluster: Search + Format Panel Toggle + Overflow */}
        <div className="flex items-center gap-1.5">
          {isEditing && (
            <div className="hidden md:flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#27292d] px-2.5 py-1 w-40 lg:w-48">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={shapeQuery}
                onChange={(e) => {
                  setShapeQuery(e.target.value);
                  if (!showShapesPanel) setShowShapesPanel(true);
                }}
                placeholder="Search"
                className="w-full bg-transparent text-xs focus:outline-none placeholder:text-slate-400"
              />
              <span className="text-[10px] px-1 py-0.5 rounded bg-slate-200/80 dark:bg-white/10 text-slate-500 dark:text-slate-400 font-mono">
                /
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowFormatPanel((v) => !v)}
            className={`p-1.5 rounded-lg border transition-colors ${
              showFormatPanel
                ? 'border-[#4a7cff] bg-[#4a7cff]/15 text-[#4a7cff]'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10'
            }`}
            title="Toggle Format / Page Panel"
          >
            <PanelRight className="w-4 h-4" />
          </button>

          <div className="relative" ref={moreMenuRef}>
            <button
              type="button"
              onClick={() => setShowMoreMenu((v) => !v)}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
              title="View Options & Export"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
            {showMoreMenu && (
              <div className="absolute right-0 mt-1.5 w-48 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#25272b] shadow-xl p-1.5 z-40 text-xs space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowMinimap((v) => !v);
                    setShowMoreMenu(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  <span className="flex items-center gap-2">
                    <MapIcon className="w-3.5 h-3.5" /> Outline Minimap
                  </span>
                  <span className="text-[10px] text-blue-500">{showMinimap ? 'On' : 'Off'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGridEnabled((v) => !v);
                    setShowMoreMenu(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  <span>Show Grid</span>
                  <span className="text-[10px] text-blue-500">{gridEnabled ? 'On' : 'Off'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPageView((v) => !v);
                    setShowMoreMenu(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  <span>Page View</span>
                  <span className="text-[10px] text-blue-500">{pageView ? 'On' : 'Off'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShapesPaneOffset({ x: 0, y: 0 });
                    setFormatPaneOffset({ x: 0, y: 0 });
                    setMinimapOffset({ x: 0, y: 0 });
                    setShowMoreMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  Reset Pane Positions
                </button>
                <div className="my-1 border-t border-slate-200 dark:border-white/10" />
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    setShowExportModal(true);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 font-medium"
                >
                  Export…
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    exportDrawioXml();
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  Export .drawio
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    exportSvg();
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  Export .svg
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    exportPng();
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  Export .png
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Canvas Stage with Floating Draw.io Panels */}
      <div
        ref={stageRef}
        className="flex-1 min-h-0 relative overflow-hidden bg-slate-200/80 dark:bg-[#121315]"
      >
        {/* Graph Container Surface (with optional Page View paper bounds & background image) */}
        <div className="absolute inset-0 flex justify-center overflow-hidden">
          <div
            style={
              effectivePaperDims
                ? { maxWidth: `${effectivePaperDims.width}px` }
                : undefined
            }
            className={`relative w-full h-full transition-all ${
              pageView && effectivePaperDims
                ? 'mx-auto shadow-2xl border-x border-slate-300/80 dark:border-white/10'
                : ''
            }`}
          >
            {bgImageUrl && (
              <div
                className="pointer-events-none absolute inset-0 bg-center bg-no-repeat bg-contain opacity-40"
                style={{ backgroundImage: `url("${bgImageUrl}")` }}
              />
            )}
            <div
              ref={containerRef}
              data-allow-zoom="true"
              tabIndex={0}
              style={canvasSurfaceStyle}
              className={`w-full h-full overflow-hidden outline-none ${
                gridEnabled ? 'drawio-paper-grid' : 'bg-white dark:bg-[#18191b]'
              } ${
                isPanDragging
                  ? 'cursor-grabbing'
                  : !isEditing || activeTool === 'pan'
                  ? 'cursor-grab'
                  : 'cursor-default'
              }`}
            />
          </div>
        </div>

        {/* Live Drop-Zone Outline Preview when dragging from Shapes palette */}
        {shapeDragState && shapeDragState.overCanvas && (
          <div
            style={{
              left: `${shapeDragState.dropLeft}px`,
              top: `${shapeDragState.dropTop}px`,
              width: `${Math.max(24, shapeDragState.dropWidth)}px`,
              height: `${Math.max(16, shapeDragState.dropHeight)}px`,
            }}
            className="pointer-events-none fixed-inside absolute z-20 rounded-md border-2 border-dashed border-[#4a7cff] bg-[#4a7cff]/15 flex items-center justify-center"
          >
            <span className="text-[10px] font-medium text-[#4a7cff] bg-white/85 dark:bg-slate-900/85 px-1.5 py-0.5 rounded shadow-sm truncate max-w-full">
              {shapeDragState.template.label}
            </span>
          </div>
        )}

        {/* Cursor Ghost Card while dragging a shape */}
        {shapeDragState && (
          <div
            style={{
              left: `${shapeDragState.clientX + 12}px`,
              top: `${shapeDragState.clientY + 12}px`,
            }}
            className="pointer-events-none fixed z-50 flex items-center gap-2 rounded-xl border border-[#4a7cff]/60 bg-white/95 dark:bg-[#222428]/95 px-2.5 py-1.5 shadow-xl text-xs"
          >
            <span className="text-[#4a7cff]">{shapeDragState.template.glyph}</span>
            <span className="font-medium">{shapeDragState.template.label}</span>
          </div>
        )}

        {/* Empty Canvas Prompt */}
        {cellStats.vertices === 0 && cellStats.edges === 0 && !isEditing && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center z-10">
            <div className="pointer-events-auto max-w-xs rounded-2xl border border-slate-200 dark:border-white/10 bg-white/92 dark:bg-[#222428]/92 backdrop-blur-md px-5 py-4 shadow-lg">
              <p className="text-sm font-semibold">Empty Diagram Page</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Drag anywhere to pan the preview, or switch to Edit mode to add shapes.
              </p>
              {onRequestEdit && (
                <button
                  type="button"
                  onClick={onRequestEdit}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#4a7cff] hover:bg-[#3a6bf0] text-white px-3.5 py-1.5 text-xs font-medium transition-colors"
                >
                  <PenLine className="w-3.5 h-3.5" />
                  <span>Edit Diagram</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* FLOATING LEFT PANEL: Shapes (draggable by title bar, matches app.diagrams.net left panel) */}
        {isEditing && showShapesPanel && (
          <aside
            style={{
              transform: `translate(${shapesPaneOffset.x}px, ${shapesPaneOffset.y}px)`,
            }}
            className="absolute top-3 left-3 bottom-16 w-60 max-w-[82vw] z-20 rounded-2xl border border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#222428]/95 backdrop-blur-md shadow-2xl flex flex-col overflow-hidden"
          >
            <div
              onPointerDown={(e) => startPaneDrag(e, shapesPaneOffset, setShapesPaneOffset)}
              onDoubleClick={() => setShapesPaneOffset({ x: 0, y: 0 })}
              className="px-3.5 py-2.5 flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 cursor-move"
              title="Drag header to move pane (double-click to reset)"
            >
              <div className="flex items-center gap-1.5">
                <Move className="w-3 h-3 text-slate-400" />
                <span className="text-sm font-semibold">Shapes</span>
              </div>
              <div className="flex items-center gap-0.5">
                {(shapesPaneOffset.x !== 0 || shapesPaneOffset.y !== 0) && (
                  <button
                    type="button"
                    onClick={() => setShapesPaneOffset({ x: 0, y: 0 })}
                    className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white"
                    title="Reset pane position"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowShapesPanel(false)}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  title="Hide Shapes"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="px-3 pt-2.5 pb-2">
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1a1c1f] px-2.5 py-1.5">
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={shapeQuery}
                  onChange={(e) => setShapeQuery(e.target.value)}
                  placeholder="Search shapes"
                  className="w-full bg-transparent text-xs focus:outline-none placeholder:text-slate-400"
                />
                {shapeQuery && (
                  <button
                    type="button"
                    onClick={() => setShapeQuery('')}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-white text-xs"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-3 space-y-2.5">
              {/* Recent */}
              {!shapeQuery && (
                <div>
                  <button
                    type="button"
                    onClick={() => setOpenSections((s) => ({ ...s, recent: !s.recent }))}
                    className="w-full flex items-center justify-between py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    <span>Recent</span>
                    {openSections.recent ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>
                  {openSections.recent && (
                    recentTemplates.length === 0 ? (
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 py-1 px-0.5">
                        No entries yet
                      </p>
                    ) : (
                      <div className="grid grid-cols-4 gap-1 pt-1">
                        {recentTemplates.map((tpl) => (
                          <button
                            key={`recent-${tpl.id}`}
                            type="button"
                            onPointerDown={(e) => startPalettePointerGesture(e, tpl)}
                            className="h-9 rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-grab active:cursor-grabbing"
                            title={`${tpl.label} — click or drag`}
                          >
                            {tpl.glyph}
                          </button>
                        ))}
                      </div>
                    )
                  )}
                </div>
              )}

              {/* Scratchpad */}
              {!shapeQuery && (
                <div>
                  <button
                    type="button"
                    onClick={() => setOpenSections((s) => ({ ...s, scratchpad: !s.scratchpad }))}
                    className="w-full flex items-center justify-between py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    <span>Scratchpad</span>
                    {openSections.scratchpad ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>
                  {openSections.scratchpad && (
                    <div className="pt-1 space-y-1.5">
                      {scratchpadShapes.length > 0 && (
                        <div className="grid grid-cols-4 gap-1">
                          {scratchpadShapes.map((sp) => {
                            const spTpl: ShapeTemplate = {
                              id: sp.id,
                              label: sp.label,
                              category: 'general',
                              defaultText: sp.label,
                              width: sp.width,
                              height: sp.height,
                              style: sp.style,
                              glyph: gSvg(<rect x="6" y="7" width="24" height="14" rx="2" />),
                            };
                            return (
                              <button
                                key={sp.id}
                                type="button"
                                onPointerDown={(e) => startPalettePointerGesture(e, spTpl)}
                                className="h-9 rounded-lg border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-[10px] px-1 truncate hover:bg-slate-100 dark:hover:bg-white/10 cursor-grab active:cursor-grabbing"
                                title={`Click or drag "${sp.label}"`}
                              >
                                {sp.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={handleSaveToScratchpad}
                        disabled={!inspector?.hasVertex}
                        className="w-full rounded-lg border border-dashed border-slate-300 dark:border-white/20 py-1.5 px-2 text-[11px] text-slate-400 dark:text-slate-400 hover:border-blue-400 hover:text-blue-500 disabled:opacity-60 transition-colors"
                        title={
                          inspector?.hasVertex
                            ? 'Click to save selected shape to Scratchpad'
                            : 'Select a shape on the canvas to add it here'
                        }
                      >
                        {inspector?.hasVertex ? '+ Save selected shape' : 'Select shape to save'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* General Stencil Grid */}
              <div>
                <button
                  type="button"
                  onClick={() => setOpenSections((s) => ({ ...s, general: !s.general }))}
                  className="w-full flex items-center justify-between py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  <span>General</span>
                  {openSections.general ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                </button>
                {(openSections.general || Boolean(shapeQuery)) && (
                  <div className="grid grid-cols-4 gap-1 pt-1">
                    {generalShapes.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onPointerDown={(e) => startPalettePointerGesture(e, tpl)}
                        className="h-9 rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-grab active:cursor-grabbing"
                        title={`${tpl.label} — click or drag onto canvas`}
                      >
                        {tpl.glyph}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Enabled Additional Libraries (Misc, Advanced, Flowchart, Cloud & Network, UML & ER) */}
              {(
                [
                  { id: 'misc', label: 'Misc', list: miscShapes },
                  { id: 'advanced', label: 'Advanced', list: advancedShapes },
                  { id: 'flowchart', label: 'Flowchart', list: flowchartShapes },
                  { id: 'cloud', label: 'Cloud & Network', list: cloudShapes },
                  { id: 'uml', label: 'UML & ER', list: umlShapes },
                ] as const
              )
                .filter((sec) => enabledLibraries[sec.id] || Boolean(shapeQuery))
                .map((sec) => {
                  if (sec.list.length === 0) return null;
                  const isOpen = Boolean(openSections[sec.id]) || Boolean(shapeQuery);
                  return (
                    <div key={sec.id} className="border-t border-slate-200/70 dark:border-white/10 pt-1.5">
                      <button
                        type="button"
                        onClick={() => setOpenSections((s) => ({ ...s, [sec.id]: !s[sec.id] }))}
                        className="w-full flex items-center justify-between py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                      >
                        <span>{sec.label}</span>
                        {isOpen ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {isOpen && (
                        <div className="grid grid-cols-4 gap-1 pt-1">
                          {sec.list.map((tpl) => (
                            <button
                              key={tpl.id}
                              type="button"
                              onPointerDown={(e) => startPalettePointerGesture(e, tpl)}
                              className="h-9 rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-grab active:cursor-grabbing"
                              title={`${tpl.label} — click or drag onto canvas`}
                            >
                              {tpl.glyph}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}

              {/* User Custom Libraries */}
              {customLibraries
                .filter((lib) => lib.enabled)
                .map((lib) => {
                  const isOpen = Boolean(openSections[lib.id]) || Boolean(shapeQuery);
                  const visibleItems = shapeQuery
                    ? lib.items.filter((it) =>
                        it.label.toLowerCase().includes(shapeQuery.trim().toLowerCase())
                      )
                    : lib.items;
                  return (
                    <div key={lib.id} className="border-t border-slate-200/70 dark:border-white/10 pt-1.5">
                      <button
                        type="button"
                        onClick={() => setOpenSections((s) => ({ ...s, [lib.id]: !s[lib.id] }))}
                        className="w-full flex items-center justify-between py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                      >
                        <span className="truncate">{lib.name}</span>
                        {isOpen ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {isOpen && (
                        <div className="space-y-1 pt-1">
                          {visibleItems.length > 0 && (
                            <div className="grid grid-cols-3 gap-1">
                              {visibleItems.map((item) => {
                                const tpl: ShapeTemplate = {
                                  id: item.id,
                                  label: item.label,
                                  category: 'custom',
                                  defaultText: item.value || item.label,
                                  width: item.width,
                                  height: item.height,
                                  style: item.style,
                                  glyph: <Square className="w-5 h-5" />,
                                };
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onPointerDown={(e) => startPalettePointerGesture(e, tpl)}
                                    className="h-10 rounded-lg border border-slate-200/70 dark:border-white/10 px-1 flex flex-col items-center justify-center text-[9px] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-grab active:cursor-grabbing truncate"
                                    title={`${item.label} — click or drag onto canvas`}
                                  >
                                    <span className="truncate w-full text-center">{item.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                          {inspector?.hasVertex && (
                            <button
                              type="button"
                              onClick={() => {
                                const graph = graphRef.current;
                                const cell = graph?.getSelectionCell();
                                if (!graph || !cell || !cell.isVertex()) return;
                                const geo = cell.getGeometry();
                                const newItem = {
                                  id: `ci-${Date.now()}`,
                                  label: graph.convertValueToString(cell) || 'Custom',
                                  width: geo?.width || 120,
                                  height: geo?.height || 60,
                                  value: graph.convertValueToString(cell) || '',
                                  style: { ...cell.getClonedStyle() },
                                };
                                setCustomLibraries((prev) =>
                                  prev.map((l) =>
                                    l.id === lib.id ? { ...l, items: [...l.items, newItem] } : l
                                  )
                                );
                                showNotice(`Saved shape to "${lib.name}"`);
                              }}
                              className="w-full py-1 rounded-md border border-dashed border-[#4a7cff]/50 text-[#4a7cff] text-[10px] hover:bg-[#4a7cff]/10"
                            >
                              + Save selected shape
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>

            {/* Bottom "More shapes >" button opens full Shape Libraries manager */}
            <div className="p-2.5 border-t border-slate-200/70 dark:border-white/10">
              <button
                type="button"
                onClick={() => setShowLibrariesModal(true)}
                className="w-full flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#2a2d32] hover:bg-slate-100 dark:hover:bg-white/10 px-3 py-2 text-xs font-medium"
              >
                <span className="flex items-center gap-2">
                  <Library className="w-3.5 h-3.5 text-[#4a7cff]" />
                  <span>More shapes</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              </button>
            </div>
          </aside>
        )}

        {/* FLOATING RIGHT PANEL: Page / Format Inspector (draggable, matches app.diagrams.net right bar) */}
        {showFormatPanel && (
          <aside
            style={{
              transform: `translate(${formatPaneOffset.x}px, ${formatPaneOffset.y}px)`,
            }}
            className="absolute top-3 right-3 bottom-16 w-[288px] max-w-[88vw] z-20 rounded-2xl border border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#222428]/95 backdrop-blur-md shadow-2xl flex flex-col"
          >
            {/* Draggable Inspector Header with Page Selector (overflow-visible so menu never clips) */}
            <div
              onPointerDown={(e) => startPaneDrag(e, formatPaneOffset, setFormatPaneOffset)}
              onDoubleClick={() => setFormatPaneOffset({ x: 0, y: 0 })}
              className="relative z-30 px-3.5 py-2.5 flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 cursor-move rounded-t-2xl"
              title="Drag header to move pane (double-click to reset)"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Move className="w-3 h-3 text-slate-400 shrink-0" />
                {!inspector ? (
                  <div className="relative" ref={rightPageMenuRef}>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowRightPageMenu((v) => !v);
                      }}
                      className="inline-flex items-center gap-1 text-sm font-semibold hover:text-[#4a7cff] truncate max-w-[118px]"
                    >
                      <span className="truncate">{activePage.name || `Page-${activePageIndex + 1}`}</span>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </button>
                    {showRightPageMenu && (
                      <div className="absolute left-0 top-full mt-2 w-52 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#25272b] shadow-2xl p-1.5 z-50 text-xs space-y-0.5">
                        {pages.map((p, idx) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => switchToPage(idx)}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left ${
                              idx === activePageIndex
                                ? 'bg-[#4a7cff]/15 text-[#4a7cff] font-medium'
                                : 'hover:bg-slate-100 dark:hover:bg-white/10'
                            }`}
                          >
                            <span className="truncate">{p.name || `Page-${idx + 1}`}</span>
                            {idx === activePageIndex && <Check className="w-3 h-3" />}
                          </button>
                        ))}
                        {isEditing && (
                          <div className="pt-1 mt-1 border-t border-slate-200 dark:border-white/10 space-y-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setShowRightPageMenu(false);
                                addNewPage();
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
                            >
                              + Insert Page
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowRightPageMenu(false);
                                duplicateActivePage();
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
                            >
                              Duplicate Page
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="text-sm font-semibold truncate">
                    {inspector.count > 1 ? 'Selection' : inspector.hasEdge && !inspector.hasVertex ? 'Connector' : 'Shape'}
                  </span>
                )}
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-blue-500/15 text-[#4a7cff] whitespace-nowrap">
                  {inspector ? `${inspector.count} selected` : 'Nothing selected'}
                </span>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                {(formatPaneOffset.x !== 0 || formatPaneOffset.y !== 0) && (
                  <button
                    type="button"
                    onClick={() => setFormatPaneOffset({ x: 0, y: 0 })}
                    className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white"
                    title="Reset pane position"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowFormatPanel(false)}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  title="Hide Panel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Segmented Tab Switcher */}
            <div className="px-3 pt-2.5 pb-1">
              {!inspector ? (
                <div className="grid grid-cols-2 rounded-lg bg-slate-100 dark:bg-[#1a1c1f] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setFormatEmptyTab('page')}
                    className={`py-1.5 rounded-md font-medium transition-colors ${
                      formatEmptyTab === 'page'
                        ? 'bg-white dark:bg-[#2c2f34] shadow-sm text-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Page
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormatEmptyTab('diagram')}
                    className={`py-1.5 rounded-md font-medium transition-colors ${
                      formatEmptyTab === 'diagram'
                        ? 'bg-white dark:bg-[#2c2f34] shadow-sm text-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Diagram
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-3 rounded-lg bg-slate-100 dark:bg-[#1a1c1f] p-0.5 text-xs">
                  {(['style', 'text', 'arrange'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setFormatSelectionTab(tab)}
                      className={`py-1.5 rounded-md font-medium capitalize transition-colors ${
                        formatSelectionTab === tab
                          ? 'bg-white dark:bg-[#2c2f34] shadow-sm text-slate-900 dark:text-white'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Inspector Body */}
            <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2.5 space-y-4 text-xs">
              {/* PAGE TAB */}
              {!inspector && formatEmptyTab === 'page' && (
                <>
                  {/* Style group */}
                  <div className="space-y-3">
                    <p className="text-[11px] font-medium text-slate-400">Style</p>

                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-medium">Automatic default style</p>
                        <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
                          New shapes get soft colors by kind
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={autoDefaultStyle}
                        onClick={() => setAutoDefaultStyle((v) => !v)}
                        className={`w-9 h-5 rounded-full transition-colors p-0.5 shrink-0 ${
                          autoDefaultStyle ? 'bg-[#4a7cff]' : 'bg-slate-300 dark:bg-white/20'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                            autoDefaultStyle ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium">Background</span>
                      <div className="flex items-center gap-2">
                        {customBgEnabled && (
                          <input
                            type="color"
                            value={customBgColor}
                            onChange={(e) => setCustomBgColor(e.target.value)}
                            className="w-6 h-5 rounded border border-slate-300 dark:border-white/15 bg-transparent cursor-pointer"
                          />
                        )}
                        <button
                          type="button"
                          role="switch"
                          aria-checked={customBgEnabled}
                          onClick={() => setCustomBgEnabled((v) => !v)}
                          className={`w-9 h-5 rounded-full transition-colors p-0.5 shrink-0 ${
                            customBgEnabled ? 'bg-[#4a7cff]' : 'bg-slate-300 dark:bg-white/20'
                          }`}
                        >
                          <span
                            className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                              customBgEnabled ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Background Image row matching app.diagrams.net */}
                    <div className="relative space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium">Image</span>
                        <div className="flex items-center gap-1.5">
                          <div
                            className="w-6 h-5 rounded border border-slate-300 dark:border-white/15 overflow-hidden flex items-center justify-center bg-slate-100 dark:bg-[#1a1c1f]"
                            title={bgImageUrl ? 'Background image set' : 'No background image'}
                          >
                            {bgImageUrl ? (
                              <img src={bgImageUrl} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <span className="w-5 h-[1.5px] bg-red-400/70 -rotate-45 block" />
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowBgImagePopover((v) => !v)}
                            className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-[#2a2d32] hover:bg-slate-200/80 dark:hover:bg-white/10 text-[11px] font-medium"
                          >
                            Choose…
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setBgImageUrl('');
                              setBgImageInput('');
                              setShowBgImagePopover(false);
                            }}
                            disabled={!bgImageUrl}
                            className="p-1 rounded-md text-slate-400 hover:text-red-500 disabled:opacity-30"
                            title="Clear background image"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      {showBgImagePopover && (
                        <div className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a1c1f] p-2.5 space-y-2">
                          <input
                            type="url"
                            value={bgImageInput}
                            onChange={(e) => setBgImageInput(e.target.value)}
                            placeholder="Paste image URL…"
                            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#25272b] px-2 py-1 text-[11px] focus:outline-none focus:border-[#4a7cff]"
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setBgImageUrl(bgImageInput.trim());
                                setShowBgImagePopover(false);
                              }}
                              className="flex-1 rounded-md bg-[#4a7cff] text-white py-1 text-[11px] font-medium"
                            >
                              Apply URL
                            </button>
                            <button
                              type="button"
                              onClick={() => bgImageInputRef.current?.click()}
                              className="flex-1 rounded-md border border-slate-200 dark:border-white/15 py-1 text-[11px]"
                            >
                              Upload…
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* View group */}
                  <div className="space-y-3 border-t border-slate-200/70 dark:border-white/10 pt-3">
                    <p className="text-[11px] font-medium text-slate-400">View</p>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium">Grid</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={gridColor || (darkMode ? '#475569' : '#94a3b8')}
                          onChange={(e) => setGridColor(e.target.value)}
                          className="w-6 h-6 rounded border border-slate-300 dark:border-white/15 bg-transparent cursor-pointer"
                          title="Grid line color"
                        />
                        <select
                          value={gridSize}
                          onChange={(e) => setGridSize(Number(e.target.value))}
                          className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#2a2d32] px-2 py-1 text-[11px] font-mono"
                        >
                          <option value={5}>5 pt</option>
                          <option value={10}>10 pt</option>
                          <option value={15}>15 pt</option>
                          <option value={20}>20 pt</option>
                          <option value={25}>25 pt</option>
                          <option value={40}>40 pt</option>
                        </select>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={gridEnabled}
                          onClick={() => setGridEnabled((v) => !v)}
                          className={`w-9 h-5 rounded-full transition-colors p-0.5 shrink-0 ${
                            gridEnabled ? 'bg-[#4a7cff]' : 'bg-slate-300 dark:bg-white/20'
                          }`}
                        >
                          <span
                            className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                              gridEnabled ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium">Page view</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={pageView}
                        onClick={() => setPageView((v) => !v)}
                        className={`w-9 h-5 rounded-full transition-colors p-0.5 shrink-0 ${
                          pageView ? 'bg-[#4a7cff]' : 'bg-slate-300 dark:bg-white/20'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                            pageView ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium">Page scale</span>
                      <select
                        value={zoomPct}
                        onChange={(e) => {
                          const s = Number(e.target.value) / 100;
                          graphRef.current?.zoomTo(s);
                        }}
                        className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#2a2d32] px-2 py-1 text-[11px] font-mono"
                      >
                        {[50, 75, 100, 125, 150, 200].map((pct) => (
                          <option key={pct} value={pct}>
                            {pct}%
                          </option>
                        ))}
                        {![50, 75, 100, 125, 150, 200].includes(zoomPct) && (
                          <option value={zoomPct}>{zoomPct}%</option>
                        )}
                      </select>
                    </div>
                  </div>

                  {/* Options group */}
                  <div className="space-y-2.5 border-t border-slate-200/70 dark:border-white/10 pt-3">
                    <p className="text-[11px] font-medium text-slate-400">Options</p>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium">Connection arrows</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={connectionArrows}
                        onClick={() => setConnectionArrows((v) => !v)}
                        className={`w-9 h-5 rounded-full transition-colors p-0.5 shrink-0 ${
                          connectionArrows ? 'bg-[#4a7cff]' : 'bg-slate-300 dark:bg-white/20'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                            connectionArrows ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium">Connection points</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={connectionPoints}
                        onClick={() => setConnectionPoints((v) => !v)}
                        className={`w-9 h-5 rounded-full transition-colors p-0.5 shrink-0 ${
                          connectionPoints ? 'bg-[#4a7cff]' : 'bg-slate-300 dark:bg-white/20'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                            connectionPoints ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium">Guides</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={guidesEnabled}
                        onClick={() => setGuidesEnabled((v) => !v)}
                        className={`w-9 h-5 rounded-full transition-colors p-0.5 shrink-0 ${
                          guidesEnabled ? 'bg-[#4a7cff]' : 'bg-slate-300 dark:bg-white/20'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                            guidesEnabled ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium">Snap to grid</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={snapToGrid}
                        onClick={() => setSnapToGrid((v) => !v)}
                        className={`w-9 h-5 rounded-full transition-colors p-0.5 shrink-0 ${
                          snapToGrid ? 'bg-[#4a7cff]' : 'bg-slate-300 dark:bg-white/20'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                            snapToGrid ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium">Shadow on new shapes</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={defaultShadow}
                        onClick={() => setDefaultShadow((v) => !v)}
                        className={`w-9 h-5 rounded-full transition-colors p-0.5 shrink-0 ${
                          defaultShadow ? 'bg-[#4a7cff]' : 'bg-slate-300 dark:bg-white/20'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                            defaultShadow ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium">Mathematical typesetting</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={mathTypesetting}
                        onClick={() => setMathTypesetting((v) => !v)}
                        className={`w-9 h-5 rounded-full transition-colors p-0.5 shrink-0 ${
                          mathTypesetting ? 'bg-[#4a7cff]' : 'bg-slate-300 dark:bg-white/20'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                            mathTypesetting ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Paper Size group */}
                  <div className="space-y-2.5 border-t border-slate-200/70 dark:border-white/10 pt-3">
                    <p className="text-[11px] font-medium text-slate-400">Paper Size</p>
                    <select
                      value={paperPreset}
                      onChange={(e) => {
                        const next = e.target.value;
                        setPaperPreset(next);
                        const found = PAPER_PRESETS.find((p) => p.id === next);
                        if (found && found.width > 0) {
                          setCustomPaperWidth(found.width);
                          setCustomPaperHeight(found.height);
                        }
                      }}
                      className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#2a2d32] px-2.5 py-1.5 text-xs"
                    >
                      {PAPER_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                      <option value="custom">Custom Dimensions</option>
                    </select>

                    {paperPreset !== 'infinite' && (
                      <>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(['portrait', 'landscape'] as const).map((orient) => (
                            <button
                              key={orient}
                              type="button"
                              onClick={() => setPaperOrientation(orient)}
                              className={`py-1 rounded-md border text-[11px] capitalize ${
                                paperOrientation === orient
                                  ? 'border-[#4a7cff] bg-[#4a7cff]/15 text-[#4a7cff] font-medium'
                                  : 'border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-300'
                              }`}
                            >
                              {orient}
                            </button>
                          ))}
                        </div>
                        {paperPreset === 'custom' && (
                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              type="number"
                              min={400}
                              max={4000}
                              value={customPaperWidth}
                              onChange={(e) => setCustomPaperWidth(Number(e.target.value) || 1200)}
                              className="rounded-lg border border-slate-200 dark:border-white/10 bg-transparent px-2 py-1 text-[11px] font-mono"
                              placeholder="Width"
                            />
                            <input
                              type="number"
                              min={400}
                              max={4000}
                              value={customPaperHeight}
                              onChange={(e) => setCustomPaperHeight(Number(e.target.value) || 900)}
                              className="rounded-lg border border-slate-200 dark:border-white/10 bg-transparent px-2 py-1 text-[11px] font-mono"
                              placeholder="Height"
                            />
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setFormatEmptyTab('diagram')}
                    className="w-full flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#2a2d32] hover:bg-slate-100 dark:hover:bg-white/10 p-2.5 text-left"
                  >
                    <div className="flex items-center gap-2.5">
                      <SlidersHorizontal className="w-4 h-4 text-slate-400 shrink-0" />
                      <div>
                        <p className="text-xs font-medium">More options</p>
                        <p className="text-[10px] text-slate-400">Auto-layout, theme, pages, export</p>
                      </div>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                </>
              )}

              {/* DIAGRAM TAB */}
              {!inspector && formatEmptyTab === 'diagram' && (
                <div className="space-y-4">
                  {isEditing && (
                    <>
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-medium text-slate-400">Auto-Layout &amp; Arrange</p>
                        <div className="grid grid-cols-1 gap-1.5">
                          <button
                            type="button"
                            onClick={() => applyAutoLayout('hierarchical-tb')}
                            className="w-full text-left px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10"
                          >
                            Hierarchical (Top → Down)
                          </button>
                          <button
                            type="button"
                            onClick={() => applyAutoLayout('hierarchical-lr')}
                            className="w-full text-left px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10"
                          >
                            Hierarchical (Left → Right)
                          </button>
                          <button
                            type="button"
                            onClick={() => applyAutoLayout('tree')}
                            className="w-full text-left px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10"
                          >
                            Compact Tree
                          </button>
                          <button
                            type="button"
                            onClick={() => applyAutoLayout('circle')}
                            className="w-full text-left px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10"
                          >
                            Circle Layout
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={snapAllVerticesToGrid}
                            className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-center"
                          >
                            Snap All to Grid
                          </button>
                          <button
                            type="button"
                            onClick={fitToScreen}
                            className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-center"
                          >
                            Fit to Screen
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2 border-t border-slate-200/70 dark:border-white/10 pt-3">
                        <p className="text-[11px] font-medium text-slate-400">Apply Palette to All Shapes</p>
                        <div className="grid grid-cols-4 gap-1.5">
                          {DRAWIO_PALETTE_SWATCHES.map((swatch) => (
                            <button
                              key={`all-${swatch.name}`}
                              type="button"
                              onClick={() => applyThemePaletteToAll(swatch)}
                              style={{ backgroundColor: swatch.fill, borderColor: swatch.stroke }}
                              className="h-6 rounded-md border-2 hover:scale-105 transition-transform"
                              title={`Apply ${swatch.name} theme to all shapes`}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2 border-t border-slate-200/70 dark:border-white/10 pt-3">
                        <p className="text-[11px] font-medium text-slate-400">Pages</p>
                        <input
                          type="text"
                          value={activePage.name}
                          onChange={(e) => renameActivePage(e.target.value)}
                          onBlur={finalizeActivePageName}
                          placeholder={`Page-${activePageIndex + 1}`}
                          className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-transparent px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#4a7cff]"
                        />
                        <div className="grid grid-cols-3 gap-1">
                          <button
                            type="button"
                            onClick={addNewPage}
                            className="py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-[11px]"
                          >
                            + Add
                          </button>
                          <button
                            type="button"
                            onClick={duplicateActivePage}
                            className="py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-[11px]"
                          >
                            Duplicate
                          </button>
                          <button
                            type="button"
                            onClick={deleteActivePage}
                            disabled={pages.length <= 1}
                            className="py-1.5 rounded-lg border border-red-200 dark:border-red-500/30 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 text-[11px] disabled:opacity-40"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </>
                  )}

                  <div className="space-y-2.5 border-t border-slate-200/70 dark:border-white/10 pt-3">
                    <p className="text-[11px] font-medium text-slate-400">Navigation &amp; Rules</p>
                    <div className="flex items-center justify-between">
                      <span>Outline Minimap</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={showMinimap}
                        onClick={() => setShowMinimap((v) => !v)}
                        className={`w-9 h-5 rounded-full transition-colors p-0.5 shrink-0 ${
                          showMinimap ? 'bg-[#4a7cff]' : 'bg-slate-300 dark:bg-white/20'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                            showMinimap ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Allow dangling edges</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={allowDanglingEdges}
                        onClick={() => setAllowDanglingEdges((v) => !v)}
                        className={`w-9 h-5 rounded-full transition-colors p-0.5 shrink-0 ${
                          allowDanglingEdges ? 'bg-[#4a7cff]' : 'bg-slate-300 dark:bg-white/20'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                            allowDanglingEdges ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => graphRef.current?.getView().scaleAndTranslate(1, 0, 0)}
                      className="w-full py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-center"
                    >
                      Reset Viewport Pan &amp; Zoom
                    </button>
                  </div>

                  <div className="space-y-2 border-t border-slate-200/70 dark:border-white/10 pt-3">
                    <p className="text-[11px] font-medium text-slate-400">Import &amp; Export</p>
                    {isEditing && (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-center font-medium"
                      >
                        Import .drawio / XML
                      </button>
                    )}
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => exportDrawioXml()}
                        className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-center font-medium"
                      >
                        .drawio
                      </button>
                      <button
                        type="button"
                        onClick={() => exportSvg()}
                        className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-center font-medium"
                      >
                        .svg
                      </button>
                      <button
                        type="button"
                        onClick={() => exportPng()}
                        className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-center font-medium"
                      >
                        .png
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-50 dark:bg-[#1a1c1f] border border-slate-200/70 dark:border-white/10 p-2.5 grid grid-cols-3 gap-2 text-center">
                    <div>
                      <p className="text-[10px] text-slate-400">Shapes</p>
                      <p className="font-mono font-semibold">{cellStats.vertices}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400">Edges</p>
                      <p className="font-mono font-semibold">{cellStats.edges}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400">Pages</p>
                      <p className="font-mono font-semibold">{pages.length}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Selection: STYLE tab */}
              {inspector && formatSelectionTab === 'style' && (
                <div className="space-y-3.5">
                  {inspector.hasVertex && (
                    <>
                      <div>
                        <p className="text-[11px] font-medium text-slate-400 mb-1.5">Theme Palette</p>
                        <div className="grid grid-cols-4 gap-1.5">
                          {DRAWIO_PALETTE_SWATCHES.map((swatch) => (
                            <button
                              key={swatch.name}
                              type="button"
                              onClick={() =>
                                applyStyleUpdates({
                                  fillColor: swatch.fill,
                                  strokeColor: swatch.stroke,
                                  fontColor: swatch.font,
                                  gradientColor: 'none',
                                })
                              }
                              style={{ backgroundColor: swatch.fill, borderColor: swatch.stroke }}
                              className="h-7 rounded-md border-2 hover:scale-105 transition-transform"
                              title={swatch.name}
                            />
                          ))}
                        </div>
                      </div>

                      {/* Fill + Gradient */}
                      <div className="space-y-2 border-t border-slate-200/70 dark:border-white/10 pt-2.5">
                        <div className="flex items-center justify-between">
                          <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                            <input
                              type="checkbox"
                              checked={inspector.fillColor !== 'none'}
                              onChange={(e) =>
                                applyStyleUpdates({ fillColor: e.target.checked ? '#eff6ff' : 'none' })
                              }
                              className="rounded border-slate-300"
                            />
                            <span>Fill</span>
                          </label>
                          {inspector.fillColor !== 'none' && (
                            <input
                              type="color"
                              value={inspector.fillColor.startsWith('#') ? inspector.fillColor : '#eff6ff'}
                              onChange={(e) => applyStyleUpdates({ fillColor: e.target.value })}
                              className="w-10 h-6 rounded border border-slate-200 dark:border-white/15 bg-transparent cursor-pointer"
                            />
                          )}
                        </div>

                        {inspector.fillColor !== 'none' && (
                          <div className="flex items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                              <input
                                type="checkbox"
                                checked={inspector.gradientColor !== 'none'}
                                onChange={(e) =>
                                  applyStyleUpdates({
                                    gradientColor: e.target.checked ? '#dbeafe' : 'none',
                                  })
                                }
                                className="rounded border-slate-300"
                              />
                              <span>Gradient</span>
                            </label>
                            {inspector.gradientColor !== 'none' && (
                              <div className="flex items-center gap-1">
                                <select
                                  value={inspector.gradientDirection}
                                  onChange={(e) => applyStyleUpdates({ gradientDirection: e.target.value })}
                                  className="rounded border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#2a2d32] px-1.5 py-0.5 text-[10px]"
                                >
                                  <option value="south">↓ South</option>
                                  <option value="north">↑ North</option>
                                  <option value="east">→ East</option>
                                  <option value="west">← West</option>
                                </select>
                                <input
                                  type="color"
                                  value={
                                    inspector.gradientColor.startsWith('#')
                                      ? inspector.gradientColor
                                      : '#dbeafe'
                                  }
                                  onChange={(e) => applyStyleUpdates({ gradientColor: e.target.value })}
                                  className="w-7 h-6 rounded border border-slate-200 dark:border-white/15 bg-transparent cursor-pointer"
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Line + Stroke Pattern */}
                      <div className="space-y-2 border-t border-slate-200/70 dark:border-white/10 pt-2.5">
                        <div className="flex items-center justify-between">
                          <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                            <input
                              type="checkbox"
                              checked={inspector.strokeColor !== 'none'}
                              onChange={(e) =>
                                applyStyleUpdates({ strokeColor: e.target.checked ? '#3b82f6' : 'none' })
                              }
                              className="rounded border-slate-300"
                            />
                            <span>Line</span>
                          </label>
                          {inspector.strokeColor !== 'none' && (
                            <input
                              type="color"
                              value={inspector.strokeColor.startsWith('#') ? inspector.strokeColor : '#3b82f6'}
                              onChange={(e) => applyStyleUpdates({ strokeColor: e.target.value })}
                              className="w-10 h-6 rounded border border-slate-200 dark:border-white/15 bg-transparent cursor-pointer"
                            />
                          )}
                        </div>

                        {inspector.strokeColor !== 'none' && (
                          <div className="grid grid-cols-3 gap-1">
                            {(
                              [
                                { id: 'solid', label: 'Solid', updates: { dashed: false, dashPattern: undefined } },
                                { id: 'dashed', label: 'Dashed', updates: { dashed: true, dashPattern: '8 6' } },
                                { id: 'dotted', label: 'Dotted', updates: { dashed: true, dashPattern: '2 4' } },
                              ] as const
                            ).map((pat) => (
                              <button
                                key={pat.id}
                                type="button"
                                onClick={() => applyStyleUpdates(pat.updates)}
                                className={`py-1 rounded-md border text-[11px] ${
                                  inspector.strokePattern === pat.id
                                    ? 'border-[#4a7cff] bg-[#4a7cff]/15 text-[#4a7cff]'
                                    : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {pat.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Geometry & Effects */}
                      <div className="space-y-2 border-t border-slate-200/70 dark:border-white/10 pt-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => applyStyleUpdates({ rounded: !inspector.rounded })}
                            className={`px-2.5 py-1 rounded-md border text-[11px] ${
                              inspector.rounded
                                ? 'border-[#4a7cff] bg-[#4a7cff]/15 text-[#4a7cff]'
                                : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            Rounded
                          </button>
                          <button
                            type="button"
                            onClick={() => applyStyleUpdates({ shadow: !inspector.shadow })}
                            className={`px-2.5 py-1 rounded-md border text-[11px] ${
                              inspector.shadow
                                ? 'border-[#4a7cff] bg-[#4a7cff]/15 text-[#4a7cff]'
                                : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            Shadow
                          </button>
                          <button
                            type="button"
                            onClick={() => applyStyleUpdates({ glass: !inspector.glass })}
                            className={`px-2.5 py-1 rounded-md border text-[11px] ${
                              inspector.glass
                                ? 'border-[#4a7cff] bg-[#4a7cff]/15 text-[#4a7cff]'
                                : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            Glass
                          </button>
                        </div>

                        {inspector.rounded && (
                          <div>
                            <label className="text-[11px] text-slate-400 flex items-center justify-between mb-1">
                              <span>Corner Arc</span>
                              <span className="font-mono">{inspector.arcSize}%</span>
                            </label>
                            <input
                              type="range"
                              min={0}
                              max={50}
                              value={inspector.arcSize}
                              onChange={(e) => applyStyleUpdates({ arcSize: Number(e.target.value) })}
                              className="w-full"
                            />
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  {inspector.hasEdge && (
                    <div className="space-y-2.5 border-t border-slate-200/70 dark:border-white/10 pt-2.5">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Waypoints / Routing</label>
                        <select
                          value={inspector.edgeStyle}
                          onChange={(e) => applyStyleUpdates({ edgeStyle: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1c1f] px-2.5 py-1.5 text-xs"
                        >
                          {EDGE_ROUTINGS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">Start Arrow</label>
                          <select
                            value={inspector.startArrow}
                            onChange={(e) => applyStyleUpdates({ startArrow: e.target.value })}
                            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1c1f] px-2 py-1 text-xs"
                          >
                            {ARROW_OPTIONS.map((a) => (
                              <option key={a.value} value={a.value}>
                                {a.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">End Arrow</label>
                          <select
                            value={inspector.endArrow}
                            onChange={(e) => applyStyleUpdates({ endArrow: e.target.value })}
                            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1c1f] px-2 py-1 text-xs"
                          >
                            {ARROW_OPTIONS.map((a) => (
                              <option key={a.value} value={a.value}>
                                {a.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-[10px] text-slate-400 flex flex-col gap-1">
                          Start Size ({inspector.startSize})
                          <input
                            type="range"
                            min={4}
                            max={16}
                            value={inspector.startSize}
                            onChange={(e) => applyStyleUpdates({ startSize: Number(e.target.value) })}
                            className="w-full"
                          />
                        </label>
                        <label className="text-[10px] text-slate-400 flex flex-col gap-1">
                          End Size ({inspector.endSize})
                          <input
                            type="range"
                            min={4}
                            max={16}
                            value={inspector.endSize}
                            onChange={(e) => applyStyleUpdates({ endSize: Number(e.target.value) })}
                            className="w-full"
                          />
                        </label>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => applyStyleUpdates({ curved: !inspector.curved })}
                          className={`px-2.5 py-1 rounded-md border text-[11px] ${
                            inspector.curved
                              ? 'border-[#4a7cff] bg-[#4a7cff]/15 text-[#4a7cff]'
                              : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          Curved
                        </button>
                        <button
                          type="button"
                          onClick={() => applyStyleUpdates({ rounded: !inspector.rounded })}
                          className={`px-2.5 py-1 rounded-md border text-[11px] ${
                            inspector.rounded
                              ? 'border-[#4a7cff] bg-[#4a7cff]/15 text-[#4a7cff]'
                              : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          Rounded
                        </button>
                        <button
                          type="button"
                          onClick={() => applyStyleUpdates({ dashed: !inspector.dashed })}
                          className={`px-2.5 py-1 rounded-md border text-[11px] ${
                            inspector.dashed
                              ? 'border-[#4a7cff] bg-[#4a7cff]/15 text-[#4a7cff]'
                              : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          Dashed
                        </button>
                      </div>

                      {!inspector.hasVertex && (
                        <label className="text-[11px] text-slate-400 flex items-center justify-between">
                          <span>Line Color</span>
                          <input
                            type="color"
                            value={inspector.strokeColor.startsWith('#') ? inspector.strokeColor : '#64748b'}
                            onChange={(e) => applyStyleUpdates({ strokeColor: e.target.value })}
                            className="w-12 h-6 rounded border border-slate-200 dark:border-white/15 bg-transparent cursor-pointer"
                          />
                        </label>
                      )}
                    </div>
                  )}

                  {/* Width & Opacity */}
                  <div className="space-y-2.5 border-t border-slate-200/70 dark:border-white/10 pt-2.5">
                    <div>
                      <label className="text-[11px] text-slate-400 flex items-center justify-between mb-1">
                        <span>Stroke width</span>
                        <span className="font-mono">{inspector.strokeWidth} pt</span>
                      </label>
                      <input
                        type="range"
                        min={1}
                        max={10}
                        value={inspector.strokeWidth}
                        onChange={(e) => applyStyleUpdates({ strokeWidth: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400 flex items-center justify-between mb-1">
                        <span>Opacity</span>
                        <span className="font-mono">{inspector.opacity}%</span>
                      </label>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        value={inspector.opacity}
                        onChange={(e) => applyStyleUpdates({ opacity: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                  </div>

                  {/* Style Clipboard */}
                  <div className="grid grid-cols-3 gap-1 pt-2 border-t border-slate-200/70 dark:border-white/10">
                    <button
                      type="button"
                      onClick={copySelectedStyle}
                      className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-[11px]"
                      title="Copy Style"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </button>
                    <button
                      type="button"
                      onClick={pasteCopiedStyle}
                      disabled={!styleClipboard}
                      className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-[11px] disabled:opacity-35"
                      title="Paste Style"
                    >
                      <Clipboard className="w-3 h-3" />
                      <span>Paste</span>
                    </button>
                    <button
                      type="button"
                      onClick={setAsDefaultStyleFromSelection}
                      className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-[11px]"
                      title="Set as Default Style"
                    >
                      <Paintbrush className="w-3 h-3" />
                      <span>Default</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Selection: TEXT tab */}
              {inspector && formatSelectionTab === 'text' && (
                <div className="space-y-3.5">
                  {inspector.count === 1 && (
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Label</label>
                      <textarea
                        rows={2}
                        value={inspector.label}
                        onChange={(e) => updateSelectedLabel(e.target.value)}
                        placeholder="Enter label…"
                        className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-transparent px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#4a7cff] resize-y"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Font Family</label>
                    <select
                      value={inspector.fontFamily}
                      onChange={(e) => applyStyleUpdates({ fontFamily: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1c1f] px-2.5 py-1.5 text-xs"
                    >
                      {FONT_FAMILIES.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[11px] text-slate-400 flex flex-col gap-1">
                      Font Color
                      <input
                        type="color"
                        value={inspector.fontColor.startsWith('#') ? inspector.fontColor : '#0f172a'}
                        onChange={(e) => applyStyleUpdates({ fontColor: e.target.value })}
                        className="w-full h-7 rounded-md border border-slate-200 dark:border-white/15 bg-transparent cursor-pointer"
                      />
                    </label>
                    <label className="text-[11px] text-slate-400 flex flex-col gap-1">
                      Size ({inspector.fontSize} pt)
                      <input
                        type="number"
                        min={8}
                        max={72}
                        value={inspector.fontSize}
                        onChange={(e) => applyStyleUpdates({ fontSize: Number(e.target.value) || 12 })}
                        className="w-full h-7 rounded-md border border-slate-200 dark:border-white/15 bg-transparent px-2 text-xs font-mono"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        const nextStyle =
                          (inspector.bold ? 0 : 1) +
                          (inspector.italic ? 2 : 0) +
                          (inspector.underline ? 4 : 0) +
                          (inspector.strikethrough ? 8 : 0);
                        applyStyleUpdates({ fontStyle: nextStyle });
                      }}
                      className={`px-2.5 py-1 rounded-md border text-xs font-bold ${
                        inspector.bold
                          ? 'border-[#4a7cff] bg-[#4a7cff]/15 text-[#4a7cff]'
                          : 'border-slate-200 dark:border-white/10'
                      }`}
                    >
                      B
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextStyle =
                          (inspector.bold ? 1 : 0) +
                          (inspector.italic ? 0 : 2) +
                          (inspector.underline ? 4 : 0) +
                          (inspector.strikethrough ? 8 : 0);
                        applyStyleUpdates({ fontStyle: nextStyle });
                      }}
                      className={`px-2.5 py-1 rounded-md border text-xs italic ${
                        inspector.italic
                          ? 'border-[#4a7cff] bg-[#4a7cff]/15 text-[#4a7cff]'
                          : 'border-slate-200 dark:border-white/10'
                      }`}
                    >
                      I
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextStyle =
                          (inspector.bold ? 1 : 0) +
                          (inspector.italic ? 2 : 0) +
                          (inspector.underline ? 0 : 4) +
                          (inspector.strikethrough ? 8 : 0);
                        applyStyleUpdates({ fontStyle: nextStyle });
                      }}
                      className={`px-2.5 py-1 rounded-md border text-xs underline ${
                        inspector.underline
                          ? 'border-[#4a7cff] bg-[#4a7cff]/15 text-[#4a7cff]'
                          : 'border-slate-200 dark:border-white/10'
                      }`}
                    >
                      U
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextStyle =
                          (inspector.bold ? 1 : 0) +
                          (inspector.italic ? 2 : 0) +
                          (inspector.underline ? 4 : 0) +
                          (inspector.strikethrough ? 0 : 8);
                        applyStyleUpdates({ fontStyle: nextStyle });
                      }}
                      className={`px-2.5 py-1 rounded-md border text-xs line-through ${
                        inspector.strikethrough
                          ? 'border-[#4a7cff] bg-[#4a7cff]/15 text-[#4a7cff]'
                          : 'border-slate-200 dark:border-white/10'
                      }`}
                    >
                      S
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        applyStyleUpdates({
                          whiteSpace: inspector.whiteSpace === 'wrap' ? 'nowrap' : 'wrap',
                        })
                      }
                      className={`ml-auto px-2 py-1 rounded-md border text-[11px] ${
                        inspector.whiteSpace === 'wrap'
                          ? 'border-[#4a7cff] bg-[#4a7cff]/15 text-[#4a7cff]'
                          : 'border-slate-200 dark:border-white/10'
                      }`}
                    >
                      Wrap
                    </button>
                  </div>

                  <div>
                    <p className="text-[11px] text-slate-400 mb-1">Horizontal Align</p>
                    <div className="grid grid-cols-3 gap-1">
                      {(['left', 'center', 'right'] as const).map((a) => (
                        <button
                          key={a}
                          type="button"
                          onClick={() => applyStyleUpdates({ align: a })}
                          className={`py-1 rounded-md border text-[11px] capitalize ${
                            inspector.align === a
                              ? 'border-[#4a7cff] bg-[#4a7cff]/15 text-[#4a7cff]'
                              : 'border-slate-200 dark:border-white/10'
                          }`}
                        >
                          {a}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] text-slate-400 mb-1">Vertical Align</p>
                    <div className="grid grid-cols-3 gap-1">
                      {(['top', 'middle', 'bottom'] as const).map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => applyStyleUpdates({ verticalAlign: v })}
                          className={`py-1 rounded-md border text-[11px] capitalize ${
                            inspector.verticalAlign === v
                              ? 'border-[#4a7cff] bg-[#4a7cff]/15 text-[#4a7cff]'
                              : 'border-slate-200 dark:border-white/10'
                          }`}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  </div>

                  {inspector.hasVertex && (
                    <div>
                      <p className="text-[11px] text-slate-400 mb-1">Label Position</p>
                      <select
                        value={
                          inspector.verticalLabelPosition === 'top'
                            ? 'above'
                            : inspector.verticalLabelPosition === 'bottom'
                            ? 'below'
                            : inspector.labelPosition === 'left'
                            ? 'left'
                            : inspector.labelPosition === 'right'
                            ? 'right'
                            : 'center'
                        }
                        onChange={(e) => {
                          const pos = e.target.value;
                          if (pos === 'center') {
                            applyStyleUpdates({
                              labelPosition: 'center',
                              verticalLabelPosition: 'middle',
                              align: 'center',
                              verticalAlign: 'middle',
                            });
                          } else if (pos === 'above') {
                            applyStyleUpdates({
                              labelPosition: 'center',
                              verticalLabelPosition: 'top',
                              verticalAlign: 'bottom',
                            });
                          } else if (pos === 'below') {
                            applyStyleUpdates({
                              labelPosition: 'center',
                              verticalLabelPosition: 'bottom',
                              verticalAlign: 'top',
                            });
                          } else if (pos === 'left') {
                            applyStyleUpdates({
                              labelPosition: 'left',
                              verticalLabelPosition: 'middle',
                              align: 'right',
                            });
                          } else if (pos === 'right') {
                            applyStyleUpdates({
                              labelPosition: 'right',
                              verticalLabelPosition: 'middle',
                              align: 'left',
                            });
                          }
                        }}
                        className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1c1f] px-2.5 py-1.5 text-xs"
                      >
                        <option value="center">Center (Inside)</option>
                        <option value="above">Top (Outside)</option>
                        <option value="below">Bottom (Outside)</option>
                        <option value="left">Left (Outside)</option>
                        <option value="right">Right (Outside)</option>
                      </select>
                    </div>
                  )}

                  {/* Label Background, Border, Opacity & Spacing */}
                  <div className="space-y-2 border-t border-slate-200/70 dark:border-white/10 pt-2.5">
                    <div className="flex items-center justify-between">
                      <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                        <input
                          type="checkbox"
                          checked={inspector.labelBackgroundColor !== 'none'}
                          onChange={(e) =>
                            applyStyleUpdates({
                              labelBackgroundColor: e.target.checked ? '#ffffff' : 'none',
                            })
                          }
                          className="rounded border-slate-300"
                        />
                        <span>Background</span>
                      </label>
                      {inspector.labelBackgroundColor !== 'none' && (
                        <input
                          type="color"
                          value={
                            inspector.labelBackgroundColor.startsWith('#')
                              ? inspector.labelBackgroundColor
                              : '#ffffff'
                          }
                          onChange={(e) =>
                            applyStyleUpdates({ labelBackgroundColor: e.target.value })
                          }
                          className="w-8 h-6 rounded border border-slate-200 dark:border-white/15 bg-transparent cursor-pointer"
                        />
                      )}
                    </div>

                    <div className="flex items-center justify-between">
                      <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                        <input
                          type="checkbox"
                          checked={inspector.labelBorderColor !== 'none'}
                          onChange={(e) =>
                            applyStyleUpdates({
                              labelBorderColor: e.target.checked ? '#64748b' : 'none',
                            })
                          }
                          className="rounded border-slate-300"
                        />
                        <span>Border Color</span>
                      </label>
                      {inspector.labelBorderColor !== 'none' && (
                        <input
                          type="color"
                          value={
                            inspector.labelBorderColor.startsWith('#')
                              ? inspector.labelBorderColor
                              : '#64748b'
                          }
                          onChange={(e) =>
                            applyStyleUpdates({ labelBorderColor: e.target.value })
                          }
                          className="w-8 h-6 rounded border border-slate-200 dark:border-white/15 bg-transparent cursor-pointer"
                        />
                      )}
                    </div>

                    <div>
                      <label className="text-[11px] text-slate-400 flex items-center justify-between mb-1">
                        <span>Text Opacity</span>
                        <span className="font-mono">{inspector.textOpacity}%</span>
                      </label>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        value={inspector.textOpacity}
                        onChange={(e) =>
                          applyStyleUpdates({ textOpacity: Number(e.target.value) })
                        }
                        className="w-full"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] text-slate-400 flex items-center justify-between mb-1">
                        <span>Spacing</span>
                        <span className="font-mono">{inspector.spacing} px</span>
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={28}
                        value={inspector.spacing}
                        onChange={(e) => applyStyleUpdates({ spacing: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Selection: ARRANGE tab */}
              {inspector && formatSelectionTab === 'arrange' && (
                <div className="space-y-3.5">
                  {/* Z-Order 4 buttons */}
                  <div>
                    <p className="text-[11px] text-slate-400 mb-1.5">Layer Order</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => graphRef.current?.orderCells(false)}
                        className="flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10"
                      >
                        <ArrowUpToLine className="w-3.5 h-3.5" />
                        <span>To Front</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => graphRef.current?.orderCells(true)}
                        className="flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10"
                      >
                        <ArrowDownToLine className="w-3.5 h-3.5" />
                        <span>To Back</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => stepZOrder('forward')}
                        className="flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                        <span>Forward</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => stepZOrder('backward')}
                        className="flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                        <span>Backward</span>
                      </button>
                    </div>
                  </div>

                  {/* Size & Position */}
                  {inspector.hasVertex && inspector.count === 1 && (
                    <div className="space-y-2 border-t border-slate-200/70 dark:border-white/10 pt-2.5">
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] text-slate-400">Size &amp; Position</p>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setAspectLocked((v) => !v)}
                            className={`px-2 py-0.5 rounded border text-[10px] ${
                              aspectLocked
                                ? 'border-[#4a7cff] bg-[#4a7cff]/15 text-[#4a7cff]'
                                : 'border-slate-200 dark:border-white/10 text-slate-400'
                            }`}
                            title="Constrain Proportions"
                          >
                            Lock Ratio
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const graph = graphRef.current;
                              const cell = graph?.getSelectionCell();
                              if (graph && cell) {
                                graph.updateCellSize(cell);
                                refreshStatsAndSelection(graph);
                              }
                            }}
                            className="px-2 py-0.5 rounded border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-[10px]"
                          >
                            Autosize
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-[11px] text-slate-400 flex flex-col gap-1">
                          X
                          <input
                            type="number"
                            value={inspector.x}
                            onChange={(e) => updateSelectedGeometry({ x: Number(e.target.value) || 0 })}
                            className="rounded-lg border border-slate-200 dark:border-white/10 bg-transparent px-2 py-1 text-xs font-mono"
                          />
                        </label>
                        <label className="text-[11px] text-slate-400 flex flex-col gap-1">
                          Y
                          <input
                            type="number"
                            value={inspector.y}
                            onChange={(e) => updateSelectedGeometry({ y: Number(e.target.value) || 0 })}
                            className="rounded-lg border border-slate-200 dark:border-white/10 bg-transparent px-2 py-1 text-xs font-mono"
                          />
                        </label>
                        <label className="text-[11px] text-slate-400 flex flex-col gap-1">
                          Width
                          <input
                            type="number"
                            min={20}
                            value={inspector.width}
                            onChange={(e) => updateSelectedGeometry({ width: Number(e.target.value) || 40 })}
                            className="rounded-lg border border-slate-200 dark:border-white/10 bg-transparent px-2 py-1 text-xs font-mono"
                          />
                        </label>
                        <label className="text-[11px] text-slate-400 flex flex-col gap-1">
                          Height
                          <input
                            type="number"
                            min={20}
                            value={inspector.height}
                            onChange={(e) => updateSelectedGeometry({ height: Number(e.target.value) || 40 })}
                            className="rounded-lg border border-slate-200 dark:border-white/10 bg-transparent px-2 py-1 text-xs font-mono"
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {/* Angle / Rotate / Flip */}
                  {inspector.hasVertex && (
                    <div className="space-y-2 border-t border-slate-200/70 dark:border-white/10 pt-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-400">Angle ({inspector.rotation}°)</span>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            max={360}
                            value={inspector.rotation}
                            onChange={(e) =>
                              applyStyleUpdates({
                                rotation: ((Number(e.target.value) || 0) % 360 + 360) % 360,
                              })
                            }
                            className="w-14 rounded border border-slate-200 dark:border-white/10 bg-transparent px-1.5 py-0.5 text-[11px] font-mono text-right"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              applyStyleUpdates({ rotation: (inspector.rotation + 90) % 360 })
                            }
                            className="p-1 rounded border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10"
                            title="Rotate 90°"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => applyStyleUpdates({ flipH: !inspector.flipH })}
                          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg border text-[11px] ${
                            inspector.flipH
                              ? 'border-[#4a7cff] bg-[#4a7cff]/15 text-[#4a7cff]'
                              : 'border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10'
                          }`}
                        >
                          <FlipHorizontal2 className="w-3.5 h-3.5" />
                          <span>Flip H</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => applyStyleUpdates({ flipV: !inspector.flipV })}
                          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg border text-[11px] ${
                            inspector.flipV
                              ? 'border-[#4a7cff] bg-[#4a7cff]/15 text-[#4a7cff]'
                              : 'border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10'
                          }`}
                        >
                          <FlipVertical2 className="w-3.5 h-3.5" />
                          <span>Flip V</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Multi-Selection Align, Distribute & Match Size */}
                  {inspector.count > 1 && (
                    <div className="space-y-2 border-t border-slate-200/70 dark:border-white/10 pt-2.5">
                      <p className="text-[11px] text-slate-400">Align &amp; Distribute</p>
                      <div className="grid grid-cols-6 gap-1">
                        <button
                          type="button"
                          onClick={() => graphRef.current?.alignCells('left')}
                          className="p-1.5 rounded border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 flex justify-center"
                          title="Align Left"
                        >
                          <AlignStartVertical className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => graphRef.current?.alignCells('center')}
                          className="p-1.5 rounded border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 flex justify-center"
                          title="Align Center"
                        >
                          <AlignCenterVertical className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => graphRef.current?.alignCells('right')}
                          className="p-1.5 rounded border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 flex justify-center"
                          title="Align Right"
                        >
                          <AlignEndVertical className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => graphRef.current?.alignCells('top')}
                          className="p-1.5 rounded border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 flex justify-center"
                          title="Align Top"
                        >
                          <AlignStartHorizontal className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => graphRef.current?.alignCells('middle')}
                          className="p-1.5 rounded border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 flex justify-center"
                          title="Align Middle"
                        >
                          <AlignCenterHorizontal className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => graphRef.current?.alignCells('bottom')}
                          className="p-1.5 rounded border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 flex justify-center"
                          title="Align Bottom"
                        >
                          <AlignEndHorizontal className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {inspector.count >= 3 && (
                          <>
                            <button
                              type="button"
                              onClick={() => distributeSelected('horizontal')}
                              className="py-1 rounded border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-[11px]"
                            >
                              Distribute H
                            </button>
                            <button
                              type="button"
                              onClick={() => distributeSelected('vertical')}
                              className="py-1 rounded border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-[11px]"
                            >
                              Distribute V
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => matchSelectedDimensions('width')}
                          className="py-1 rounded border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-[11px]"
                        >
                          Match Width
                        </button>
                        <button
                          type="button"
                          onClick={() => matchSelectedDimensions('height')}
                          className="py-1 rounded border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-[11px]"
                        >
                          Match Height
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Group / Lock / Scratchpad */}
                  <div className="space-y-1.5 border-t border-slate-200/70 dark:border-white/10 pt-2.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      {inspector.count > 1 && (
                        <button
                          type="button"
                          onClick={groupSelectedCells}
                          className="flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10"
                        >
                          <Group className="w-3.5 h-3.5" />
                          <span>Group</span>
                        </button>
                      )}
                      {inspector.isGroup && (
                        <button
                          type="button"
                          onClick={ungroupSelectedCells}
                          className="flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10"
                        >
                          <Ungroup className="w-3.5 h-3.5" />
                          <span>Ungroup</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          applyStyleUpdates({
                            movable: inspector.locked,
                            resizable: inspector.locked,
                          })
                        }
                        className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg border ${
                          inspector.locked
                            ? 'border-amber-500/60 bg-amber-500/15 text-amber-500'
                            : 'border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10'
                        }`}
                      >
                        {inspector.locked ? (
                          <Lock className="w-3.5 h-3.5" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5" />
                        )}
                        <span>{inspector.locked ? 'Unlock' : 'Lock'}</span>
                      </button>
                    </div>
                    {inspector.hasVertex && (
                      <button
                        type="button"
                        onClick={handleSaveToScratchpad}
                        className="w-full py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-[11px]"
                      >
                        + Add to Scratchpad
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-200/70 dark:border-white/10">
                    <button
                      type="button"
                      onClick={handleDuplicateSelected}
                      className="flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Duplicate</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteSelected}
                      className="flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}

        {/* FLOATING BOTTOM-LEFT PAGE PILL (matches app.diagrams.net "Page-1 v  +") */}
        <div className="absolute bottom-3 left-3 z-20 flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#222428]/95 backdrop-blur-md shadow-lg p-1">
          <div className="relative" ref={bottomPageMenuRef}>
            <button
              type="button"
              onClick={() => setShowPageMenu((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#4a7cff]/15 text-[#4a7cff] text-xs font-medium"
            >
              <span>{activePage.name || `Page-${activePageIndex + 1}`}</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {showPageMenu && (
              <div className="absolute left-0 bottom-full mb-2 w-52 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#25272b] shadow-xl p-1.5 z-40 text-xs space-y-1">
                {pages.map((p, idx) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => switchToPage(idx)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left ${
                      idx === activePageIndex
                        ? 'bg-[#4a7cff]/15 text-[#4a7cff] font-medium'
                        : 'hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                  >
                    <span className="truncate">{p.name || `Page-${idx + 1}`}</span>
                    {idx === activePageIndex && <span className="text-[10px]">Active</span>}
                  </button>
                ))}
                {isEditing && (
                  <div className="pt-1 mt-1 border-t border-slate-200 dark:border-white/10 space-y-1 px-1">
                    <input
                      type="text"
                      value={activePage.name}
                      onChange={(e) => renameActivePage(e.target.value)}
                      onBlur={finalizeActivePageName}
                      placeholder={`Page-${activePageIndex + 1}`}
                      className="w-full rounded-md border border-slate-200 dark:border-white/15 bg-transparent px-2 py-1 text-xs focus:outline-none focus:border-[#4a7cff]"
                    />
                    {pages.length > 1 && (
                      <button
                        type="button"
                        onClick={deleteActivePage}
                        className="w-full text-left px-2 py-1 rounded text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        Delete {activePage.name || `Page-${activePageIndex + 1}`}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {isEditing && (
            <button
              type="button"
              onClick={addNewPage}
              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
              title="Add Page"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* FLOATING BOTTOM-RIGHT ZOOM PILL (matches app.diagrams.net "- 100% + [ ]") */}
        <div className="absolute bottom-3 right-3 z-20 flex flex-col items-end gap-2">
          {showMinimap && (
            <div
              style={{
                transform: `translate(${minimapOffset.x}px, ${minimapOffset.y}px)`,
              }}
              className="rounded-xl border border-slate-200 dark:border-white/15 bg-white/95 dark:bg-[#222428]/95 shadow-2xl overflow-hidden"
            >
              <div
                onPointerDown={(e) => startPaneDrag(e, minimapOffset, setMinimapOffset)}
                onDoubleClick={() => setMinimapOffset({ x: 0, y: 0 })}
                className="px-2.5 py-1 border-b border-slate-200 dark:border-white/10 flex items-center justify-between text-[10px] font-semibold text-slate-400 cursor-move"
                title="Drag header to move minimap"
              >
                <span>Outline</span>
                <button
                  type="button"
                  onClick={() => setShowMinimap(false)}
                  className="hover:text-slate-900 dark:hover:text-white"
                >
                  ×
                </button>
              </div>
              <div ref={outlineContainerRef} className="w-40 h-28 bg-slate-50 dark:bg-[#18191b]" />
            </div>
          )}

          <div className="flex items-center gap-0.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#222428]/95 backdrop-blur-md shadow-lg p-1">
            <button
              type="button"
              onClick={() => graphRef.current?.zoomOut()}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
              title="Zoom Out"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => graphRef.current?.getView().scaleAndTranslate(1, 0, 0)}
              className="px-2 py-1 rounded-lg text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 min-w-[48px] text-center"
              title="Reset Zoom & Pan to 100%"
            >
              {zoomPct}%
            </button>
            <button
              type="button"
              onClick={() => graphRef.current?.zoomIn()}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
              title="Zoom In"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={fitToScreen}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
              title="Fit Diagram to Screen"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowMinimap((v) => !v)}
              className={`p-1.5 rounded-lg transition-colors ${
                showMinimap
                  ? 'bg-[#4a7cff]/15 text-[#4a7cff]'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
              title="Toggle Outline Minimap"
            >
              <MapIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {pasteNotice && (
        <div
          role="status"
          className={`pointer-events-none absolute bottom-16 left-1/2 -translate-x-1/2 z-30 rounded-lg px-3 py-1.5 text-xs font-medium shadow-lg border ${
            pasteNotice.tone === 'err'
              ? 'bg-rose-600 text-white border-rose-500'
              : 'bg-slate-900/95 text-white border-white/15'
          }`}
        >
          {pasteNotice.text}
        </div>
      )}

      {/* Draw.io-style Modals */}
      {showExportModal && (
        <DiagramExportModal
          defaultFilename={(activePage.name.trim() || 'kerno-diagram').replace(/\s+/g, '-').toLowerCase()}
          hasSelection={Boolean(inspector && inspector.count > 0)}
          onClose={() => setShowExportModal(false)}
          onExport={handleExportWithOptions}
          onCopyMarkup={(opts) => void handleCopyMarkupWithOptions(opts)}
        />
      )}

      {showLibrariesModal && (
        <DiagramLibrariesModal
          enabledLibraries={enabledLibraries}
          customLibraries={customLibraries}
          shapeCounts={{
            general: SHAPE_LIBRARY.filter((s) => s.category === 'general').length,
            misc: SHAPE_LIBRARY.filter((s) => s.category === 'misc').length,
            advanced: SHAPE_LIBRARY.filter((s) => s.category === 'advanced').length,
            flowchart: EXTRA_SHAPES.filter((s) => s.library === 'flowchart').length,
            cloud: EXTRA_SHAPES.filter((s) => s.library === 'cloud').length,
            uml: EXTRA_SHAPES.filter((s) => s.library === 'uml').length,
          }}
          onToggleBuiltin={(id) =>
            setEnabledLibraries((prev) => ({ ...prev, [id]: !prev[id] }))
          }
          onToggleCustom={(id) =>
            setCustomLibraries((prev) =>
              prev.map((l) => (l.id === id ? { ...l, enabled: !l.enabled } : l))
            )
          }
          onImportCustomLibrary={(lib) => {
            setCustomLibraries((prev) => [...prev, lib]);
            setOpenSections((prev) => ({ ...prev, [lib.id]: true }));
            showNotice(`Added library "${lib.name}" (${lib.items.length} shapes)`);
          }}
          onCreateCustomLibrary={(name) => {
            const newLib: CustomShapeLibrary = {
              id: `lib-${Date.now()}`,
              name,
              enabled: true,
              items: [],
            };
            setCustomLibraries((prev) => [...prev, newLib]);
            setOpenSections((prev) => ({ ...prev, [newLib.id]: true }));
            showNotice(`Created library "${name}"`);
          }}
          onDeleteCustomLibrary={(id) =>
            setCustomLibraries((prev) => prev.filter((l) => l.id !== id))
          }
          onClose={() => setShowLibrariesModal(false)}
        />
      )}

      {showRenameModal && (
        <DiagramTextPromptModal
          title="Rename Page"
          label="Page name"
          initialValue={activePage.name}
          placeholder={`Page-${activePageIndex + 1}`}
          confirmLabel="Rename"
          onConfirm={(val) => {
            renameActivePage(val || `Page-${activePageIndex + 1}`);
            showNotice('Page renamed');
          }}
          onClose={() => setShowRenameModal(false)}
        />
      )}

      {showSaveAsModal && (
        <DiagramTextPromptModal
          title="Save Diagram As"
          label="File name (.drawio)"
          initialValue={(activePage.name.trim() || 'kerno-diagram').replace(/\s+/g, '-').toLowerCase()}
          placeholder="kerno-diagram"
          confirmLabel="Download"
          onConfirm={(val) => exportDrawioXml(val || 'kerno-diagram')}
          onClose={() => setShowSaveAsModal(false)}
        />
      )}

      {showPropertiesModal && (
        <DiagramPropertiesModal
          pageName={activePage.name || `Page-${activePageIndex + 1}`}
          pageCount={pages.length}
          vertices={cellStats.vertices}
          edges={cellStats.edges}
          paperLabel={
            paperPreset === 'infinite'
              ? 'Infinite'
              : `${PAPER_PRESETS.find((p) => p.id === paperPreset)?.label || 'Custom'} (${paperOrientation})`
          }
          gridSize={gridSize}
          zoomPct={zoomPct}
          onClose={() => setShowPropertiesModal(false)}
        />
      )}
    </div>
  );
};
