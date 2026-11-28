import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { enableTheme } from './api';
import './styles.css';

const root = createRoot(document.getElementById('root')!);
const render = () => root.render(<StrictMode><App /></StrictMode>);

// Render even if the theme fails to load: tokens have light fallbacks in styles.css.
enableTheme().then(render, render);
