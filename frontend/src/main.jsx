import { createRoot } from 'solid-js';
import App from './App.jsx';
import './styles.css';

const rootEl = document.getElementById('root');
if (!rootEl) {
  document.body.innerHTML = '<div id="root"></div>';
}

createRoot(() => <App />, document.getElementById('root'));
