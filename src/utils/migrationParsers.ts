import JSZip from 'jszip';
import type { MigrationSource } from '../types';

export interface ParsedMigrationPage {
  id: string;
  title: string;
  folderPath: string[];
  content: string;
  tags: string[];
  sourcePath: string;
  format: 'markdown' | 'csv' | 'html' | 'mhtml' | 'text';
  charCount: number;
}

export interface MigrationParseResult {
  source: MigrationSource;
  pages: ParsedMigrationPage[];
  skippedFiles: string[];
  warnings: string[];
  sourceFileName: string;
  suggestedWorkspaceName: string;
}

const MAX_ARCHIVE_BYTES = 500 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 15000;
const MAX_SINGLE_FILE_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_TEXT_BYTES = 25 * 1024 * 1024;
const MAX_PAGES = 2000;
const MAX_FOLDER_DEPTH = 8;

const NOTION_EXTS = new Set(['md', 'markdown', 'csv', 'html', 'htm', 'txt']);
const ONENOTE_EXTS = new Set(['html', 'htm', 'mht', 'mhtml', 'txt', 'md']);

// Notion appends a 32-char hex ID (e.g. "Page Title 1a2b3c4d5e6f78901234567890abcdef")
const NOTION_UUID_SUFFIX_RE = /\s+[0-9a-f]{32}$/i;
const NOTION_HYPHEN_UUID_RE = /\s+[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  if (idx === -1 || idx === name.length - 1) return '';
  return name.slice(idx + 1).toLowerCase();
}

function stripExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  if (idx <= 0) return name;
  return name.slice(0, idx);
}

function sanitizePathSegments(rawPath: string): string[] | null {
  if (!rawPath || rawPath.includes('\0')) return null;
  const normalized = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = normalized.split('/');
  const safe: string[] = [];
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed || trimmed === '.') continue;
    if (trimmed === '..') return null;
    if (trimmed === '__MACOSX') return null;
    if (trimmed.startsWith('._')) return null;
    safe.push(trimmed);
  }
  return safe.length > 0 ? safe : null;
}

