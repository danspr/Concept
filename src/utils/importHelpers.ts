import type { ItemType } from '../types';

export type ImportParseResult =
  | {
      ok: true;
      content: string;
      summary: string;
      count: number;
      isClipboard?: boolean;
    }
  | {
      ok: false;
      error: string;
    };

export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsText(file);
  });
}

export function titleFromFilename(filename: string, fallback: string): string {
  const cleaned = filename
    .trim()
    .replace(/\.(md|markdown|txt|excalidraw|drawio|xml|json)$/i, '')
    .trim();
  return cleaned || fallback;
}

export function detectImportTypeFromFile(file: File): ItemType | null {
  const name = file.name.toLowerCase();
  if (name.endsWith('.md') || name.endsWith('.markdown') || name.endsWith('.txt')) return 'note';
  if (name.endsWith('.excalidraw')) return 'canvas';
  if (name.endsWith('.drawio') || name.endsWith('.xml')) return 'diagram';
  if (name.endsWith('.json')) return 'canvas';
  if (file.type === 'text/markdown' || file.type === 'text/plain') return 'note';
  if (file.type === 'text/xml' || file.type === 'application/xml') return 'diagram';
  if (file.type === 'application/json') return 'canvas';
  return null;
}

export function detectImportTypeFromText(raw: string): ItemType | null {
  const trimmed = normalizeRawText(raw);
  if (!trimmed) return null;
  if (looksLikeDrawioText(trimmed)) {
    return 'diagram';
  }
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) return 'diagram';
        if (
          parsed.type === 'excalidraw' ||
          parsed.type === 'excalidraw/clipboard' ||
          Array.isArray(parsed.elements)
        ) {
          return 'canvas';
        }
        if (Array.isArray(parsed) && parsed.every((el) => el && typeof el === 'object' && 'type' in el)) {
          return 'canvas';
        }
      }
    } catch {
      // fall through
    }
  }
  return 'note';
}

function normalizeRawText(raw: string): string {
  return (raw || '').replace(/^\uFEFF/, '').trim();
}

function decodeHtmlEntities(str: string): string {
  const txt = document.createElement('textarea');
  txt.innerHTML = str;
  return txt.value;
}

function tryDecodeDrawioPayload(raw: string): string {
  let candidate = normalizeRawText(raw);
  if (!candidate) return '';

  // Handle URL-encoded XML copied directly from app.diagrams.net (e.g. %3CmxGraphModel%3E...)
  if (candidate.startsWith('%3C') || candidate.startsWith('%3c') || /%3Cmx(file|GraphModel|Cell)/i.test(candidate)) {
    try {
      const decoded = decodeURIComponent(candidate);
      if (decoded.trim().startsWith('<')) {
        candidate = decoded.trim();
      }
    } catch {
      // try safe partial decode
      try {
        const safe = decodeURIComponent(candidate.replace(/%(?![0-9A-Fa-f]{2})/g, '%25'));
        if (safe.trim().startsWith('<')) {
          candidate = safe.trim();
        }
      } catch {
        // leave as-is
      }
    }
  }

  // Handle HTML-entity-escaped XML (e.g. &lt;mxGraphModel&gt;...)
  if (candidate.startsWith('&lt;') && /&lt;\/?(mxfile|mxGraphModel|GraphDataModel|mxCell|diagram)/i.test(candidate)) {
    const decoded = decodeHtmlEntities(candidate).trim();
    if (decoded.startsWith('<')) {
      candidate = decoded;
    }
  }

  return candidate;
}

export function looksLikeDrawioText(raw: string): boolean {
  const candidate = tryDecodeDrawioPayload(raw);
  if (!candidate) return false;
  return /^(<\?xml|<mxfile|<mxgraphmodel|<graphdatamodel|<diagram|<root|<mxcell)/i.test(candidate);
}

