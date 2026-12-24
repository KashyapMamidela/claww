import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import 'lenis/dist/lenis.css';
import './index.css';
import './world.css';
import App from './App';

const root = document.getElementById('root')!;
const app = (
  <StrictMode>
    <App />
  </StrictMode>
);
if (root.firstElementChild) hydrateRoot(root, app);
else createRoot(root).render(app); // dev server: no prerendered page
