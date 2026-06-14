import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import './components/login-page';
import './components/app-layout';
import './styles/global.css';
import type { UserInfo } from './types';

@customElement('app-root')
export class AppRoot extends LitElement {
  @state() user: UserInfo | null = null;
  @state() loading = true;

  static styles = css`
    :host {
      display: block;
      width: 100%;
      height: 100%;
    }
  `;

  async connectedCallback() {
    super.connectedCallback();
    const token = localStorage.getItem('auth_token');
    if (token) {
      try {
        const res = await fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          this.user = await res.json();
        } else {
          localStorage.removeItem('auth_token');
        }
      } catch (_) {
        localStorage.removeItem('auth_token');
      }
    }
    this.loading = false;
  }

  handleLogin(e: CustomEvent<{ token: string; user: UserInfo }>) {
    const { token, user } = e.detail;
    localStorage.setItem('auth_token', token);
    this.user = user;
  }

  handleUserUpdated(e: CustomEvent<UserInfo>) {
    this.user = e.detail;
  }

  handleLogout() {
    localStorage.removeItem('auth_token');
    this.user = null;
  }

  render() {
    if (this.loading) {
      return html`<div style="display:flex;align-items:center;justify-content:center;height:100vh;">加载中...</div>`;
    }

    if (!this.user) {
      return html`<login-page @login=${this.handleLogin}></login-page>`;
    }

    return html`<app-layout .user=${this.user} @logout=${this.handleLogout} @user-updated=${this.handleUserUpdated}></app-layout>`;
  }
}