export function extractDrawioFromClipboard(data: DataTransfer | null): string | null {
  if (!data) return null;

  const plain = data.getData('text/plain');
  if (plain && (looksLikeDrawioText(plain) || /%3Cmx(file|GraphModel|Cell)/i.test(plain))) {
    return tryDecodeDrawioPayload(plain);
  }

  const xmlMime = data.getData('text/xml') || data.getData('application/xml');
  if (xmlMime && looksLikeDrawioText(xmlMime)) {
    return tryDecodeDrawioPayload(xmlMime);
  }

  // Handle app.diagrams.net HTML clipboard wrapper (<span data-mxgraph="..."> or embedded XML)
  const html = data.getData('text/html');
  if (html) {
    const mxAttr = html.match(/data-mxgraph=["']([^"']+)["']/i);
    if (mxAttr?.[1]) {
      const decodedAttr = decodeHtmlEntities(mxAttr[1]);
      try {
        const json = JSON.parse(decodedAttr) as { xml?: string };
        if (json?.xml && looksLikeDrawioText(json.xml)) {
          return tryDecodeDrawioPayload(json.xml);
        }
      } catch {
        if (looksLikeDrawioText(decodedAttr)) {
          return tryDecodeDrawioPayload(decodedAttr);
        }
      }
    }
    const entityMatch = html.match(/&lt;(mxfile|mxGraphModel|GraphDataModel)[\s\S]*?&lt;\/\1&gt;/i);
    if (entityMatch?.[0]) {
      return tryDecodeDrawioPayload(entityMatch[0]);
    }
    const rawMatch = html.match(/<(mxfile|mxGraphModel|GraphDataModel)[\s\S]*?<\/\1>/i);
    if (rawMatch?.[0]) {
      return tryDecodeDrawioPayload(rawMatch[0]);
    }
  }

  // Fallback for plain Kerno JSON diagram
  if (plain && plain.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(plain.trim());
      if (Array.isArray(parsed?.nodes) && Array.isArray(parsed?.edges)) {
        return plain.trim();
      }
    } catch {
      // ignore
    }
  }

  return null;
}

export function extractExcalidrawFromClipboard(data: DataTransfer | null): string | null {
  if (!data) return null;

  const custom = data.getData('excalidraw/clipboard');
  if (custom && normalizeRawText(custom)) {
    return normalizeRawText(custom);
  }

  const plain = normalizeRawText(data.getData('text/plain'));
  if (plain && (plain.startsWith('{') || plain.startsWith('['))) {
    return plain;
  }

  const html = data.getData('text/html');
  if (html) {
    const decoded = decodeHtmlEntities(html);
    const jsonMatch = decoded.match(/\{[\s\S]*"type"\s*:\s*"excalidraw(?:\/clipboard)?"[\s\S]*\}/);
    if (jsonMatch?.[0]) {
      return jsonMatch[0].trim();
    }
  }

  return null;
}