function cleanNotionName(raw: string): string {
  return raw
    .replace(NOTION_UUID_SUFFIX_RE, '')
    .replace(NOTION_HYPHEN_UUID_RE, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanOneNoteName(raw: string): string {
  return raw
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isSafeUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('#')) return true;
  try {
    const parsed = new URL(trimmed, 'https://example.invalid');
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

function decodeQuotedPrintable(input: string): Uint8Array {
  const cleaned = input.replace(/=\r?\n/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === '=' && i + 2 < cleaned.length) {
      const hex = cleaned.slice(i + 1, i + 3);
      if (/^[0-9a-fA-F]{2}$/.test(hex)) {
        bytes.push(parseInt(hex, 16));
        i += 2;
        continue;
      }
    }
    bytes.push(cleaned.charCodeAt(i) & 0xff);
  }
  return new Uint8Array(bytes);
}

function decodeBase64ToBytes(input: string): Uint8Array {
  const cleaned = input.replace(/\s+/g, '');
  try {
    const bin = atob(cleaned);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  } catch {
    return new Uint8Array(0);
  }
}

function decodeBytesWithCharset(bytes: Uint8Array, charset: string): string {
  const safeCharset = charset.trim().toLowerCase() || 'utf-8';
  try {
    return new TextDecoder(safeCharset).decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

/**
 * Decodes OneNote / browser .mht / .mhtml MIME multipart exports into HTML text.
 */
function extractHtmlFromMhtml(raw: string): { html: string; titleHint?: string } {
  const subjectMatch = raw.match(/^Subject:\s*(.+)$/im);
  const titleHint = subjectMatch?.[1]?.trim();

  const boundaryMatch = raw.match(/boundary=(?:"([^"]+)"|([^\s;]+))/i);
  if (!boundaryMatch) {
    // Fallback: single-part quoted-printable HTML
    if (/content-transfer-encoding:\s*quoted-printable/i.test(raw)) {
      const bodyIdx = raw.search(/\r?\n\r?\n/);
      if (bodyIdx !== -1) {
        const body = raw.slice(bodyIdx).replace(/^\r?\n\r?\n/, '');
        return { html: decodeBytesWithCharset(decodeQuotedPrintable(body), 'utf-8'), titleHint };
      }
    }
    return { html: raw, titleHint };
  }

  const boundary = boundaryMatch[1] || boundaryMatch[2];
  const parts = raw.split(`--${boundary}`);
  for (const part of parts) {
    if (!part.trim() || part.trim() === '--') continue;
    const sepMatch = part.match(/\r?\n\r?\n/);
    if (!sepMatch || sepMatch.index === undefined) continue;
    const headers = part.slice(0, sepMatch.index);
    const body = part.slice(sepMatch.index + sepMatch[0].length);

    if (!/content-type:\s*text\/html/i.test(headers)) continue;

    const charsetMatch = headers.match(/charset=(?:"([^"]+)"|([^\s;]+))/i);
    const charset = charsetMatch ? charsetMatch[1] || charsetMatch[2] : 'utf-8';
    const encodingMatch = headers.match(/content-transfer-encoding:\s*([^\s;]+)/i);
    const encoding = encodingMatch ? encodingMatch[1].toLowerCase() : '';

    if (encoding === 'quoted-printable') {
      return { html: decodeBytesWithCharset(decodeQuotedPrintable(body), charset), titleHint };
    }
    if (encoding === 'base64') {
      return { html: decodeBytesWithCharset(decodeBase64ToBytes(body), charset), titleHint };
    }
    return { html: body, titleHint };
  }

  return { html: raw, titleHint };
}

/**
 * Safely converts untrusted HTML into clean Markdown using an inert DOMParser document.
 * Never injects HTML into the live DOM and rejects unsafe URL schemes.
 */
function htmlToMarkdown(html: string, source: MigrationSource): {
  title?: string;
  markdown: string;
  tags: string[];
} {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  // Remove dangerous or non-content elements immediately
  doc
    .querySelectorAll('script, style, noscript, iframe, object, embed, svg, form, meta, link')
    .forEach((el) => el.remove());

  const titleTag = doc.querySelector('title')?.textContent?.trim();
  const firstH1 = doc.querySelector('h1')?.textContent?.trim();
  const tags: string[] = [];

  const renderInline = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return (node.textContent || '').replace(/\r?\n/g, ' ');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === 'br') return '\n';
    if (tag === 'input') {
      const input = el as HTMLInputElement;
      if (input.type === 'checkbox') {
        return input.checked ? '[x] ' : '[ ] ';
      }
      return '';
    }

    const inner = Array.from(el.childNodes).map(renderInline).join('');

    if (tag === 'strong' || tag === 'b') {
      const t = inner.trim();
      return t ? `**${t}**` : '';
    }
    if (tag === 'em' || tag === 'i') {
      const t = inner.trim();
      return t ? `*${t}*` : '';
    }
    if (tag === 'del' || tag === 's' || tag === 'strike') {
      const t = inner.trim();
      return t ? `~~${t}~~` : '';
    }
    if (tag === 'code' && el.parentElement?.tagName.toLowerCase() !== 'pre') {
      const t = inner.replace(/`/g, "'").trim();
      return t ? `\`${t}\`` : '';
    }
    if (tag === 'a') {
      const href = el.getAttribute('href') || '';
      const label = inner.trim() || href;
      if (!label) return '';
      if (isSafeUrl(href) && (href.startsWith('http://') || href.startsWith('https://') || href.startsWith('mailto:'))) {
        return `[${label}](${href})`;
      }
      return label;
    }
    if (tag === 'img') {
      const alt = el.getAttribute('alt')?.trim();
      return alt ? `[Image: ${alt}]` : '';
    }

    return inner;
  };

  const renderTable = (table: HTMLElement): string => {
    const rows = Array.from(table.querySelectorAll('tr')).map((tr) =>
      Array.from(tr.querySelectorAll('th, td')).map((cell) =>
        renderInline(cell).replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim()
      )
    );
    const nonEmpty = rows.filter((r) => r.length > 0 && r.some((c) => c.length > 0));
    if (nonEmpty.length === 0) return '';
    const colCount = Math.max(...nonEmpty.map((r) => r.length));
    const pad = (r: string[]) => {
      const out = [...r];
      while (out.length < colCount) out.push('');
      return `| ${out.join(' | ')} |`;
    };
    const header = pad(nonEmpty[0]);
    const divider = `| ${Array(colCount).fill('---').join(' | ')} |`;
    const body = nonEmpty.slice(1).map(pad);
    return [header, divider, ...body].join('\n');
  };

  const renderList = (listEl: HTMLElement, ordered: boolean, depth: number): string => {
    const lines: string[] = [];
    const indent = '  '.repeat(depth);
    let idx = 1;
    for (const child of Array.from(listEl.children)) {
      if (child.tagName.toLowerCase() !== 'li') continue;
      const li = child as HTMLElement;
      const nestedLists = Array.from(li.children).filter((c) => {
        const t = c.tagName.toLowerCase();
        return t === 'ul' || t === 'ol';
      }) as HTMLElement[];

      // Extract direct content without nested list text
      const inlineParts: string[] = [];
      for (const node of Array.from(li.childNodes)) {
        if (node.nodeType === Node.ELEMENT_NODE) {
          const nt = (node as HTMLElement).tagName.toLowerCase();
          if (nt === 'ul' || nt === 'ol') continue;
        }
        inlineParts.push(renderInline(node));
      }
      const text = inlineParts.join('').replace(/\s+/g, ' ').trim();
      const bullet = text.startsWith('[ ] ') || text.startsWith('[x] ') ? '- ' : ordered ? `${idx}. ` : '- ';
      if (text) {
        lines.push(`${indent}${bullet}${text}`);
      }
      for (const nested of nestedLists) {
        lines.push(renderList(nested, nested.tagName.toLowerCase() === 'ol', depth + 1));
      }
      idx++;
    }
    return lines.join('\n');
  };

  const renderBlock = (node: Node): string[] => {
    if (node.nodeType === Node.TEXT_NODE) {
      const t = (node.textContent || '').replace(/\s+/g, ' ').trim();
      return t ? [t] : [];
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return [];
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (/^h[1-6]$/.test(tag)) {
      const level = Number(tag[1]);
      const text = renderInline(el).replace(/\s+/g, ' ').trim();
      return text ? [`${'#'.repeat(level)} ${text}`] : [];
    }
    if (tag === 'pre') {
      const code = el.textContent || '';
      return [`\`\`\`\n${code.replace(/\n$/, '')}\n\`\`\``];
    }
    if (tag === 'blockquote') {
      const inner = Array.from(el.childNodes).flatMap(renderBlock).join('\n');
      if (!inner.trim()) return [];
      return [
        inner
          .split('\n')
          .map((l) => `> ${l}`)
          .join('\n'),
      ];
    }
    if (tag === 'ul') {
      const listMd = renderList(el, false, 0);
      return listMd ? [listMd] : [];
    }
    if (tag === 'ol') {
      const listMd = renderList(el, true, 0);
      return listMd ? [listMd] : [];
    }
    if (tag === 'table') {
      // Notion HTML exports put page properties in a table with class "properties"
      if (source === 'notion' && el.classList.contains('properties')) {
        const propLines: string[] = [];
        for (const row of Array.from(el.querySelectorAll('tr'))) {
          const key = row.querySelector('th')?.textContent?.trim();
          const valEl = row.querySelector('td');
          const val = valEl ? renderInline(valEl).replace(/\s+/g, ' ').trim() : '';
          if (key && val) {
            propLines.push(`- **${key}**: ${val}`);
            if (/^tags?$/i.test(key)) {
              for (const t of val.split(/[,;]/)) {
                const clean = t.trim().slice(0, 32);
                if (clean && !tags.includes(clean)) tags.push(clean);
              }
            }
          }
        }
        return propLines.length ? [propLines.join('\n')] : [];
      }
      const tbl = renderTable(el);
      return tbl ? [tbl] : [];
    }
    if (tag === 'hr') return ['---'];
    if (tag === 'p') {
      const txt = renderInline(el).replace(/[ \t]+\n/g, '\n').trim();
      return txt ? [txt] : [];
    }

    // Check OneNote to-do attribute tags (e.g. data-tag="to-do" or "to-do:completed")
    if (source === 'onenote') {
      const dataTag = el.getAttribute('data-tag') || '';
      if (dataTag.includes('to-do')) {
        const checked = dataTag.includes('completed');
        const txt = renderInline(el).replace(/\s+/g, ' ').trim();
        return txt ? [`- [${checked ? 'x' : ' '}] ${txt}`] : [];
      }
    }

    // Generic container (div, section, article, main, header, body)
    const hasBlockChildren = Array.from(el.children).some((c) =>
      ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'table', 'pre', 'blockquote', 'hr', 'section', 'article'].includes(
        c.tagName.toLowerCase()
      )
    );
    if (hasBlockChildren) {
      return Array.from(el.childNodes).flatMap(renderBlock);
    }
    const inlineTxt = renderInline(el).replace(/[ \t]+\n/g, '\n').trim();
    return inlineTxt ? [inlineTxt] : [];
  };

  const blocks = Array.from(doc.body.childNodes).flatMap(renderBlock);
  const markdown = blocks.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
  const title = firstH1 || (titleTag && titleTag !== 'Document' ? titleTag : undefined);

  return { title, markdown, tags: tags.slice(0, 20) };
}

/**
 * Converts a CSV string into a clean Markdown table.
 */
function csvToMarkdownTable(csvText: string): string {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const text = csvText.replace(/^\uFEFF/, '');

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);

  if (rows.length === 0) return '';
  const maxCols = Math.max(...rows.map((r) => r.length));
  const safeCell = (s: string) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  const formatRow = (r: string[]) => {
    const padded = [...r];
    while (padded.length < maxCols) padded.push('');
    return `| ${padded.map(safeCell).join(' | ')} |`;
  };

  const limitedRows = rows.slice(0, 500);
  const lines = [
    formatRow(limitedRows[0]),
    `| ${Array(maxCols).fill('---').join(' | ')} |`,
    ...limitedRows.slice(1).map(formatRow),
  ];
  if (rows.length > 500) {
    lines.push(`\n*Showing first 500 of ${rows.length} rows.*`);
  }
  return lines.join('\n');
}

/**
 * Extracts Notion frontmatter / top property tags and rewrites relative .md links to [[Wikilinks]].
 */
function normalizeNotionMarkdown(raw: string): { title?: string; content: string; tags: string[] } {
  let text = raw.replace(/\r\n/g, '\n').replace(/^\uFEFF/, '');
  const tags: string[] = [];
  let title: string | undefined;

  // Strip YAML frontmatter if present and pull title/tags
  const fmMatch = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (fmMatch) {
    const fm = fmMatch[1];
    const titleMatch = fm.match(/^title:\s*(.+)$/im);
    if (titleMatch) title = titleMatch[1].replace(/^["']|["']$/g, '').trim();
    const tagsMatch = fm.match(/^tags?:\s*(.+)$/im);
    if (tagsMatch) {
      const rawTagVal = tagsMatch[1].replace(/^\[|\]$/g, '');
      for (const t of rawTagVal.split(',')) {
        const clean = t.replace(/^["']|["']$/g, '').trim().slice(0, 32);
        if (clean && !tags.includes(clean)) tags.push(clean);
      }
    }
    text = text.slice(fmMatch[0].length).trimStart();
  }

  // Pull first H1 heading if present
  const h1Match = text.match(/^#\s+(.+)$/m);
  if (!title && h1Match) {
    title = h1Match[1].trim();
  }

  // Check Notion inline header metadata lines ("Tags: a, b") near top
  const topLines = text.split('\n').slice(0, 12);
  for (const line of topLines) {
    const propMatch = line.match(/^Tags?:\s*(.+)$/i);
    if (propMatch) {
      for (const t of propMatch[1].split(',')) {
        const clean = t.trim().slice(0, 32);
        if (clean && !tags.includes(clean)) tags.push(clean);
      }
    }
  }

  // Rewrite relative Notion markdown page links `[Label](path/Page%20<32hex>.md)` to `[[Label]]`
  text = text.replace(/\[([^\]]+)\]\(([^)]+\.md(?:#[^)]*)?)\)/gi, (full, label: string, href: string) => {
    const trimmedHref = href.trim();
    if (/^https?:\/\//i.test(trimmedHref)) return full;
    let decoded = trimmedHref;
    try {
      decoded = decodeURIComponent(trimmedHref);
    } catch {
      // keep raw
    }
    const base = decoded.split('/').pop() || decoded;
    const withoutHash = base.split('#')[0];
    const cleanTarget = cleanNotionName(stripExtension(withoutHash));
    if (!cleanTarget) return label;
    return `[[${cleanTarget}]]`;
  });

  // Strip unsafe link schemes (javascript:, vbscript:, data:)
  text = text.replace(/\[([^\]]+)\]\(\s*(?:javascript|vbscript|data):[^)]*\)/gi, '$1');

  return { title, content: text.trim(), tags: tags.slice(0, 20) };
}

function makePageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `mig-${Math.random().toString(36).slice(2, 11)}-${Date.now()}`;
}

interface RawExtractedEntry {
  segments: string[];
  ext: string;
  content: string;
}

async function extractEntriesFromZip(
  data: ArrayBuffer,
  allowedExts: Set<string>,
  skippedFiles: string[],
  warnings: string[],
  budget: { entries: number; totalBytes: number; nestedDepth: number }
): Promise<RawExtractedEntry[]> {
  const zip = await JSZip.loadAsync(data);
  const results: RawExtractedEntry[] = [];
  const names = Object.keys(zip.files);

  for (const rawName of names) {
    budget.entries++;
    if (budget.entries > MAX_ZIP_ENTRIES) {
      warnings.push(`Archive contains more than ${MAX_ZIP_ENTRIES} entries; remaining entries were skipped.`);
      break;
    }
    const entry = zip.files[rawName];
    if (entry.dir) continue;

    const segments = sanitizePathSegments(rawName);
    if (!segments) {
      continue;
    }
    const fileName = segments[segments.length - 1];
    const ext = getExtension(fileName);

    // Handle Notion's nested Export-*.zip inside outer Export-*.zip (max depth 2)
    if (ext === 'zip' && budget.nestedDepth < 2) {
      try {
        const innerBuf = await entry.async('arraybuffer');
        if (innerBuf.byteLength <= MAX_ARCHIVE_BYTES) {
          const innerEntries = await extractEntriesFromZip(innerBuf, allowedExts, skippedFiles, warnings, {
            entries: budget.entries,
            totalBytes: budget.totalBytes,
            nestedDepth: budget.nestedDepth + 1,
          });
          results.push(...innerEntries);
          budget.entries += innerEntries.length;
        } else {
          skippedFiles.push(segments.join('/'));
        }
      } catch {
        skippedFiles.push(segments.join('/'));
      }
      continue;
    }

    if (!allowedExts.has(ext)) {
      skippedFiles.push(segments.join('/'));
      continue;
    }

    try {
      const buf = await entry.async('uint8array');
      if (buf.byteLength > MAX_SINGLE_FILE_BYTES) {
        warnings.push(`Skipped "${fileName}" because it exceeds the 2 MB single-page limit.`);
        skippedFiles.push(segments.join('/'));
        continue;
      }
      budget.totalBytes += buf.byteLength;
      if (budget.totalBytes > MAX_TOTAL_TEXT_BYTES) {
        warnings.push('Reached the 25 MB extracted text safety limit; remaining files were skipped.');
        break;
      }
      const text = new TextDecoder('utf-8').decode(buf);
      results.push({ segments, ext, content: text });
    } catch {
      skippedFiles.push(segments.join('/'));
    }
  }

  return results;
}

export async function parseMigrationFiles(
  fileList: File[],
  source: MigrationSource
): Promise<MigrationParseResult> {
  const allowedExts = source === 'notion' ? NOTION_EXTS : ONENOTE_EXTS;
  const skippedFiles: string[] = [];
  const warnings: string[] = [];
  const rawEntries: RawExtractedEntry[] = [];
  const budget = { entries: 0, totalBytes: 0, nestedDepth: 0 };

  for (const file of fileList) {
    if (file.size > MAX_ARCHIVE_BYTES) {
      warnings.push(`Skipped "${file.name}" because it exceeds the 500 MB archive limit.`);
      skippedFiles.push(file.name);
      continue;
    }
    const ext = getExtension(file.name);
    if (ext === 'zip') {
      try {
        const buf = await file.arrayBuffer();
        const extracted = await extractEntriesFromZip(buf, allowedExts, skippedFiles, warnings, budget);
        rawEntries.push(...extracted);
      } catch {
        warnings.push(`Could not read ZIP archive "${file.name}". Please ensure it is a valid, unencrypted export.`);
        skippedFiles.push(file.name);
      }
      continue;
    }

    if (!allowedExts.has(ext)) {
      skippedFiles.push(file.name);
      continue;
    }

    if (file.size > MAX_SINGLE_FILE_BYTES) {
      warnings.push(`Skipped "${file.name}" because it exceeds the 2 MB single-page limit.`);
      skippedFiles.push(file.name);
      continue;
    }

    const text = await file.text();
    const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    const segments = sanitizePathSegments(relPath) || [file.name];
    rawEntries.push({ segments, ext, content: text });
  }

  // Strip a single common top-level wrapper folder (e.g. "Export-9f2a.../" or "MyNotebook/")
  const nonRootFolders = rawEntries.filter((e) => e.segments.length > 1);
  let stripTopFolder = false;
  if (rawEntries.length > 0 && nonRootFolders.length === rawEntries.length) {
    const firstRoot = rawEntries[0].segments[0];
    if (rawEntries.every((e) => e.segments[0] === firstRoot)) {
      stripTopFolder = true;
    }
  }

  const pages: ParsedMigrationPage[] = [];
  for (const entry of rawEntries) {
    if (pages.length >= MAX_PAGES) {
      warnings.push(`Only the first ${MAX_PAGES} pages were loaded for this batch.`);
      break;
    }

    const pathSegs = stripTopFolder ? entry.segments.slice(1) : entry.segments;
    const fileName = pathSegs[pathSegs.length - 1];
    const folderSegs = pathSegs
      .slice(0, -1)
      .map((s) => (source === 'notion' ? cleanNotionName(s) : cleanOneNoteName(s)))
      .filter(Boolean)
      .slice(0, MAX_FOLDER_DEPTH);

    const cleanFileTitle =
      source === 'notion'
        ? cleanNotionName(stripExtension(fileName))
        : cleanOneNoteName(stripExtension(fileName));

    let title = cleanFileTitle || 'Imported Page';
    let markdown = '';
    let tags: string[] = [];
    let format: ParsedMigrationPage['format'] = 'text';

    if (entry.ext === 'md' || entry.ext === 'markdown') {
      format = 'markdown';
      if (source === 'notion') {
        const normalized = normalizeNotionMarkdown(entry.content);
        markdown = normalized.content;
        tags = normalized.tags;
        if (normalized.title && (!cleanFileTitle || cleanFileTitle.length < 3)) {
          title = normalized.title;
        }
      } else {
        markdown = entry.content.replace(/\r\n/g, '\n').trim();
      }
    } else if (entry.ext === 'csv') {
      format = 'csv';
      const table = csvToMarkdownTable(entry.content);
      markdown = table ? `# ${title}\n\n${table}` : '';
    } else if (entry.ext === 'mht' || entry.ext === 'mhtml') {
      format = 'mhtml';
      const decoded = extractHtmlFromMhtml(entry.content);
      const converted = htmlToMarkdown(decoded.html, source);
      markdown = converted.markdown;
      tags = converted.tags;
      if (decoded.titleHint && (!cleanFileTitle || /^page\s*\d*$/i.test(cleanFileTitle))) {
        title = cleanOneNoteName(decoded.titleHint);
      } else if (converted.title && (!cleanFileTitle || /^page\s*\d*$/i.test(cleanFileTitle))) {
        title = cleanOneNoteName(converted.title);
      }
    } else if (entry.ext === 'html' || entry.ext === 'htm') {
      format = 'html';
      const converted = htmlToMarkdown(entry.content, source);
      markdown = converted.markdown;
      tags = converted.tags;
      if (converted.title && (!cleanFileTitle || /^page\s*\d*$/i.test(cleanFileTitle))) {
        title = source === 'notion' ? cleanNotionName(converted.title) : cleanOneNoteName(converted.title);
      }
    } else {
      format = 'text';
      markdown = entry.content.replace(/\r\n/g, '\n').trim();
    }

    if (!markdown.trim()) {
      skippedFiles.push(entry.segments.join('/'));
      continue;
    }

    // Ensure a readable H1 heading isn't missing for plain text imports
    const content = markdown.slice(0, 490_000);

    pages.push({
      id: makePageId(),
      title: title.slice(0, 140),
      folderPath: folderSegs,
      content,
      tags,
      sourcePath: entry.segments.join('/'),
      format,
      charCount: content.length,
    });
  }

  // Sort alphabetically by folder path then title for clean preview
  pages.sort((a, b) => {
    const fa = a.folderPath.join('/');
    const fb = b.folderPath.join('/');
    if (fa !== fb) return fa.localeCompare(fb);
    return a.title.localeCompare(b.title);
  });

  const primaryName = fileList[0]?.name || '';
  const suggestedWorkspaceName =
    source === 'notion' ? 'Notion Import' : 'OneNote Import';

  return {
    source,
    pages,
    skippedFiles,
    warnings,
    sourceFileName:
      fileList.length === 1 ? primaryName : `${fileList.length} files (${primaryName}…)`,
    suggestedWorkspaceName,
  };
}
