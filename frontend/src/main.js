import { html, render } from 'lit';
import { getCurrentUser } from './utils/api.js';
import './pages/login-page.js';
import './pages/app-shell.js';
import './pages/dashboard-page.js';
import './pages/declaration-list-page.js';
import './pages/declaration-detail-page.js';
import './pages/batch-page.js';

function router() {
  const hash = location.hash || '#/login';
  const app = document.getElementById('app');
  const user = getCurrentUser();

  if (hash.startsWith('#/login') || !user) {
    if (!user && !hash.startsWith('#/login')) {
      location.hash = '#/login';
      return;
    }
    render(html`<login-page></login-page>`, app);
    return;
  }

  let pageContent;
  if (hash.startsWith('#/dashboard')) {
    pageContent = html`<dashboard-page></dashboard-page>`;
  } else if (hash.startsWith('#/list')) {
    pageContent = html`<declaration-list-page></declaration-list-page>`;
  } else if (hash.startsWith('#/detail/')) {
    pageContent = html`<declaration-detail-page></declaration-detail-page>`;
  } else if (hash.startsWith('#/batch')) {
    pageContent = html`<batch-page></batch-page>`;
  } else {
    pageContent = html`<dashboard-page></dashboard-page>`;
  }

  render(html`
    <app-shell>${pageContent}</app-shell>
  `, app);
}

window.addEventListener('hashchange', router);
window.addEventListener('DOMContentLoaded', router);

router();
