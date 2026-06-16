import { createRoot, createSignal, createEffect, onCleanup } from 'solid-js';
import App from './App.jsx';
import './styles.css';

createRoot(() => <App />, document.getElementById('root'));
