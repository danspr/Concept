import type { CellStyle } from '@maxgraph/core';

export interface ExtraShapeDef {
  id: string;
  label: string;
  library: 'flowchart' | 'cloud' | 'uml';
  width: number;
  height: number;
  value?: string;
  style: CellStyle;
  glyphType:
    | 'terminator'
    | 'process'
    | 'decision'
    | 'data'
    | 'predefined'
    | 'stored'
    | 'internal'
    | 'loop'
    | 'prep'
    | 'manual'
    | 'display'
    | 'delay'
    | 'junction'
    | 'server'
    | 'database'
    | 'cloud'
    | 'cylinder'
    | 'hex'
    | 'diamond'
    | 'note'
    | 'actor'
    | 'class'
    | 'interface'
    | 'component'
    | 'package'
    | 'ellipse'
    | 'rect'
    | 'bar';
}

export interface ShapeLibraryMeta {
  id: 'general' | 'misc' | 'advanced' | 'flowchart' | 'cloud' | 'uml';
  name: string;
  description: string;
  defaultEnabled: boolean;
}

export interface CustomShapeItem {
  id: string;
  label: string;
  width: number;
  height: number;
  value?: string;
  style: CellStyle;
}

export interface CustomShapeLibrary {
  id: string;
  name: string;
  enabled: boolean;
  items: CustomShapeItem[];
}

export const BUILTIN_LIBRARIES: ShapeLibraryMeta[] = [
  { id: 'general', name: 'General', description: 'Basic rectangles, ellipses, text, arrows, and callouts', defaultEnabled: true },
  { id: 'misc', name: 'Misc', description: 'Brackets, curves, banners, and utility shapes', defaultEnabled: false },
  { id: 'advanced', name: 'Advanced', description: 'Containers, swimlanes, tables, and compound blocks', defaultEnabled: false },
  { id: 'flowchart', name: 'Flowchart', description: 'Process, decision, I/O, terminator, loops, and data stores', defaultEnabled: false },
  { id: 'cloud', name: 'Cloud & Network', description: 'Servers, databases, load balancers, firewalls, queues, and nodes', defaultEnabled: false },
  { id: 'uml', name: 'UML & ER', description: 'Classes, interfaces, actors, use cases, components, and entities', defaultEnabled: false },
];

