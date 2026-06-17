import { LitElement, html } from 'lit';
import { api } from './utils/api.js';
import './components/app-root.js';

window.addEventListener('auth-required', () => {
  api.clearAuth();
  if (window.location.hash !== '#/login') {
    window.location.hash = '#/login';
  }
});

class AppMain extends LitElement {
  createRenderRoot() {
    return this;
  }

  render() {
    return html`<app-root></app-root>`;
  }
}

customElements.define('app-main', AppMain);
