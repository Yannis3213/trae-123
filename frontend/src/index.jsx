import { render } from 'solid-js/web';
import { Router } from './router.jsx';
import App from './App.jsx';
import './styles/global.css';

const root = document.getElementById('root');
render(
  () => (
    <Router>
      <App />
    </Router>
  ),
  root
);