export const EXTRA_SHAPES: ExtraShapeDef[] = [
  // Flowchart
  {
    id: 'fc-terminator',
    label: 'Start / End',
    library: 'flowchart',
    width: 120,
    height: 50,
    value: 'Start',
    glyphType: 'terminator',
    style: { shape: 'rectangle', rounded: true, arcSize: 50, perimeter: 'rectanglePerimeter' },
  },
  {
    id: 'fc-process',
    label: 'Process',
    library: 'flowchart',
    width: 120,
    height: 60,
    value: 'Process',
    glyphType: 'process',
    style: { shape: 'rectangle', rounded: false, perimeter: 'rectanglePerimeter' },
  },
  {
    id: 'fc-decision',
    label: 'Decision',
    library: 'flowchart',
    width: 110,
    height: 80,
    value: 'Condition?',
    glyphType: 'decision',
    style: { shape: 'rhombus', perimeter: 'rhombusPerimeter' },
  },
  {
    id: 'fc-data',
    label: 'Data (I/O)',
    library: 'flowchart',
    width: 120,
    height: 60,
    value: 'Input / Output',
    glyphType: 'data',
    style: { shape: 'parallelogram', perimeter: 'parallelogramPerimeter' },
  },
  {
    id: 'fc-predefined',
    label: 'Predefined Process',
    library: 'flowchart',
    width: 120,
    height: 60,
    value: 'Subroutine',
    glyphType: 'predefined',
    style: { shape: 'rectangle', rounded: false, strokeWidth: 2, perimeter: 'rectanglePerimeter' },
  },
  {
    id: 'fc-stored-data',
    label: 'Stored Data',
    library: 'flowchart',
    width: 110,
    height: 60,
    value: 'Stored Data',
    glyphType: 'stored',
    style: { shape: 'cylinder', perimeter: 'rectanglePerimeter' },
  },
  {
    id: 'fc-internal',
    label: 'Internal Storage',
    library: 'flowchart',
    width: 100,
    height: 80,
    value: 'Storage',
    glyphType: 'internal',
    style: { shape: 'rectangle', rounded: false, perimeter: 'rectanglePerimeter' },
  },
  {
    id: 'fc-prep',
    label: 'Preparation',
    library: 'flowchart',
    width: 120,
    height: 60,
    value: 'Init / Setup',
    glyphType: 'prep',
    style: { shape: 'hexagon', perimeter: 'hexagonPerimeter' },
  },
  {
    id: 'fc-manual',
    label: 'Manual Input',
    library: 'flowchart',
    width: 120,
    height: 60,
    value: 'User Input',
    glyphType: 'manual',
    style: { shape: 'rectangle', rounded: true, arcSize: 10, perimeter: 'rectanglePerimeter' },
  },
  {
    id: 'fc-display',
    label: 'Display',
    library: 'flowchart',
    width: 120,
    height: 60,
    value: 'Display',
    glyphType: 'display',
    style: { shape: 'rectangle', rounded: true, arcSize: 30, perimeter: 'rectanglePerimeter' },
  },
  {
    id: 'fc-delay',
    label: 'Delay / Wait',
    library: 'flowchart',
    width: 110,
    height: 56,
    value: 'Wait',
    glyphType: 'delay',
    style: { shape: 'rectangle', rounded: true, arcSize: 40, perimeter: 'rectanglePerimeter' },
  },
  {
    id: 'fc-junction',
    label: 'Junction / Connector',
    library: 'flowchart',
    width: 44,
    height: 44,
    value: '',
    glyphType: 'junction',
    style: { shape: 'ellipse', perimeter: 'ellipsePerimeter' },
  },

  // Cloud & Network
  {
    id: 'cl-server',
    label: 'Server',
    library: 'cloud',
    width: 110,
    height: 70,
    value: 'App Server',
    glyphType: 'server',
    style: { shape: 'rectangle', rounded: true, arcSize: 10, perimeter: 'rectanglePerimeter' },
  },
  {
    id: 'cl-db',
    label: 'Database',
    library: 'cloud',
    width: 90,
    height: 86,
    value: 'Database',
    glyphType: 'database',
    style: { shape: 'cylinder', perimeter: 'rectanglePerimeter' },
  },
  {
    id: 'cl-cloud',
    label: 'Cloud',
    library: 'cloud',
    width: 130,
    height: 84,
    value: 'Cloud Region',
    glyphType: 'cloud',
    style: { shape: 'cloud', perimeter: 'ellipsePerimeter' },
  },
  {
    id: 'cl-lb',
    label: 'Load Balancer',
    library: 'cloud',
    width: 110,
    height: 70,
    value: 'Load Balancer',
    glyphType: 'hex',
    style: { shape: 'hexagon', perimeter: 'hexagonPerimeter' },
  },
  {
    id: 'cl-firewall',
    label: 'Firewall / WAF',
    library: 'cloud',
    width: 110,
    height: 64,
    value: 'Firewall',
    glyphType: 'rect',
    style: { shape: 'rectangle', rounded: false, dashed: true, strokeWidth: 2, perimeter: 'rectanglePerimeter' },
  },
  {
    id: 'cl-gateway',
    label: 'API Gateway',
    library: 'cloud',
    width: 120,
    height: 64,
    value: 'API Gateway',
    glyphType: 'diamond',
    style: { shape: 'rhombus', perimeter: 'rhombusPerimeter' },
  },
  {
    id: 'cl-container',
    label: 'Container / Pod',
    library: 'cloud',
    width: 120,
    height: 70,
    value: 'Container',
    glyphType: 'rect',
    style: { shape: 'rectangle', rounded: true, arcSize: 14, perimeter: 'rectanglePerimeter' },
  },
  {
    id: 'cl-queue',
    label: 'Message Queue',
    library: 'cloud',
    width: 120,
    height: 54,
    value: 'Queue',
    glyphType: 'cylinder',
    style: { shape: 'rectangle', rounded: true, arcSize: 50, perimeter: 'rectanglePerimeter' },
  },
  {
    id: 'cl-cache',
    label: 'Cache (Redis)',
    library: 'cloud',
    width: 100,
    height: 68,
    value: 'Cache',
    glyphType: 'hex',
    style: { shape: 'hexagon', perimeter: 'hexagonPerimeter' },
  },
  {
    id: 'cl-client',
    label: 'Client / User',
    library: 'cloud',
    width: 72,
    height: 92,
    value: 'User',
    glyphType: 'actor',
    style: { shape: 'actor', perimeter: 'rectanglePerimeter' },
  },
  {
    id: 'cl-monitor',
    label: 'Observability',
    library: 'cloud',
    width: 120,
    height: 64,
    value: 'Monitoring',
    glyphType: 'display',
    style: { shape: 'rectangle', rounded: true, arcSize: 12, perimeter: 'rectanglePerimeter' },
  },
  {
    id: 'cl-cluster',
    label: 'Cluster / VPC',
    library: 'cloud',
    width: 240,
    height: 160,
    value: 'VPC / Cluster',
    glyphType: 'package',
    style: {
      shape: 'swimlane',
      startSize: 28,
      dashed: true,
      perimeter: 'rectanglePerimeter',
      swimlaneFillColor: 'none',
    },
  },

  // UML & ER
  {
    id: 'uml-class',
    label: 'Class',
    library: 'uml',
    width: 150,
    height: 100,
    value: 'ClassName\n────────\n+ id: string\n+ name: string',
    glyphType: 'class',
    style: { shape: 'swimlane', startSize: 28, perimeter: 'rectanglePerimeter', align: 'left', spacingLeft: 6 },
  },
  {
    id: 'uml-interface',
    label: 'Interface',
    library: 'uml',
    width: 150,
    height: 90,
    value: '«interface»\nService',
    glyphType: 'interface',
    style: { shape: 'rectangle', rounded: false, dashed: true, perimeter: 'rectanglePerimeter' },
  },
  {
    id: 'uml-actor',
    label: 'Actor',
    library: 'uml',
    width: 64,
    height: 90,
    value: 'Actor',
    glyphType: 'actor',
    style: { shape: 'actor', perimeter: 'rectanglePerimeter' },
  },
  {
    id: 'uml-usecase',
    label: 'Use Case',
    library: 'uml',
    width: 130,
    height: 62,
    value: 'Use Case',
    glyphType: 'ellipse',
    style: { shape: 'ellipse', perimeter: 'ellipsePerimeter' },
  },
  {
    id: 'uml-component',
    label: 'Component',
    library: 'uml',
    width: 140,
    height: 76,
    value: '«component»\nModule',
    glyphType: 'component',
    style: { shape: 'rectangle', rounded: false, perimeter: 'rectanglePerimeter' },
  },
  {
    id: 'uml-package',
    label: 'Package',
    library: 'uml',
    width: 180,
    height: 130,
    value: 'Package',
    glyphType: 'package',
    style: { shape: 'swimlane', startSize: 26, perimeter: 'rectanglePerimeter', swimlaneFillColor: 'none' },
  },
  {
    id: 'uml-entity',
    label: 'ER Entity',
    library: 'uml',
    width: 130,
    height: 64,
    value: 'Entity',
    glyphType: 'rect',
    style: { shape: 'rectangle', rounded: false, strokeWidth: 2, perimeter: 'rectanglePerimeter' },
  },
  {
    id: 'uml-rel',
    label: 'ER Relationship',
    library: 'uml',
    width: 110,
    height: 74,
    value: 'has',
    glyphType: 'diamond',
    style: { shape: 'rhombus', perimeter: 'rhombusPerimeter' },
  },
  {
    id: 'uml-note',
    label: 'UML Note',
    library: 'uml',
    width: 130,
    height: 74,
    value: 'Note...',
    glyphType: 'note',
    style: { shape: 'rectangle', rounded: true, arcSize: 6, dashed: true, perimeter: 'rectanglePerimeter' },
  },
  {
    id: 'uml-lifeline',
    label: 'Lifeline',
    library: 'uml',
    width: 100,
    height: 160,
    value: 'Object',
    glyphType: 'bar',
    style: { shape: 'rectangle', rounded: false, dashed: true, perimeter: 'rectanglePerimeter' },
  },
];

