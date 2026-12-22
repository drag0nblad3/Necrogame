import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {preloadSculpts} from './engine/bakedSculpts';
import './index.css';

// Give the miniatures a moment to load, but never hold the game back on a slow connection
await Promise.race([
  preloadSculpts().catch((e) => console.warn('Sculpts unavailable, using generated models', e)),
  new Promise((done) => setTimeout(done, 4000)),
]);

createRoot(document.getElementById('root')!).render(<App />);
