import { createRoot } from 'react-dom/client';
import type { AppApi } from '../app/api.ts';
import { App } from './App.tsx';
import './style.css';

declare global {
  interface Window {
    siteMonitor: AppApi;
  }
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<App />);
