import { html, css, LitElement } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { authStore } from './store/auth';
import './components/login-page';
import './components/app-layout';

@customElement('app-root')
export class AppRoot extends LitElement {
  @state()
  private isAuthenticated = authStore.isAuthenticated();

  static styles = css`
    :host {
      display: block;
      min-height: 100vh;
      background: #f5f7fa;
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    authStore.subscribe(() => {
      this.isAuthenticated = authStore.isAuthenticated();
    });
  }

  render() {
    if (!this.isAuthenticated) {
      return html`<login-page></login-page>`;
    }
    return html`<app-layout></app-layout>`;
  }
}
