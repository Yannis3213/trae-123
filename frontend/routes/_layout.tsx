import { PageProps } from "$fresh/server.ts";

export default function Layout({ Component, state }: PageProps) {
  return (
    <html>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>客服呼叫中心-批量导入后校验知识修订单系统</title>
        <style>{`
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
            background: #f0f2f5;
            color: #333;
          }
          .app-container {
            min-height: 100vh;
          }
          .header {
            background: linear-gradient(135deg, #1890ff 0%, #722ed1 100%);
            color: white;
            padding: 0 24px;
            height: 60px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            box-shadow: 0 2px 8px rgba(0,0,0,0.15);
          }
          .header h1 {
            font-size: 18px;
            font-weight: 600;
          }
          .header-right {
            display: flex;
            align-items: center;
            gap: 16px;
          }
          .user-info {
            display: flex;
            align-items: center;
            gap: 8px;
          }
          .role-badge {
            background: rgba(255,255,255,0.2);
            padding: 2px 8px;
            border-radius: 10px;
            font-size: 12px;
          }
          .btn {
            padding: 6px 16px;
            border-radius: 4px;
            border: none;
            cursor: pointer;
            font-size: 14px;
            transition: all 0.3s;
          }
          .btn-primary {
            background: #1890ff;
            color: white;
          }
          .btn-primary:hover {
            background: #40a9ff;
          }
          .btn-danger {
            background: #ff4d4f;
            color: white;
          }
          .btn-default {
            background: white;
            color: #333;
            border: 1px solid #d9d9d9;
          }
          .btn-default:hover {
            border-color: #1890ff;
            color: #1890ff;
          }
          .btn-sm {
            padding: 4px 12px;
            font-size: 12px;
          }
          .btn-link {
            background: none;
            border: none;
            color: #1890ff;
            cursor: pointer;
            padding: 0;
          }
          .btn-link:hover {
            color: #40a9ff;
          }
          .btn[disabled] {
            opacity: 0.5;
            cursor: not-allowed;
          }
          .sidebar {
            width: 200px;
            background: white;
            min-height: calc(100vh - 60px);
            float: left;
            border-right: 1px solid #e8e8e8;
          }
          .sidebar-menu {
            padding: 16px 0;
          }
          .menu-item {
            padding: 12px 24px;
            cursor: pointer;
            transition: all 0.3s;
            display: flex;
            align-items: center;
            gap: 10px;
            color: #333;
            text-decoration: none;
          }
          .menu-item:hover {
            background: #f0f7ff;
            color: #1890ff;
          }
          .menu-item.active {
            background: #e6f7ff;
            color: #1890ff;
            border-right: 3px solid #1890ff;
          }
          .main-content {
            margin-left: 200px;
            padding: 24px;
            min-height: calc(100vh - 60px);
          }
          .card {
            background: white;
            border-radius: 8px;
            padding: 24px;
            box-shadow: 0 1px 3px rgba(0,0,0,0.1);
          }
          .card + .card {
            margin-top: 16px;
          }
          .card-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 16px;
            padding-bottom: 12px;
            border-bottom: 1px solid #f0f0f0;
          }
          .card-title {
            font-size: 16px;
            font-weight: 600;
            color: #333;
          }
          table {
            width: 100%;
            border-collapse: collapse;
          }
          th, td {
            padding: 12px;
            text-align: left;
            border-bottom: 1px solid #f0f0f0;
          }
          th {
            background: #fafafa;
            font-weight: 500;
            color: #666;
            font-size: 13px;
          }
          tr:hover {
            background: #fafafa;
          }
          .status-tag {
            display: inline-block;
            padding: 2px 8px;
            border-radius: 4px;
            font-size: 12px;
            color: white;
          }
          .stats-row {
            display: flex;
            gap: 16px;
            margin-bottom: 16px;
          }
          .stat-card {
            flex: 1;
            background: white;
            border-radius: 8px;
            padding: 20px;
            box-shadow: 0 1px 3px rgba(0,0,0,0.1);
          }
          .stat-value {
            font-size: 28px;
            font-weight: 600;
            color: #1890ff;
          }
          .stat-label {
            color: #666;
            font-size: 14px;
            margin-top: 4px;
          }
          .form-item {
            margin-bottom: 16px;
          }
          .form-label {
            display: block;
            margin-bottom: 6px;
            color: #333;
            font-size: 14px;
          }
          .form-input, .form-textarea, .form-select {
            width: 100%;
            padding: 8px 12px;
            border: 1px solid #d9d9d9;
            border-radius: 4px;
            font-size: 14px;
            outline: none;
            transition: border-color 0.3s;
          }
          .form-input:focus, .form-textarea:focus, .form-select:focus {
            border-color: #1890ff;
            box-shadow: 0 0 0 2px rgba(24,144,255,0.2);
          }
          .form-textarea {
            min-height: 80px;
            resize: vertical;
          }
          .filter-row {
            display: flex;
            gap: 12px;
            margin-bottom: 16px;
            flex-wrap: wrap;
            align-items: center;
          }
          .filter-item {
            display: flex;
            align-items: center;
            gap: 6px;
          }
          .filter-label {
            color: #666;
            font-size: 13px;
          }
          .pagination {
            display: flex;
            justify-content: flex-end;
            align-items: center;
            gap: 8px;
            margin-top: 16px;
          }
          .modal-overlay {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0,0,0,0.5);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 1000;
          }
          .modal {
            background: white;
            border-radius: 8px;
            width: 500px;
            max-width: 90%;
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
          .close-btn {
            background: none;
            border: none;
            font-size: 20px;
            cursor: pointer;
            color: #999;
          }
          .tab-bar {
            display: flex;
            border-bottom: 1px solid #f0f0f0;
            margin-bottom: 16px;
          }
          .tab-item {
            padding: 12px 24px;
            cursor: pointer;
            border-bottom: 2px solid transparent;
            color: #666;
            transition: all 0.3s;
          }
          .tab-item.active {
            color: #1890ff;
            border-bottom-color: #1890ff;
          }
          .detail-item {
            display: flex;
            margin-bottom: 12px;
          }
          .detail-label {
            width: 120px;
            color: #666;
            flex-shrink: 0;
          }
          .detail-value {
            flex: 1;
            color: #333;
            word-break: break-all;
          }
          .timeline {
            position: relative;
            padding-left: 24px;
          }
          .timeline-item {
            position: relative;
            padding-bottom: 20px;
          }
          .timeline-item::before {
            content: '';
            position: absolute;
            left: -24px;
            top: 4px;
            width: 10px;
            height: 10px;
            border-radius: 50%;
            background: #1890ff;
            border: 2px solid white;
            box-shadow: 0 0 0 2px #1890ff;
          }
          .timeline-item::after {
            content: '';
            position: absolute;
            left: -20px;
            top: 16px;
            bottom: 0;
            width: 2px;
            background: #e8e8e8;
          }
          .timeline-item:last-child::after {
            display: none;
          }
          .timeline-title {
            font-weight: 500;
            margin-bottom: 4px;
          }
          .timeline-time {
            color: #999;
            font-size: 12px;
            margin-bottom: 4px;
          }
          .timeline-content {
            color: #666;
            font-size: 13px;
          }
          .alert {
            padding: 12px 16px;
            border-radius: 4px;
            margin-bottom: 16px;
          }
          .alert-warning {
            background: #fffbe6;
            border: 1px solid #ffe58f;
            color: #ad6800;
          }
          .alert-error {
            background: #fff2f0;
            border: 1px solid #ffccc7;
            color: #cf1322;
          }
          .alert-success {
            background: #f6ffed;
            border: 1px solid #b7eb8f;
            color: #389e0d;
          }
          .alert-info {
            background: #e6f7ff;
            border: 1px solid #91d5ff;
            color: #0050b3;
          }
          .badge {
            display: inline-block;
            min-width: 20px;
            height: 20px;
            line-height: 20px;
            text-align: center;
            padding: 0 6px;
            background: #ff4d4f;
            color: white;
            border-radius: 10px;
            font-size: 12px;
          }
          .link {
            color: #1890ff;
            cursor: pointer;
            text-decoration: none;
          }
          .link:hover {
            color: #40a9ff;
          }
          .flex {
            display: flex;
          }
          .flex-between {
            display: flex;
            justify-content: space-between;
            align-items: center;
          }
          .gap-8 {
            gap: 8px;
          }
          .gap-12 {
            gap: 12px;
          }
          .gap-16 {
            gap: 16px;
          }
          .mt-8 { margin-top: 8px; }
          .mt-16 { margin-top: 16px; }
          .mt-24 { margin-top: 24px; }
          .mb-8 { margin-bottom: 8px; }
          .mb-16 { margin-bottom: 16px; }
          .text-gray { color: #666; }
          .text-sm { font-size: 13px; }
          .text-xs { font-size: 12px; }
          .login-container {
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          }
          .login-card {
            background: white;
            border-radius: 12px;
            padding: 40px;
            width: 400px;
            box-shadow: 0 10px 40px rgba(0,0,0,0.2);
          }
          .login-title {
            text-align: center;
            font-size: 22px;
            font-weight: 600;
            color: #333;
            margin-bottom: 8px;
          }
          .login-subtitle {
            text-align: center;
            color: #999;
            margin-bottom: 32px;
            font-size: 14px;
          }
          .role-selector {
            display: flex;
            gap: 8px;
            margin-bottom: 20px;
          }
          .role-option {
            flex: 1;
            padding: 12px;
            border: 2px solid #e8e8e8;
            border-radius: 8px;
            cursor: pointer;
            text-align: center;
            transition: all 0.3s;
          }
          .role-option:hover {
            border-color: #1890ff;
          }
          .role-option.active {
            border-color: #1890ff;
            background: #e6f7ff;
          }
          .role-option-name {
            font-weight: 500;
            font-size: 14px;
          }
          .role-option-desc {
            font-size: 12px;
            color: #999;
            margin-top: 2px;
          }
        `}</style>
      </head>
      <body>
        <Component />
      </body>
    </html>
  );
}
