import { createHandler, StartServer } from "@solidjs/start/server";

export default createHandler(() => (
  <StartServer
    document={({ assets, children, scripts }) => (
      <html lang="zh-CN">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>法律服务中心 - 账单核验系统</title>
          {assets}
          <style>
            {`
              * {
                margin: 0;
                padding: 0;
                box-sizing: border-box;
              }
              
              body {
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
                background: #f5f7fa;
                color: #303133;
                line-height: 1.6;
              }
              
              .container {
                max-width: 1200px;
                margin: 0 auto;
                padding: 0 20px;
              }
              
              .btn {
                padding: 8px 16px;
                border-radius: 4px;
                border: none;
                cursor: pointer;
                font-size: 14px;
                transition: all 0.3s;
                text-decoration: none;
                display: inline-flex;
                align-items: center;
                gap: 6px;
              }
              
              .btn-primary {
                background: #409eff;
                color: white;
              }
              
              .btn-primary:hover {
                background: #66b1ff;
              }
              
              .btn-success {
                background: #67c23a;
                color: white;
              }
              
              .btn-success:hover {
                background: #85ce61;
              }
              
              .btn-warning {
                background: #e6a23c;
                color: white;
              }
              
              .btn-warning:hover {
                background: #ebb563;
              }
              
              .btn-danger {
                background: #f56c6c;
                color: white;
              }
              
              .btn-danger:hover {
                background: #f78989;
              }
              
              .btn-secondary {
                background: #909399;
                color: white;
              }
              
              .btn-secondary:hover {
                background: #a6a9ad;
              }
              
              .btn-outline {
                background: transparent;
                border: 1px solid #dcdfe6;
                color: #606266;
              }
              
              .btn-outline:hover {
                color: #409eff;
                border-color: #c6e2ff;
                background: #ecf5ff;
              }
              
              .card {
                background: white;
                border-radius: 8px;
                box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
                padding: 20px;
                margin-bottom: 20px;
              }
              
              .form-group {
                margin-bottom: 16px;
              }
              
              .form-label {
                display: block;
                margin-bottom: 6px;
                font-weight: 500;
                color: #606266;
                font-size: 14px;
              }
              
              .form-input,
              .form-select,
              .form-textarea {
                width: 100%;
                padding: 10px 12px;
                border: 1px solid #dcdfe6;
                border-radius: 4px;
                font-size: 14px;
                transition: border-color 0.3s;
                font-family: inherit;
              }
              
              .form-input:focus,
              .form-select:focus,
              .form-textarea:focus {
                outline: none;
                border-color: #409eff;
              }
              
              .form-textarea {
                resize: vertical;
                min-height: 80px;
              }
              
              .badge {
                display: inline-block;
                padding: 4px 10px;
                border-radius: 12px;
                font-size: 12px;
                font-weight: 500;
              }
              
              .badge-pending {
                background: #fdf6ec;
                color: #e6a23c;
              }
              
              .badge-accepted {
                background: #ecf5ff;
                color: #409eff;
              }
              
              .badge-verified {
                background: #f0f9eb;
                color: #67c23a;
              }
              
              .table {
                width: 100%;
                border-collapse: collapse;
              }
              
              .table th {
                background: #f5f7fa;
                padding: 12px;
                text-align: left;
                font-weight: 500;
                color: #606266;
                border-bottom: 1px solid #ebeef5;
                font-size: 14px;
              }
              
              .table td {
                padding: 12px;
                border-bottom: 1px solid #ebeef5;
                font-size: 14px;
              }
              
              .table tr:hover {
                background: #fafafa;
              }
              
              .nav {
                background: white;
                box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
                position: sticky;
                top: 0;
                z-index: 100;
              }
              
              .nav-container {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 0 24px;
                height: 60px;
              }
              
              .nav-logo {
                font-size: 18px;
                font-weight: 600;
                color: #303133;
              }
              
              .nav-menu {
                display: flex;
                gap: 8px;
                list-style: none;
              }
              
              .nav-menu a {
                padding: 8px 16px;
                color: #606266;
                text-decoration: none;
                border-radius: 4px;
                font-size: 14px;
                transition: all 0.3s;
              }
              
              .nav-menu a:hover,
              .nav-menu a.active {
                background: #ecf5ff;
                color: #409eff;
              }
              
              .nav-user {
                display: flex;
                align-items: center;
                gap: 12px;
              }
              
              .nav-user-info {
                text-align: right;
              }
              
              .nav-user-name {
                font-size: 14px;
                font-weight: 500;
                color: #303133;
              }
              
              .nav-user-role {
                font-size: 12px;
                color: #909399;
              }
              
              .stat-grid {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
                gap: 20px;
                margin-bottom: 24px;
              }
              
              .stat-card {
                background: white;
                border-radius: 8px;
                padding: 20px;
                box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
                border-left: 4px solid #409eff;
              }
              
              .stat-card.success {
                border-left-color: #67c23a;
              }
              
              .stat-card.warning {
                border-left-color: #e6a23c;
              }
              
              .stat-card.info {
                border-left-color: #909399;
              }
              
              .stat-label {
                font-size: 14px;
                color: #909399;
                margin-bottom: 8px;
              }
              
              .stat-value {
                font-size: 28px;
                font-weight: 600;
                color: #303133;
              }
              
              .login-container {
                min-height: 100vh;
                display: flex;
                align-items: center;
                justify-content: center;
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
              }
              
              .login-card {
                background: white;
                padding: 40px;
                border-radius: 12px;
                box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
                width: 100%;
                max-width: 400px;
              }
              
              .login-title {
                font-size: 24px;
                font-weight: 600;
                text-align: center;
                margin-bottom: 8px;
                color: #303133;
              }
              
              .login-subtitle {
                text-align: center;
                color: #909399;
                margin-bottom: 32px;
                font-size: 14px;
              }
              
              .detail-section {
                margin-bottom: 24px;
              }
              
              .detail-section-title {
                font-size: 16px;
                font-weight: 600;
                color: #303133;
                margin-bottom: 16px;
                padding-bottom: 8px;
                border-bottom: 2px solid #409eff;
                display: inline-block;
              }
              
              .detail-grid {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
                gap: 16px;
              }
              
              .detail-item {
                display: flex;
                flex-direction: column;
                gap: 4px;
              }
              
              .detail-label {
                font-size: 12px;
                color: #909399;
              }
              
              .detail-value {
                font-size: 14px;
                color: #303133;
                font-weight: 500;
              }
              
              .workflow-card {
                border: 1px solid #ebeef5;
                border-radius: 8px;
                padding: 20px;
                margin-bottom: 16px;
                transition: all 0.3s;
              }
              
              .workflow-card:hover {
                box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08);
              }
              
              .workflow-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 16px;
              }
              
              .workflow-title {
                font-size: 16px;
                font-weight: 600;
                color: #303133;
              }
              
              .workflow-status {
                display: flex;
                align-items: center;
                gap: 8px;
              }
              
              .workflow-actions {
                display: flex;
                gap: 12px;
                flex-wrap: wrap;
                margin-top: 16px;
              }
              
              .tab-container {
                border-bottom: 1px solid #e4e7ed;
                margin-bottom: 20px;
              }
              
              .tab-list {
                display: flex;
                gap: 0;
                list-style: none;
              }
              
              .tab-item {
                padding: 12px 24px;
                cursor: pointer;
                font-size: 14px;
                color: #606266;
                border-bottom: 2px solid transparent;
                transition: all 0.3s;
              }
              
              .tab-item:hover {
                color: #409eff;
              }
              
              .tab-item.active {
                color: #409eff;
                border-bottom-color: #409eff;
              }
              
              .audit-trail {
                position: relative;
                padding-left: 24px;
              }
              
              .audit-trail::before {
                content: "";
                position: absolute;
                left: 8px;
                top: 8px;
                bottom: 8px;
                width: 2px;
                background: #e4e7ed;
              }
              
              .audit-item {
                position: relative;
                padding-bottom: 20px;
              }
              
              .audit-item::before {
                content: "";
                position: absolute;
                left: -20px;
                top: 6px;
                width: 10px;
                height: 10px;
                border-radius: 50%;
                background: #409eff;
                border: 2px solid white;
                box-shadow: 0 0 0 2px #409eff;
              }
              
              .audit-action {
                font-size: 14px;
                font-weight: 500;
                color: #303133;
              }
              
              .audit-meta {
                font-size: 12px;
                color: #909399;
                margin-top: 4px;
              }
              
              .audit-note {
                background: #f5f7fa;
                padding: 8px 12px;
                border-radius: 4px;
                margin-top: 8px;
                font-size: 13px;
                color: #606266;
              }
              
              .alert {
                padding: 12px 16px;
                border-radius: 4px;
                margin-bottom: 16px;
              }
              
              .alert-error {
                background: #fef0f0;
                border: 1px solid #fbc4c4;
                color: #f56c6c;
              }
              
              .alert-success {
                background: #f0f9eb;
                border: 1px solid #c2e7b0;
                color: #67c23a;
              }
              
              .alert-warning {
                background: #fdf6ec;
                border: 1px solid #f5dab1;
                color: #e6a23c;
              }
              
              .alert-info {
                background: #ecf5ff;
                border: 1px solid #b3d8ff;
                color: #409eff;
              }
              
              .filter-bar {
                display: flex;
                gap: 12px;
                flex-wrap: wrap;
                margin-bottom: 20px;
              }
              
              .filter-bar .form-group {
                margin-bottom: 0;
                flex: 1;
                min-width: 180px;
              }
              
              .filter-bar .btn {
                align-self: flex-end;
              }
              
              .evidence-list,
              .exception-list {
                display: flex;
                flex-direction: column;
                gap: 12px;
              }
              
              .evidence-item,
              .exception-item {
                background: #fafafa;
                padding: 12px 16px;
                border-radius: 6px;
                border-left: 3px solid #409eff;
              }
              
              .exception-item {
                border-left-color: #f56c6c;
              }
              
              .evidence-header,
              .exception-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 8px;
              }
              
              .evidence-type,
              .exception-type {
                font-weight: 500;
                color: #303133;
              }
              
              .evidence-meta,
              .exception-meta {
                font-size: 12px;
                color: #909399;
              }
              
              .evidence-desc,
              .exception-reason {
                font-size: 13px;
                color: #606266;
              }
              
              .exception-correction {
                margin-top: 8px;
                padding-top: 8px;
                border-top: 1px dashed #e4e7ed;
                font-size: 13px;
                color: #67c23a;
              }
              
              .upload-area {
                border: 2px dashed #dcdfe6;
                border-radius: 8px;
                padding: 40px;
                text-align: center;
                cursor: pointer;
                transition: all 0.3s;
              }
              
              .upload-area:hover,
              .upload-area.dragover {
                border-color: #409eff;
                background: #ecf5ff;
              }
              
              .upload-icon {
                font-size: 48px;
                color: #c0c4cc;
                margin-bottom: 12px;
              }
              
              .upload-text {
                color: #606266;
                margin-bottom: 8px;
              }
              
              .upload-hint {
                font-size: 12px;
                color: #909399;
              }
              
              .result-summary {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
                gap: 16px;
                margin-bottom: 24px;
              }
              
              .result-item {
                text-align: center;
                padding: 16px;
                background: white;
                border-radius: 8px;
                box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
              }
              
              .result-number {
                font-size: 32px;
                font-weight: 600;
              }
              
              .result-label {
                font-size: 14px;
                color: #909399;
                margin-top: 4px;
              }
              
              .result-number.success {
                color: #67c23a;
              }
              
              .result-number.failed {
                color: #f56c6c;
              }
              
              .result-number.duplicate {
                color: #e6a23c;
              }
              
              .result-number.total {
                color: #409eff;
              }
              
              .preview-table {
                max-height: 400px;
                overflow-y: auto;
                border: 1px solid #ebeef5;
                border-radius: 4px;
              }
              
              .page-title {
                font-size: 24px;
                font-weight: 600;
                color: #303133;
                margin-bottom: 24px;
              }
              
              .empty-state {
                text-align: center;
                padding: 60px 20px;
                color: #909399;
              }
              
              .empty-icon {
                font-size: 64px;
                margin-bottom: 16px;
              }
              
              .loading {
                display: flex;
                justify-content: center;
                align-items: center;
                padding: 40px;
                color: #909399;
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
              
              .modal-content {
                background: white;
                border-radius: 8px;
                padding: 24px;
                max-width: 500px;
                width: 90%;
                max-height: 80vh;
                overflow-y: auto;
              }
              
              .modal-title {
                font-size: 18px;
                font-weight: 600;
                margin-bottom: 16px;
                color: #303133;
              }
              
              .modal-footer {
                display: flex;
                justify-content: flex-end;
                gap: 12px;
                margin-top: 24px;
              }
              
              .row-error {
                background: #fef0f0 !important;
              }
              
              .row-success {
                background: #f0f9eb !important;
              }
            `}
          </style>
        </head>
        <body>
          <div id="root">{children}</div>
          {scripts}
        </body>
      </html>
    )}
  />
));
