import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Capture beforeinstallprompt immediately before React mounts so it is never lost
declare global {
  interface Window {
    __drishyaInstallPrompt?: Event | null;
  }
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__drishyaInstallPrompt = e;
  window.dispatchEvent(new CustomEvent('drishya:install-ready'));
});

window.addEventListener('appinstalled', () => {
  window.__drishyaInstallPrompt = null;
});

registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(<App />);
