import { createRoot } from 'react-dom/client';
import { App, Net } from './App.tsx';
import './styles/base.css';
import './styles/parts.css';
import './styles/screens.css';

createRoot(document.getElementById('root')!).render(<Net><App /></Net>);
