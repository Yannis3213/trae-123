import { html, css, LitElement } from 'lit';
import { customElement } from 'lit/decorators.js';

@customElement('global-styles')
export class GlobalStyles extends LitElement {
  static styles = css`
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      font-size: 14px;
      line-height: 1.5;
      color: #333;
      background: #f5f7fa;
    }

    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 8px 16px;
      font-size: 14px;
      font-weight: 500;
      border: 1px solid transparent;
      border-radius: 4px;
      cursor: pointer;
      transition: all 0.2s;
      text-decoration: none;
    }

    .btn-primary {
      background: #1890ff;
      color: #fff;
      border-color: #1890ff;
    }

    .btn-primary:hover {
      background: #40a9ff;
      border-color: #40a9ff;
    }

    .btn-default {
      background: #fff;
      color: #333;
      border-color: #d9d9d9;
    }

    .btn-default:hover {
      color: #1890ff;
      border-color: #1890ff;
    }

    .btn-danger {
      background: #ff4d4f;
      color: #fff;
      border-color: #ff4d4f;
    }

    .btn-danger:hover {
      background: #ff7875;
      border-color: #ff7875;
    }

    .btn-warning {
      background: #faad14;
      color: #fff;
      border-color: #faad14;
    }

    .btn-warning:hover {
      background: #ffc53d;
      border-color: #ffc53d;
    }

    .btn-sm {
      padding: 4px 12px;
      font-size: 12px;
    }

    .btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .form-item {
      margin-bottom: 16px;
    }

    .form-label {
      display: block;
      margin-bottom: 6px;
      font-size: 14px;
      font-weight: 500;
      color: #333;
    }

    .form-input,
    .form-textarea,
    .form-select {
      width: 100%;
      padding: 8px 12px;
      font-size: 14px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      transition: border-color 0.2s;
      font-family: inherit;
    }

    .form-input:focus,
    .form-textarea:focus,
    .form-select:focus {
      outline: none;
      border-color: #1890ff;
      box-shadow: 0 0 0 2px rgba(24, 144, 255, 0.2);
    }

    .form-textarea {
      resize: vertical;
      min-height: 80px;
    }

    .card {
      background: #fff;
      border-radius: 8px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
      padding: 24px;
    }

    .status-tag {
      display: inline-block;
      padding: 2px 8px;
      font-size: 12px;
      border-radius: 4px;
      font-weight: 500;
    }

    .status-pending {
      background: #e6f7ff;
      color: #1890ff;
    }

    .status-reviewed {
      background: #f6ffed;
      color: #52c41a;
    }

    .status-archived {
      background: #f0f0f0;
      color: #666;
    }

    .status-synced {
      background: #e6fffb;
      color: #13c2c2;
    }

    .status-correction {
      background: #fff7e6;
      color: #fa8c16;
    }

    .status-overdue {
      background: #fff1f0;
      color: #ff4d4f;
    }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 24px;
    }

    .page-title {
      font-size: 20px;
      font-weight: 600;
      color: #1a1a1a;
    }

    .table {
      width: 100%;
      border-collapse: collapse;
    }

    .table th,
    .table td {
      padding: 12px 16px;
      text-align: left;
      border-bottom: 1px solid #f0f0f0;
    }

    .table th {
      background: #fafafa;
      font-weight: 600;
      color: #333;
    }

    .table tbody tr:hover {
      background: #f5f5f5;
      cursor: pointer;
    }

    .tag {
      display: inline-block;
      padding: 2px 8px;
      font-size: 12px;
      border-radius: 4px;
      background: #f0f0f0;
      color: #666;
    }

    .tag-blue {
      background: #e6f7ff;
      color: #1890ff;
    }

    .tag-green {
      background: #f6ffed;
      color: #52c41a;
    }

    .tag-orange {
      background: #fff7e6;
      color: #fa8c16;
    }

    .tag-red {
      background: #fff1f0;
      color: #ff4d4f;
    }

    .modal-overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }

    .modal {
      background: #fff;
      border-radius: 8px;
      width: 90%;
      max-width: 600px;
      max-height: 80vh;
      overflow-y: auto;
    }

    .modal-header {
      padding: 16px 24px;
      border-bottom: 1px solid #f0f0f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .modal-title {
      font-size: 16px;
      font-weight: 600;
    }

    .modal-close {
      background: none;
      border: none;
      font-size: 20px;
      cursor: pointer;
      color: #999;
    }

    .modal-body {
      padding: 24px;
    }

    .modal-footer {
      padding: 16px 24px;
      border-top: 1px solid #f0f0f0;
      display: flex;
      justify-content: flex-end;
      gap: 12px;
    }

    .empty {
      text-align: center;
      padding: 48px;
      color: #999;
    }

    .loading {
      text-align: center;
      padding: 48px;
      color: #999;
    }

    .breadcrumb {
      margin-bottom: 16px;
      color: #666;
      font-size: 14px;
    }

    .breadcrumb a {
      color: #1890ff;
      text-decoration: none;
      cursor: pointer;
    }

    .breadcrumb a:hover {
      text-decoration: underline;
    }

    .tabs {
      display: flex;
      border-bottom: 2px solid #f0f0f0;
      margin-bottom: 24px;
    }

    .tab-item {
      padding: 12px 24px;
      cursor: pointer;
      font-weight: 500;
      color: #666;
      border-bottom: 2px solid transparent;
      margin-bottom: -2px;
    }

    .tab-item.active {
      color: #1890ff;
      border-bottom-color: #1890ff;
    }

    .tab-item:hover {
      color: #1890ff;
    }

    .detail-section {
      margin-bottom: 24px;
    }

    .detail-section-title {
      font-size: 16px;
      font-weight: 600;
      margin-bottom: 12px;
      padding-bottom: 8px;
      border-bottom: 1px solid #f0f0f0;
    }

    .detail-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px 24px;
    }

    .detail-item {
      display: flex;
      gap: 8px;
    }

    .detail-label {
      color: #666;
      min-width: 100px;
      flex-shrink: 0;
    }

    .detail-value {
      color: #333;
      flex: 1;
    }

    .timeline {
      position: relative;
      padding-left: 24px;
    }

    .timeline::before {
      content: '';
      position: absolute;
      left: 6px;
      top: 0;
      bottom: 0;
      width: 2px;
      background: #e8e8e8;
    }

    .timeline-item {
      position: relative;
      margin-bottom: 16px;
    }

    .timeline-item::before {
      content: '';
      position: absolute;
      left: -22px;
      top: 6px;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #1890ff;
      border: 2px solid #fff;
      box-shadow: 0 0 0 2px #1890ff;
    }

    .timeline-time {
      font-size: 12px;
      color: #999;
      margin-bottom: 4px;
    }

    .timeline-content {
      font-size: 14px;
      color: #333;
    }

    .timeline-user {
      font-weight: 500;
      color: #1890ff;
    }

    .alert {
      padding: 12px 16px;
      border-radius: 4px;
      margin-bottom: 16px;
    }

    .alert-warning {
      background: #fffbe6;
      border: 1px solid #ffe58f;
      color: #d48806;
    }

    .alert-error {
      background: #fff2f0;
      border: 1px solid #ffccc7;
      color: #cf1322;
    }

    .alert-info {
      background: #e6f7ff;
      border: 1px solid #91d5ff;
      color: #0050b3;
    }

    .toolbar {
      display: flex;
      gap: 12px;
      margin-bottom: 16px;
      flex-wrap: wrap;
      align-items: center;
    }

    .pagination {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 8px;
      margin-top: 16px;
    }

    .pagination button {
      padding: 4px 12px;
      border: 1px solid #d9d9d9;
      background: #fff;
      border-radius: 4px;
      cursor: pointer;
    }

    .pagination button:hover:not(:disabled) {
      color: #1890ff;
      border-color: #1890ff;
    }

    .pagination button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .pagination-info {
      color: #666;
      font-size: 14px;
    }
  `;

  render() {
    return html``;
  }
}