export function parseNoteImport(raw: string, filename?: string): { title: string; content: string } {
  const normalized = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  let title = filename ? titleFromFilename(filename, '') : '';
  if (!title) {
    const headingMatch = normalized.match(/^\s*#\s+(.+)$/m);
    if (headingMatch?.[1]) {
      title = headingMatch[1].trim().slice(0, 80);
    }
  }
  return {
    title: title || 'Imported Note',
    content: normalized,
  };
}

export function parseExcalidrawImport(raw: string): ImportParseResult {
  const trimmed = normalizeRawText(raw);
  if (!trimmed) {
    return { ok: false, error: 'Paste Excalidraw JSON or select an .excalidraw file.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: 'Invalid JSON format. Expected an Excalidraw .excalidraw / JSON payload.' };
  }

  if (Array.isArray(parsed)) {
    const valid = parsed.length > 0 && parsed.every((item) => item && typeof item === 'object' && 'type' in item);
    if (!valid) {
      return { ok: false, error: 'JSON array does not look like Excalidraw elements.' };
    }
    const normalized = {
      type: 'excalidraw',
      version: 2,
      source: 'kerno',
      elements: parsed,
      appState: {},
      files: {},
    };
    return {
      ok: true,
      content: JSON.stringify(normalized),
      count: parsed.length,
      summary: `${parsed.length} element${parsed.length === 1 ? '' : 's'} ready`,
      isClipboard: true,
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Expected an Excalidraw JSON object or elements array.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.elements)) {
    return { ok: false, error: 'Missing "elements" array in Excalidraw JSON.' };
  }

  const isClipboard = obj.type === 'excalidraw/clipboard';
  const normalized = {
    type: 'excalidraw',
    version: typeof obj.version === 'number' ? obj.version : 2,
    source: 'kerno',
    elements: obj.elements,
    appState: obj.appState && typeof obj.appState === 'object' ? obj.appState : {},
    files: obj.files && typeof obj.files === 'object' ? obj.files : {},
  };

  return {
    ok: true,
    content: JSON.stringify(normalized),
    count: obj.elements.length,
    summary: `${obj.elements.length} element${obj.elements.length === 1 ? '' : 's'} ready`,
    isClipboard,
  };
}

async function inflateRawBase64(base64: string): Promise<string> {
  const cleaned = base64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser cannot decompress encoded .drawio diagrams.');
  }

  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const buffer = await new Response(stream).arrayBuffer();
  const decoded = new TextDecoder('utf-8').decode(buffer);

  try {
    return decodeURIComponent(decoded);
  } catch {
    return decoded;
  }
}

function wrapMxCellsIntoModel(snippet: string): string {
  const hasRootIds = /id=["']0["']/.test(snippet) && /id=["']1["']/.test(snippet);
  if (/^<root[\s>]/i.test(snippet.trim())) {
    return `<mxGraphModel>${snippet}</mxGraphModel>`;
  }
  if (hasRootIds) {
    return `<mxGraphModel><root>${snippet}</root></mxGraphModel>`;
  }
  return `<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>${snippet}</root></mxGraphModel>`;
}

export async function parseDrawioImport(raw: string): Promise<ImportParseResult> {
  const trimmed = tryDecodeDrawioPayload(raw);
  if (!trimmed) {
    return { ok: false, error: 'Paste draw.io XML or select a .drawio / .xml file.' };
  }

  // Support legacy Kerno JSON diagram format
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { nodes?: unknown[]; edges?: unknown[] };
      if (Array.isArray(parsed?.nodes) && Array.isArray(parsed?.edges)) {
        return {
          ok: true,
          content: JSON.stringify(parsed),
          count: parsed.nodes.length,
          summary: `${parsed.nodes.length} node${parsed.nodes.length === 1 ? '' : 's'} ready`,
        };
      }
    } catch {
      return { ok: false, error: 'Invalid JSON. Expected draw.io XML (<mxfile>, <mxGraphModel>, or <mxCell>).' };
    }
    return { ok: false, error: 'JSON does not match a diagram format.' };
  }

  if (!trimmed.startsWith('<')) {
    return { ok: false, error: 'Expected draw.io XML starting with <mxfile>, <mxGraphModel>, or <mxCell>.' };
  }

  const candidateXml =
    /^<(mxCell|root)[\s>/]/i.test(trimmed)
      ? wrapMxCellsIntoModel(trimmed)
      : trimmed;

  const parser = new DOMParser();
  const doc = parser.parseFromString(candidateXml, 'text/xml');
  const parseError = doc.querySelector('parsererror');
  if (parseError) {
    if (/<mxCell/i.test(trimmed)) {
      const wrapped = wrapMxCellsIntoModel(trimmed);
      const wrappedDoc = parser.parseFromString(wrapped, 'text/xml');
      if (!wrappedDoc.querySelector('parsererror')) {
        return {
          ok: true,
          content: wrapped,
          count: 1,
          summary: '1 page ready',
        };
      }
    }
    return { ok: false, error: 'Invalid XML syntax. Please verify the copied draw.io XML.' };
  }

  const rootTag = doc.documentElement?.tagName?.toLowerCase();
  if (rootTag === 'mxfile') {
    const diagrams = Array.from(doc.querySelectorAll('mxfile > diagram'));
    if (diagrams.length === 0) {
      return { ok: false, error: 'The <mxfile> does not contain any <diagram> pages.' };
    }

    const serializer = new XMLSerializer();
    for (const diag of diagrams) {
      const existingModel = diag.querySelector('GraphDataModel, mxGraphModel');
      if (existingModel) continue;

      const compressed = (diag.textContent || '').trim();
      if (!compressed) continue;

      try {
        const inflatedXml = await inflateRawBase64(compressed);
        const innerDoc = parser.parseFromString(inflatedXml, 'text/xml');
        if (innerDoc.querySelector('parsererror') || !innerDoc.documentElement) {
          continue;
        }
        diag.textContent = '';
        diag.appendChild(doc.importNode(innerDoc.documentElement, true));
      } catch {
        return {
          ok: false,
          error: 'Could not decompress this .drawio page. Try exporting as uncompressed XML from draw.io.',
        };
      }
    }

    return {
      ok: true,
      content: serializer.serializeToString(doc.documentElement),
      count: diagrams.length,
      summary: `${diagrams.length} page${diagrams.length === 1 ? '' : 's'} ready`,
    };
  }

  if (rootTag === 'mxgraphmodel' || rootTag === 'graphdatamodel') {
    return {
      ok: true,
      content: candidateXml,
      count: 1,
      summary: '1 page ready',
    };
  }

  if (rootTag === 'diagram') {
    const existingModel = doc.querySelector('GraphDataModel, mxGraphModel');
    if (existingModel) {
      const serializer = new XMLSerializer();
      return {
        ok: true,
        content: serializer.serializeToString(existingModel),
        count: 1,
        summary: '1 page ready',
      };
    }
    const compressed = (doc.documentElement.textContent || '').trim();
    if (compressed) {
      try {
        const inflatedXml = await inflateRawBase64(compressed);
        return await parseDrawioImport(inflatedXml);
      } catch {
        return { ok: false, error: 'Could not decompress <diagram> XML payload.' };
      }
    }
  }

  const nestedModel = doc.querySelector('GraphDataModel, mxGraphModel');
  if (nestedModel) {
    const serializer = new XMLSerializer();
    return {
      ok: true,
      content: serializer.serializeToString(nestedModel),
      count: 1,
      summary: '1 page ready',
    };
  }

  return { ok: false, error: 'Unrecognized XML structure. Expected <mxfile>, <mxGraphModel>, or <mxCell>.' };
}
