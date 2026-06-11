import { LitElement, html, css } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { attachmentApi } from '../utils/api';

@customElement('evidence-upload')
export class EvidenceUpload extends LitElement {
  @property({ type: Array })
  value: string[] = [];

  @property({ type: Number })
  inspectionId: number | null = null;

  @property({ type: String })
  evidenceType: string = '登记证据';

  @state()
  private uploading = false;

  static styles = css`
    .upload-container {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .upload-area {
      border: 2px dashed #dcdfe6;
      border-radius: 6px;
      padding: 24px;
      text-align: center;
      cursor: pointer;
      transition: all 0.3s;
      background: #fafafa;
    }
    .upload-area:hover {
      border-color: #409eff;
      background: #ecf5ff;
    }
    .upload-area.uploading {
      cursor: not-allowed;
      opacity: 0.6;
    }
    .upload-icon {
      font-size: 32px;
      color: #c0c4cc;
      margin-bottom: 8px;
    }
    .upload-text {
      color: #606266;
      font-size: 14px;
    }
    .file-list {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }
    .file-item {
      position: relative;
      width: 100px;
      height: 100px;
      border-radius: 6px;
      overflow: hidden;
      border: 1px solid #dcdfe6;
    }
    .file-item img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .file-item .remove-btn {
      position: absolute;
      top: 4px;
      right: 4px;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: rgba(0, 0, 0, 0.5);
      color: #fff;
      border: none;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      line-height: 1;
    }
    .file-item .remove-btn:hover {
      background: rgba(0, 0, 0, 0.7);
    }
    input[type="file"] {
      display: none;
    }
  `;

  render() {
    return html`
      <div class="upload-container">
        <div
          class="upload-area ${this.uploading ? 'uploading' : ''}"
          @click="${this.handleClick}"
        >
          <div class="upload-icon">+</div>
          <div class="upload-text">
            ${this.uploading ? '上传中...' : '点击上传证据图片'}
          </div>
        </div>
        <input
          type="file"
          id="file-input"
          accept="image/*"
          multiple
          @change="${this.handleFileChange}"
        />
        ${this.value.length > 0
          ? html`
              <div class="file-list">
                ${this.value.map(
                  (url: string, index: number) => html`
                    <div class="file-item">
                      <img src="${url}" alt="证据图片" />
                      <button
                        class="remove-btn"
                        @click="${(e: Event) => this.removeFile(e, index)}"
                      >
                        ×
                      </button>
                    </div>
                  `
                )}
              </div>
            `
          : ''}
      </div>
    `;
  }

  private handleClick() {
    if (this.uploading) return;
    (this as any).shadowRoot?.getElementById('file-input')?.click();
  }

  private async handleFileChange(e: Event) {
    const input = e.target as HTMLInputElement;
    const files = input.files;
    if (!files || files.length === 0) return;

    if (!this.inspectionId) {
      console.error('缺少 inspectionId');
      return;
    }

    this.uploading = true;
    const newUrls: string[] = [...this.value];

    try {
      for (let i = 0; i < files.length; i++) {
        const result = await attachmentApi.uploadEvidence(this.inspectionId, files[i], this.evidenceType as any);
        newUrls.push(result.filePath || '');
      }
      this.value = newUrls;
      (this as any).dispatchEvent(
        new CustomEvent('change', { detail: { value: newUrls } })
      );
    } catch (error) {
      console.error('上传失败:', error);
      (this as any).dispatchEvent(
        new CustomEvent('error', { detail: { error } })
      );
    } finally {
      this.uploading = false;
      input.value = '';
    }
  }

  private removeFile(e: Event, index: number) {
    e.stopPropagation();
    const newValue = [...this.value];
    newValue.splice(index, 1);
    this.value = newValue;
    (this as any).dispatchEvent(
      new CustomEvent('change', { detail: { value: newValue } })
    );
  }
}
