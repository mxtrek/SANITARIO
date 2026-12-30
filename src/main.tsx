import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {loadCustomWebFonts} from './lib/docFonts';

loadCustomWebFonts();

createRoot(document.getElementById('root')!).render(<App />);