export function parseCustomLibraryFile(raw: string, filename: string): CustomShapeLibrary | null {
  const trimmed = raw.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return null;

  let jsonText = trimmed;
  if (trimmed.startsWith('<')) {
    const match = trimmed.match(/<mxlibrary[^>]*>([\s\S]*?)<\/mxlibrary>/i);
    if (!match?.[1]) return null;
    jsonText = match[1].trim();
  }

  try {
    const parsed = JSON.parse(jsonText);
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown[] }).items)
      ? (parsed as { items: unknown[] }).items
      : null;

    if (!list || list.length === 0) return null;

    const items: CustomShapeItem[] = [];
    for (let i = 0; i < list.length; i++) {
      const entry = list[i] as Record<string, unknown>;
      if (!entry || typeof entry !== 'object') continue;
      const w = typeof entry.w === 'number' ? entry.w : typeof entry.width === 'number' ? entry.width : 120;
      const h = typeof entry.h === 'number' ? entry.h : typeof entry.height === 'number' ? entry.height : 60;
      const label =
        typeof entry.title === 'string'
          ? entry.title
          : typeof entry.label === 'string'
          ? entry.label
          : `Shape ${i + 1}`;
      const value = typeof entry.value === 'string' ? entry.value : label;

      let style: CellStyle = { shape: 'rectangle', rounded: false, perimeter: 'rectanglePerimeter' };
      if (entry.style && typeof entry.style === 'object') {
        style = entry.style as CellStyle;
      } else if (typeof entry.style === 'string') {
        const mapped: Record<string, unknown> = {};
        for (const pair of entry.style.split(';')) {
          const [k, v] = pair.split('=');
          if (!k) continue;
          mapped[k.trim()] = v === undefined ? true : v === '1' ? true : v === '0' ? false : v;
        }
        style = mapped as CellStyle;
      }
      items.push({
        id: `custom-${Date.now()}-${i}`,
        label,
        width: Math.max(24, w),
        height: Math.max(24, h),
        value,
        style,
      });
    }

    if (items.length === 0) return null;
    const cleanName = filename.replace(/\.(xml|json|drawio)$/i, '').trim() || 'Custom Library';
    return {
      id: `lib-${Date.now()}`,
      name: cleanName,
      enabled: true,
      items,
    };
  } catch {
    return null;
  }
}
