import './app-root';

const appContainer = document.getElementById('app');
if (appContainer) {
  const appRoot = document.createElement('app-root');
  appContainer.appendChild(appRoot);
}
