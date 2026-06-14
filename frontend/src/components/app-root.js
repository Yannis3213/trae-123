import { LitElement, html, css } from 'lit';

export class AppRoot extends LitElement {
  static styles = css`
    :host { display: block; }
  `;
  render() {
    return html`<slot></slot>`;
  }
}

customElements.define('app-root-placeholder', AppRoot);
