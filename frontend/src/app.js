import { LitElement, html, css } from 'lit';
import { getUser, clearToken } from './api.js';
import './components/app-layout.js';
import './pages/login-page.js';
import './pages/settlements-page.js';
import './pages/reconciliations-page.js';
import './pages/payments-page.js';
import './pages/import-page.js';

class FreightApp extends LitElement {
  static styles = css`
    :host { display: block; min-height: 100vh; }
  `;

  static properties = {
    user: { type: Object },
    currentPage: { type: String },
    selectedId: { type: String }
  };

  constructor() {
    super();
    this.user = null;
    this.currentPage = 'settlements';
    this.selectedId = null;
  }

  firstUpdated() {
    this.user = getUser();
    window.addEventListener('auth-required', () => {
      this.user = null;
      this.currentPage = 'login';
    });
    window.addEventListener('navigate', (e) => {
      this.currentPage = e.detail.page;
      this.selectedId = e.detail.id || null;
    });
    window.addEventListener('view-detail', (e) => {
      this.selectedId = e.detail.id;
    });
    window.addEventListener('close-detail', () => {
      this.selectedId = null;
    });
    window.addEventListener('login-success', (e) => {
      this.user = e.detail.user;
      this.currentPage = 'settlements';
    });
    window.addEventListener('logout', () => {
      clearToken();
      this.user = null;
      this.currentPage = 'login';
    });
  }

  render() {
    if (!this.user) {
      return html`<login-page></login-page>`;
    }

    return html`
      <app-layout .user=${this.user} .currentPage=${this.currentPage}>
        ${this.currentPage === 'settlements' ? html`<settlements-page .selectedId=${this.selectedId}></settlements-page>` : ''}
        ${this.currentPage === 'reconciliations' ? html`<reconciliations-page .selectedId=${this.selectedId}></reconciliations-page>` : ''}
        ${this.currentPage === 'payments' ? html`<payments-page .selectedId=${this.selectedId}></payments-page>` : ''}
        ${this.currentPage === 'import' ? html`<import-page></import-page>` : ''}
      </app-layout>
    `;
  }
}

customElements.define('freight-app', FreightApp);
