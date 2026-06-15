import { render } from 'solid-js/web';
import { AppProvider } from './store';
import App from './App';
import './index.css';

render(() => (
  <AppProvider>
    <App />
  </AppProvider>
), document.getElementById('root'));
