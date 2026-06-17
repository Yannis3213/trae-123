import { render } from 'solid-js/web';
import { Router } from '@solidjs/router';
import { HopeProvider, createLocalStorageManager } from '@hope-ui/solid';
import App from './App';
import { AuthProvider } from './stores/auth';

const colorModeManager = createLocalStorageManager();

render(
  () => (
    <HopeProvider colorModeManager={colorModeManager}>
      <Router>
        <AuthProvider>
          <App />
        </AuthProvider>
      </Router>
    </HopeProvider>
  ),
  document.getElementById('root')!
);
