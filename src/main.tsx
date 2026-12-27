import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

(window as unknown as { EXCALIDRAW_ASSET_PATH?: string }).EXCALIDRAW_ASSET_PATH = '/excalidraw-assets/';

createRoot(document.getElementById('root')!).render(<App />);
