import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

(window as unknown as { EXCALIDRAW_ASSET_PATH?: string }).EXCALIDRAW_ASSET_PATH = '/excalidraw-assets/';

const isMobileViewport = () => window.matchMedia('(max-width: 767px)').matches;
const isInsideZoomable = (target: EventTarget | null) =>
  target instanceof Element && Boolean(target.closest('[data-allow-zoom="true"]'));

document.addEventListener(
  'gesturestart',
  (e) => {
    if (isMobileViewport() && !isInsideZoomable(e.target)) {
      e.preventDefault();
    }
  },
  { passive: false }
);

document.addEventListener(
  'gesturechange',
  (e) => {
    if (isMobileViewport() && !isInsideZoomable(e.target)) {
      e.preventDefault();
    }
  },
  { passive: false }
);

document.addEventListener(
  'gestureend',
  (e) => {
    if (isMobileViewport() && !isInsideZoomable(e.target)) {
      e.preventDefault();
    }
  },
  { passive: false }
);

document.addEventListener(
  'touchmove',
  (e) => {
    if (isMobileViewport() && e.touches.length > 1 && !isInsideZoomable(e.target)) {
      e.preventDefault();
    }
  },
  { passive: false }
);

document.addEventListener(
  'wheel',
  (e) => {
    if (isMobileViewport() && (e.ctrlKey || e.metaKey) && !isInsideZoomable(e.target)) {
      e.preventDefault();
    }
  },
  { passive: false }
);

let lastTouchEndAt = 0;
let lastTouchTarget: EventTarget | null = null;
const isInteractiveTarget = (target: EventTarget | null) =>
  target instanceof Element &&
  Boolean(target.closest('button, a, input, select, textarea, label, [role="button"], [role="menuitem"], [role="switch"], [contenteditable="true"]'));

document.addEventListener(
  'touchend',
  (e) => {
    if (!isMobileViewport() || isInsideZoomable(e.target)) return;
    const now = Date.now();
    if (
      now - lastTouchEndAt <= 300 &&
      lastTouchTarget === e.target &&
      !isInteractiveTarget(e.target)
    ) {
      e.preventDefault();
    }
    lastTouchEndAt = now;
    lastTouchTarget = e.target;
  },
  { passive: false }
);

createRoot(document.getElementById('root')!).render(<App />);
