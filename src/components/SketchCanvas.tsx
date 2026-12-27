import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CaptureUpdateAction,
  Excalidraw,
  MainMenu,
  THEME,
  convertToExcalidrawElements,
  getSceneVersion,
  restore,
  serializeAsJSON,
} from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
import type { AppState, BinaryFiles, ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';
import type { ExcalidrawElement, OrderedExcalidrawElement } from '@excalidraw/excalidraw/element/types';
import type { ExcalidrawElementSkeleton } from '@excalidraw/excalidraw/data/transform';
import { extractExcalidrawFromClipboard, parseExcalidrawImport } from '../utils/importHelpers';

interface SketchCanvasProps {
  content: string;
  isEditing: boolean;
  darkMode?: boolean;
  onChangeContent: (content: string) => void;
}

interface LegacyCanvasElement {
  id: string;
  type: 'rect' | 'ellipse' | 'diamond' | 'line' | 'arrow' | 'freedraw' | 'text' | 'sticky';
  x: number;
  y: number;
  width: number;
  height: number;
  strokeColor?: string;
  fillColor?: string;
  strokeWidth?: number;
  roughness?: number;
  text?: string;
  fontSize?: number;
}

interface StoredExcalidrawData {
  type?: string;
  version?: number;
  elements?: unknown[];
  appState?: Record<string, unknown>;
  files?: BinaryFiles;
}

function isNativeExcalidrawElement(el: unknown): el is ExcalidrawElement {
  return Boolean(
    el &&
      typeof el === 'object' &&
      'versionNonce' in el &&
      'seed' in el &&
      'type' in el
  );
}

function upgradeLegacyElements(legacyList: LegacyCanvasElement[]): OrderedExcalidrawElement[] {
  const skeletons: ExcalidrawElementSkeleton[] = [];
  for (const el of legacyList) {
    if (el.type === 'freedraw') continue;
    const strokeColor = el.strokeColor || '#1e293b';
    const backgroundColor = !el.fillColor || el.fillColor === 'transparent' ? 'transparent' : el.fillColor;
    const mappedType =
      el.type === 'rect' || el.type === 'sticky'
        ? 'rectangle'
        : el.type === 'ellipse'
        ? 'ellipse'
        : el.type === 'diamond'
        ? 'diamond'
        : el.type === 'arrow'
        ? 'arrow'
        : el.type === 'line'
        ? 'line'
        : 'text';

    if (mappedType === 'text') {
      skeletons.push({
        type: 'text',
        x: el.x,
        y: el.y,
        text: el.text || '',
        fontSize: el.fontSize || 18,
        strokeColor,
      });
    } else if (mappedType === 'arrow' || mappedType === 'line') {
      skeletons.push({
        type: mappedType,
        x: el.x,
        y: el.y,
        points: [
          [0, 0],
          [el.width || 80, el.height || 0],
        ],
        strokeColor,
        strokeWidth: el.strokeWidth || 2,
      });
    } else {
      skeletons.push({
        type: mappedType,
        x: el.x,
        y: el.y,
        width: Math.max(40, Math.abs(el.width || 140)),
        height: Math.max(40, Math.abs(el.height || 80)),
        strokeColor,
        backgroundColor,
        fillStyle: el.type === 'sticky' ? 'solid' : 'hachure',
        strokeWidth: el.strokeWidth || 2,
        roughness: el.roughness ?? 1,
        label: el.text
          ? {
              text: el.text,
              fontSize: el.fontSize || 15,
            }
          : undefined,
      });
    }
  }
  return convertToExcalidrawElements(skeletons) as OrderedExcalidrawElement[];
}

function parseExcalidrawContent(content: string) {
  if (!content || !content.trim()) {
    return restore({ elements: [], appState: {}, files: {} }, null, null);
  }
  try {
    const parsed = JSON.parse(content) as StoredExcalidrawData;
    const rawElements = Array.isArray(parsed?.elements) ? parsed.elements : [];

    if (rawElements.length > 0 && !isNativeExcalidrawElement(rawElements[0])) {
      const upgraded = upgradeLegacyElements(rawElements as LegacyCanvasElement[]);
      return restore({ elements: upgraded, appState: parsed.appState || {}, files: {} }, null, null);
    }

    return restore(
      {
        elements: rawElements as ExcalidrawElement[],
        appState: (parsed?.appState || {}) as Partial<AppState>,
        files: parsed?.files || {},
      },
      null,
      null
    );
  } catch {
    return restore({ elements: [], appState: {}, files: {} }, null, null);
  }
}

function computeSceneSignature(
  elements: readonly ExcalidrawElement[],
  appState?: Partial<AppState>,
  files?: BinaryFiles
): string {
  const version = getSceneVersion(elements);
  const bg = appState?.viewBackgroundColor || '';
  const grid = appState?.gridSize ?? '';
  const fileCount = files ? Object.keys(files).length : 0;
  return `${version}:${elements.length}:${bg}:${grid}:${fileCount}`;
}

export const SketchCanvas: React.FC<SketchCanvasProps> = ({
  content,
  isEditing,
  darkMode = false,
  onChangeContent,
}) => {
  const [excalidrawAPI, setExcalidrawAPI] = useState<ExcalidrawImperativeAPI | null>(null);
  const [pasteNotice, setPasteNotice] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const lastScenePointRef = useRef<{ x: number; y: number } | null>(null);
  const lastPastePointRef = useRef<{ x: number; y: number; count: number } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const showNotice = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    setPasteNotice({ text, tone });
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setPasteNotice(null), 2200);
  }, []);

  // Capture initial content once per mounted canvas instance (key={note.id} handles note switches)
  const initialRestored = useMemo(() => parseExcalidrawContent(content), []);
  const initialData = useMemo(
    () => ({
      elements: initialRestored.elements,
      appState: {
        ...initialRestored.appState,
        theme: darkMode ? THEME.DARK : THEME.LIGHT,
      },
      files: initialRestored.files,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const uiOptions = useMemo(
    () => ({
      canvasActions: {
        changeViewBackgroundColor: true,
        clearCanvas: true,
        export: { saveFileToDisk: true },
        loadScene: true,
        saveToActiveFile: false,
        toggleTheme: false,
      },
    }),
    []
  );

  const handleExcalidrawAPI = useCallback((api: ExcalidrawImperativeAPI) => {
    setExcalidrawAPI(api);
  }, []);

  const lastSignatureRef = useRef<string>(
    computeSceneSignature(initialRestored.elements, initialRestored.appState, initialRestored.files)
  );
  // Keep track of payloads emitted by this local editor so they never trigger a scene reset
  const recentLocalPayloadsRef = useRef<string[]>([content]);
  const isApplyingRemoteRef = useRef(false);
  const hasCenteredRef = useRef(false);
  const emitTimerRef = useRef<number | null>(null);
  const pendingPayloadRef = useRef<string | null>(null);

  const flushPendingEmit = useCallback(() => {
    if (emitTimerRef.current) {
      window.clearTimeout(emitTimerRef.current);
      emitTimerRef.current = null;
    }
    if (pendingPayloadRef.current !== null) {
      const payload = pendingPayloadRef.current;
      pendingPayloadRef.current = null;
      recentLocalPayloadsRef.current = [...recentLocalPayloadsRef.current.slice(-40), payload];
      onChangeContent(payload);
    }
  }, [onChangeContent]);

  useEffect(() => {
    return () => {
      flushPendingEmit();
    };
  }, [flushPendingEmit]);

  // Flush any pending draw/drag changes if user exits edit mode
  useEffect(() => {
    if (!isEditing) {
      flushPendingEmit();
    }
  }, [isEditing, flushPendingEmit]);

  // Center content nicely on first mount if canvas has elements
  useEffect(() => {
    if (!excalidrawAPI || hasCenteredRef.current) return;
    hasCenteredRef.current = true;
    if (initialRestored.elements.length > 0) {
      requestAnimationFrame(() => {
        excalidrawAPI.scrollToContent(initialRestored.elements, { fitToContent: true });
      });
    }
  }, [excalidrawAPI, initialRestored.elements]);

  // Apply only genuine remote WebSocket updates (never echo our own local edits)
  useEffect(() => {
    if (!excalidrawAPI) return;
    if (recentLocalPayloadsRef.current.includes(content)) return;

    const restored = parseExcalidrawContent(content);
    const incomingSig = computeSceneSignature(restored.elements, restored.appState, restored.files);
    if (incomingSig === lastSignatureRef.current) return;

    lastSignatureRef.current = incomingSig;
    isApplyingRemoteRef.current = true;
    excalidrawAPI.updateScene({
      elements: restored.elements,
      appState: {
        viewBackgroundColor: restored.appState.viewBackgroundColor,
        gridSize: restored.appState.gridSize,
      },
    });
    const fileEntries = Object.values(restored.files || {});
    if (fileEntries.length > 0) {
      excalidrawAPI.addFiles(fileEntries);
    }
    requestAnimationFrame(() => {
      isApplyingRemoteRef.current = false;
    });
  }, [content, excalidrawAPI]);

  const handleChange = useCallback(
    (
      elements: readonly OrderedExcalidrawElement[],
      appState: AppState,
      files: BinaryFiles
    ) => {
      if (!isEditing || isApplyingRemoteRef.current) return;

      // Wait until an active pointer draw/drag/resize interaction finishes before serializing
      const isActivelyInteracting = Boolean(
        appState.newElement ||
          appState.selectionElement ||
          appState.selectedElementsAreBeingDragged ||
          appState.isResizing ||
          appState.isRotating
      );
      if (isActivelyInteracting) return;

      const serialized = serializeAsJSON(elements, appState, files, 'local');
      const sig = computeSceneSignature(elements, appState, files);
      if (sig === lastSignatureRef.current) return;
      lastSignatureRef.current = sig;

      pendingPayloadRef.current = serialized;
      if (emitTimerRef.current) window.clearTimeout(emitTimerRef.current);
      emitTimerRef.current = window.setTimeout(() => {
        flushPendingEmit();
      }, 150);
    },
    [isEditing, flushPendingEmit]
  );

  const getElementsBoundsCenter = (elements: readonly ExcalidrawElement[]) => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const el of elements) {
      if (el.isDeleted) continue;
      if ('points' in el && Array.isArray(el.points) && el.points.length > 0) {
        for (const [px, py] of el.points) {
          const wx = el.x + px;
          const wy = el.y + py;
          if (wx < minX) minX = wx;
          if (wy < minY) minY = wy;
          if (wx > maxX) maxX = wx;
          if (wy > maxY) maxY = wy;
        }
      } else {
        const x1 = Math.min(el.x, el.x + (el.width || 0));
        const x2 = Math.max(el.x, el.x + (el.width || 0));
        const y1 = Math.min(el.y, el.y + (el.height || 0));
        const y2 = Math.max(el.y, el.y + (el.height || 0));
        if (x1 < minX) minX = x1;
        if (y1 < minY) minY = y1;
        if (x2 > maxX) maxX = x2;
        if (y2 > maxY) maxY = y2;
      }
    }

    if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;
    return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
  };

  const getUserTargetScenePoint = useCallback(() => {
    if (lastScenePointRef.current) return lastScenePointRef.current;
    if (!excalidrawAPI || !wrapperRef.current) return null;
    const rect = wrapperRef.current.getBoundingClientRect();
    const { scrollX, scrollY, zoom } = excalidrawAPI.getAppState();
    const scale = zoom?.value || 1;
    return {
      x: rect.width / 2 / scale - scrollX,
      y: rect.height / 2 / scale - scrollY,
    };
  }, [excalidrawAPI]);

  const applyImportedScene = useCallback(
    (normalizedContent: string, mode: 'replace' | 'append' = 'replace', placeAtCursor = false) => {
      if (!excalidrawAPI) return;
      const restored = parseExcalidrawContent(normalizedContent);
      const incoming = restored.elements.filter((el) => !el.isDeleted);
      if (incoming.length === 0) {
        showNotice('Clipboard contained no visible canvas elements.', 'err');
        return;
      }

      const existing = excalidrawAPI.getSceneElements();
      const hasExisting = existing.some((el) => !el.isDeleted);
      const shouldAppend = mode === 'append' && hasExisting;

      let shiftX = 0;
      let shiftY = 0;
      if (placeAtCursor) {
        const target = getUserTargetScenePoint();
        const center = getElementsBoundsCenter(incoming);
        if (target && center) {
          let cascade = 0;
          const prev = lastPastePointRef.current;
          if (prev && Math.hypot(prev.x - target.x, prev.y - target.y) < 10) {
            cascade = prev.count;
            lastPastePointRef.current = { x: target.x, y: target.y, count: Math.min(prev.count + 1, 8) };
          } else {
            lastPastePointRef.current = { x: target.x, y: target.y, count: 1 };
          }
          shiftX = target.x - center.x + cascade * 20;
          shiftY = target.y - center.y + cascade * 20;
        }
      }

      let finalElements: OrderedExcalidrawElement[];
      if (shouldAppend || placeAtCursor) {
        // Regenerate IDs on append so repeated pastes at user cursor never collide
        const idMap = new Map<string, string>();
        const groupMap = new Map<string, string>();
        const makeId = () => Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4);
        if (shouldAppend) {
          for (const el of incoming) {
            idMap.set(el.id, makeId());
            for (const gid of el.groupIds || []) {
              if (!groupMap.has(gid)) groupMap.set(gid, makeId());
            }
          }
        }
        const transformed = incoming.map((el) => {
          const id = shouldAppend ? idMap.get(el.id) || makeId() : el.id;
          return {
            ...el,
            id,
            x: el.x + shiftX,
            y: el.y + shiftY,
            versionNonce: Math.floor(Math.random() * 2147483647),
            ...(shouldAppend
              ? {
                  groupIds: (el.groupIds || []).map((gid) => groupMap.get(gid) || gid),
                  boundElements: el.boundElements
                    ? el.boundElements.map((b) => ({ ...b, id: idMap.get(b.id) || b.id }))
                    : null,
                  ...('containerId' in el && el.containerId
                    ? { containerId: idMap.get(el.containerId) || null }
                    : {}),
                  ...('frameId' in el && el.frameId
                    ? { frameId: idMap.get(el.frameId) || null }
                    : {}),
                  ...('startBinding' in el && el.startBinding
                    ? {
                        startBinding: {
                          ...el.startBinding,
                          elementId: idMap.get(el.startBinding.elementId) || el.startBinding.elementId,
                        },
                      }
                    : {}),
                  ...('endBinding' in el && el.endBinding
                    ? {
                        endBinding: {
                          ...el.endBinding,
                          elementId: idMap.get(el.endBinding.elementId) || el.endBinding.elementId,
                        },
                      }
                    : {}),
                }
              : {}),
          } as OrderedExcalidrawElement;
        });
        finalElements = (shouldAppend ? [...existing, ...transformed] : transformed) as OrderedExcalidrawElement[];
      } else {
        finalElements = restored.elements as OrderedExcalidrawElement[];
      }

      const fileEntries = Object.values(restored.files || {});
      if (fileEntries.length > 0) {
        excalidrawAPI.addFiles(fileEntries);
      }

      const currentAppState = excalidrawAPI.getAppState();
      const hasCustomBg =
        !shouldAppend && typeof restored.appState.viewBackgroundColor === 'string';
      const hasCustomGrid =
        !shouldAppend &&
        (typeof restored.appState.gridSize === 'number' || restored.appState.gridSize === null);
      const nextAppState = {
        viewBackgroundColor: hasCustomBg
          ? restored.appState.viewBackgroundColor!
          : currentAppState.viewBackgroundColor,
        gridSize: hasCustomGrid ? restored.appState.gridSize! : currentAppState.gridSize,
      };

      const mergedFiles = { ...(excalidrawAPI.getFiles() || {}), ...(restored.files || {}) };
      const serialized = serializeAsJSON(
        finalElements,
        { ...currentAppState, ...nextAppState } as AppState,
        mergedFiles,
        'local'
      );
      lastSignatureRef.current = computeSceneSignature(
        finalElements,
        { ...currentAppState, ...nextAppState },
        mergedFiles
      );

      isApplyingRemoteRef.current = true;
      excalidrawAPI.updateScene({
        elements: finalElements,
        appState: shouldAppend ? undefined : (nextAppState as AppState),
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });

      requestAnimationFrame(() => {
        // Only jump camera when replacing via full file load (keep camera steady when pasting at cursor)
        if (!placeAtCursor) {
          excalidrawAPI.scrollToContent(finalElements, { fitToContent: true });
        }
        isApplyingRemoteRef.current = false;
      });
      recentLocalPayloadsRef.current = [...recentLocalPayloadsRef.current.slice(-40), serialized];
      onChangeContent(serialized);
      showNotice(
        `${shouldAppend || placeAtCursor ? 'Pasted' : 'Loaded'} ${incoming.length} element${incoming.length === 1 ? '' : 's'}`
      );
    },
    [excalidrawAPI, getUserTargetScenePoint, onChangeContent, showNotice]
  );

  // Track user's latest pointer position inside the canvas in scene coordinates
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper || !excalidrawAPI) return;
    const updatePointer = (e: PointerEvent) => {
      const rect = wrapper.getBoundingClientRect();
      const { scrollX, scrollY, zoom } = excalidrawAPI.getAppState();
      const scale = zoom?.value || 1;
      lastScenePointRef.current = {
        x: (e.clientX - rect.left) / scale - scrollX,
        y: (e.clientY - rect.top) / scale - scrollY,
      };
    };
    wrapper.addEventListener('pointermove', updatePointer, { passive: true });
    wrapper.addEventListener('pointerdown', updatePointer, { passive: true });
    return () => {
      wrapper.removeEventListener('pointermove', updatePointer);
      wrapper.removeEventListener('pointerdown', updatePointer);
    };
  }, [excalidrawAPI]);

  // Support direct Ctrl+V / Cmd+V pasting of .excalidraw JSON payloads at user's cursor (Edit mode only)
  useEffect(() => {
    if (!isEditing) return;
    const handlePaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      const candidate = extractExcalidrawFromClipboard(e.clipboardData);
      if (!candidate) return;
      const res = parseExcalidrawImport(candidate);
      if (!res.ok) return;

      e.preventDefault();
      e.stopPropagation();
      applyImportedScene(res.content, res.isClipboard ? 'append' : 'replace', true);
    };
    window.addEventListener('paste', handlePaste, true);
    return () => window.removeEventListener('paste', handlePaste, true);
  }, [isEditing, applyImportedScene]);

  return (
    <div ref={wrapperRef} data-allow-zoom="true" className="w-full h-full relative overflow-hidden">
      <Excalidraw
        excalidrawAPI={handleExcalidrawAPI}
        initialData={initialData}
        viewModeEnabled={!isEditing}
        theme={darkMode ? THEME.DARK : THEME.LIGHT}
        onChange={handleChange}
        UIOptions={uiOptions}
      >
        <MainMenu>
          <MainMenu.DefaultItems.LoadScene />
          <MainMenu.DefaultItems.Export />
          <MainMenu.DefaultItems.SaveAsImage />
          <MainMenu.DefaultItems.ClearCanvas />
          <MainMenu.Separator />
          <MainMenu.DefaultItems.ChangeCanvasBackground />
          <MainMenu.DefaultItems.Help />
        </MainMenu>
      </Excalidraw>

      {pasteNotice && (
        <div
          role="status"
          className={`pointer-events-none absolute bottom-14 left-1/2 -translate-x-1/2 z-30 rounded-lg px-3 py-1.5 text-xs font-medium shadow-lg border ${
            pasteNotice.tone === 'err'
              ? 'bg-rose-600 text-white border-rose-500'
              : 'bg-slate-900/95 text-white border-white/15'
          }`}
        >
          {pasteNotice.text}
        </div>
      )}
    </div>
  );
};
