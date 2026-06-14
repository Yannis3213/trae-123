import { css } from 'lit'

export const theme = css`
  :host {
    --primary: #1890ff;
    --primary-hover: #40a9ff;
    --primary-bg: #e6f7ff;
    --success: #52c41a;
    --success-bg: #f6ffed;
    --warning: #faad14;
    --warning-bg: #fffbe6;
    --error: #ff4d4f;
    --error-bg: #fff2f0;
    --text: #262626;
    --text-secondary: #8c8c8c;
    --border: #d9d9d9;
    --border-light: #f0f0f0;
    --bg: #f0f2f5;
    --bg-white: #ffffff;
    --shadow: 0 2px 8px rgba(0,0,0,0.08);
    --radius: 6px;
    --font-size: 14px;
    --font-size-sm: 12px;
    --font-size-lg: 16px;
    display: block;
    font-size: var(--font-size);
    color: var(--text);
  }

  * { box-sizing: border-box; margin: 0; padding: 0; }

  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 6px 16px;
    font-size: var(--font-size);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--bg-white);
    color: var(--text);
    cursor: pointer;
    transition: all 0.2s;
    gap: 6px;
    white-space: nowrap;
  }
  .btn:hover { border-color: var(--primary); color: var(--primary); }
  .btn:disabled { opacity: 0.5; cursor: not-allowed; }
  .btn-primary { background: var(--primary); color: #fff; border-color: var(--primary); }
  .btn-primary:hover { background: var(--primary-hover); border-color: var(--primary-hover); color: #fff; }
  .btn-success { background: var(--success); color: #fff; border-color: var(--success); }
  .btn-danger { background: var(--error); color: #fff; border-color: var(--error); }
  .btn-sm { padding: 3px 10px; font-size: var(--font-size-sm); }

  .tag {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    font-size: var(--font-size-sm);
    border-radius: 4px;
    line-height: 1.6;
  }
  .tag-draft { background: var(--warning-bg); color: #d48806; border: 1px solid #ffe58f; }
  .tag-pending_review { background: var(--primary-bg); color: #096dd9; border: 1px solid #91d5ff; }
  .tag-archived { background: var(--success-bg); color: #389e0d; border: 1px solid #b7eb8f; }

  .card {
    background: var(--bg-white);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
    padding: 20px;
  }

  .form-group {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 16px;
  }
  .form-group label {
    font-size: var(--font-size);
    font-weight: 500;
    color: var(--text);
  }
  .form-group label .required { color: var(--error); margin-left: 2px; }
  .form-group input,
  .form-group select,
  .form-group textarea {
    padding: 6px 12px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    font-size: var(--font-size);
    outline: none;
    transition: border-color 0.2s;
  }
  .form-group input:focus,
  .form-group select:focus,
  .form-group textarea:focus {
    border-color: var(--primary);
    box-shadow: 0 0 0 2px rgba(24,144,255,0.2);
  }
  .form-group textarea { resize: vertical; min-height: 60px; }

  .form-row {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 16px;
  }

  .alert {
    padding: 10px 16px;
    border-radius: var(--radius);
    font-size: var(--font-size);
    margin-bottom: 12px;
  }
  .alert-error { background: var(--error-bg); color: var(--error); border: 1px solid #ffa39e; }
  .alert-success { background: var(--success-bg); color: var(--success); border: 1px solid #b7eb8f; }
  .alert-warning { background: var(--warning-bg); color: #d48806; border: 1px solid #ffe58f; }

  .empty { text-align: center; padding: 40px; color: var(--text-secondary); }

  .loading { display: flex; align-items: center; justify-content: center; padding: 40px; color: var(--text-secondary); }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--font-size);
  }
  table th, table td {
    padding: 10px 12px;
    text-align: left;
    border-bottom: 1px solid var(--border-light);
  }
  table th {
    background: #fafafa;
    font-weight: 600;
    white-space: nowrap;
  }
  table tr:hover td { background: #fafafa; }
`
