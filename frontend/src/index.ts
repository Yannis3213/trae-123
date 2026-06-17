import './styles/global.css';
import { authStore } from './context/auth-context';
import './components/app-shell';
import './pages/login-page';
import './pages/order-list';
import './pages/order-detail';
import './pages/batch-import';
import './pages/offline-ledger';
import './components/status-badge';
import './components/modal-dialog';

class AppRoot extends HTMLElement {
  connectedCallback() {
    this.render();
    this.handleRoute();
    window.addEventListener('hashchange', () => this.handleRoute());
  }

  private render() {
    this.innerHTML = `
      <app-shell>
        <div id="page-container"></div>
      </app-shell>
    `;
  }

  private handleRoute() {
    const hash = window.location.hash || '#/';
    const pageContainer = this.querySelector('#page-container');
    if (!pageContainer) return;

    const isLoggedIn = authStore.isLoggedIn();
    const isLoginPage = hash.startsWith('#/login');

    if (!isLoggedIn && !isLoginPage) {
      window.location.hash = '#/login';
      return;
    }

    if (isLoggedIn && isLoginPage) {
      window.location.hash = '#/';
      return;
    }

    let pageElement: HTMLElement | null = null;

    if (hash.startsWith('#/login')) {
      pageElement = document.createElement('login-page');
    } else if (hash.startsWith('#/orders/')) {
      const id = hash.split('/')[2];
      pageElement = document.createElement('order-detail');
      (pageElement as any).orderId = parseInt(id);
    } else if (hash.startsWith('#/orders') || hash === '#/') {
      pageElement = document.createElement('order-list');
    } else if (hash.startsWith('#/import')) {
      pageElement = document.createElement('batch-import');
    } else if (hash.startsWith('#/ledger')) {
      pageElement = document.createElement('offline-ledger');
    } else {
      pageElement = document.createElement('order-list');
    }

    pageContainer.innerHTML = '';
    if (pageElement) {
      pageContainer.appendChild(pageElement);
    }
  }
}

customElements.define('app-root', AppRoot);
