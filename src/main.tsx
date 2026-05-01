import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';

// Shim global for libraries that expect it (like protobufjs)
if (typeof window !== 'undefined') {
  (window as any).global = window;
}

import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
