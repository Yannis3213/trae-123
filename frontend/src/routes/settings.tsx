import { Component, createResource, For, Show } from "solid-js";
import { Layout } from "../components/Layout";
import { api, API_BASE_URL, SystemConfigDetail, formatDate } from "../lib/api";

const Settings: Component = () => {
  const [config] = createResource(async () => {
    const r = await api.getSystemConfig();
    return r.code === 0 ? (r.data as SystemConfigDetail) : null;
  });

  const frontendOrigin = typeof window !== "undefined" ? window.location.origin : "";

  return (
    <Layout>
      <div class="page-title">⚙️ 系统设置 · 端口与跨域配置链路</div>

      <Show when={config()}>
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-label">前端端口</div>
            <div style={{ "font-size": "28px", "font-weight": 700, color: "#2563eb" }}>
              {config()!.config.frontend_port}
            </div>
            <div style={{ "font-size": "12px", color: "#6b7280", "margin-top": "4px" }}>SolidStart 开发服务器</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">后端端口</div>
            <div style={{ "font-size": "28px", "font-weight": 700, color: "#059669" }}>
              {config()!.config.backend_port}
            </div>
            <div style={{ "font-size": "12px", color: "#6b7280", "margin-top": "4px" }}>Rust Axum API 服务</div>
          </div>
          <div class="stat-card yellow">
            <div class="stat-label">数据版本</div>
            <div style={{ "font-size": "16px", "font-weight": 600, color: "#92400e" }}>
              {config()!.config.data_version}
            </div>
            <div style={{ "font-size": "12px", color: "#6b7280", "margin-top": "4px" }}>SQLite seed 版本</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">CORS 匹配</div>
            <div style={{ "font-size": "16px", "font-weight": 700 }}>
              <Show when={config()!.cors_match.is_allowed}>
                <span style={{ color: "#059669" }}>✅ 已允许</span>
              </Show>
              <Show when={!config()!.cors_match.is_allowed}>
                <span style={{ color: "#dc2626" }}>❌ 未匹配</span>
              </Show>
            </div>
            <div style={{ "font-size": "12px", color: "#6b7280", "margin-top": "4px" }}>
              后端确认：{config()!.cors_match.matched_origin || "无匹配"}
            </div>
          </div>
        </div>

        <div class="card" style={{ "margin-top": "16px" }}>
          <div class="card-title">🔗 统一配置链路</div>
          <div class="info-grid">
            <div class="info-item">
              <span class="info-label">前端来源 (Origin)</span>
              <span class="info-value" style={{ color: "#2563eb", "font-weight": 600 }}>
                {frontendOrigin}
              </span>
            </div>
            <div class="info-item">
              <span class="info-label">API 基址 (前端配置)</span>
              <span class="info-value" style={{ color: "#059669", "font-weight": 600 }}>
                {API_BASE_URL}
              </span>
            </div>
            <div class="info-item">
              <span class="info-label">API 基址 (后端确认)</span>
              <span class="info-value" style={{ color: "#059669", "font-weight": 600 }}>
                {config()!.config.api_base_url}
              </span>
            </div>
            <div class="info-item">
              <span class="info-label">前端配置一致</span>
              <span class="info-value">
                <Show when={API_BASE_URL === config()!.config.api_base_url}>
                  <span class="badge badge-green">✅ 一致</span>
                </Show>
                <Show when={API_BASE_URL !== config()!.config.api_base_url}>
                  <span class="badge badge-red">❌ 不一致</span>
                </Show>
              </span>
            </div>
          </div>
        </div>

        <div class="card" style={{ "margin-top": "16px" }}>
          <div class="card-title">🛡️ CORS 跨域白名单（后端允许来源）</div>
          <table style={{ "margin-top": "8px" }}>
            <thead>
              <tr>
                <th>允许来源</th>
                <th>说明</th>
                <th>匹配当前前端</th>
              </tr>
            </thead>
            <tbody>
              <For each={config()!.config.allowed_origins}>
                {(origin) => {
                  const matches = config()!.cors_match.matched_origin === origin;
                  return (
                    <tr class={matches ? "row-warn" : ""}>
                      <td style={{ "font-weight": 600, color: matches ? "#059669" : "#6b7280" }}>
                        {origin}
                      </td>
                      <td style={{ "font-size": "13px", color: "#6b7280" }}>
                        {origin.includes("localhost") ? "localhost 域名访问" : "127.0.0.1 IP 访问"}
                      </td>
                      <td>
                        <Show when={matches}>
                          <span class="badge badge-green">✅ 当前来源</span>
                        </Show>
                        <Show when={!matches}>
                          <span class="badge badge-gray">未匹配</span>
                        </Show>
                      </td>
                    </tr>
                  );
                }}
              </For>
            </tbody>
          </table>

          <div class={`alert-box ${config()!.cors_match.is_allowed ? "alert-success" : "alert-error"}`} style={{ "margin-top": "12px" }}>
            <strong>配置一致性验证（后端确认）：</strong>
            <div>请求来源：<code style={{ background: "#dbeafe", padding: "2px 6px", "border-radius": "4px" }}>
              {config()!.cors_match.request_origin || "未检测到 Origin 头"}
            </code></div>
            <div style={{ "margin-top": "4px" }}>
              是否在白名单中：
              <Show when={config()!.cors_match.is_allowed}>
                <span class="badge badge-green">✅ 是（跨域请求正常）</span>
              </Show>
              <Show when={!config()!.cors_match.is_allowed}>
                <span class="badge badge-red">❌ 否（跨域请求将被浏览器阻止）</span>
              </Show>
            </div>
          </div>
        </div>

        <div class="card" style={{ "margin-top": "16px" }}>
          <div class="card-title">📋 配置初始化审计（config_init）</div>
          <Show when={config()!.init_audit}>
            <div class="timeline" style={{ "margin-top": "8px" }}>
              <div class="timeline-item">
                <div class="timeline-dot" style={{ background: "#3b82f6" }}></div>
                <div class="timeline-body">
                  <div class="timeline-meta" style={{ "font-weight": 600, color: "#1e40af" }}>
                    ⚙️ {config()!.init_audit!.action}
                  </div>
                  <div class="timeline-meta" style={{ "font-size": "12px", color: "#6b7280", "margin-top": "2px" }}>
                    操作人：{config()!.init_audit!.operator_name}
                    <span style={{ margin: "0 8px" }}>·</span>
                    初始化时间：{formatDate(config()!.init_audit!.created_at)}
                  </div>
                  <Show when={config()!.init_audit!.reason}>
                    <div style={{ "margin-top": "8px", "padding": "8px 12px", background: "#eff6ff", "border-radius": "6px", "font-size": "13px" }}>
                      📝 {config()!.init_audit!.reason}
                    </div>
                  </Show>
                  <Show when={config()!.init_audit!.evidence}>
                    <div style={{ "margin-top": "8px" }}>
                      <div style={{ "font-size": "12px", color: "#6b7280", "margin-bottom": "4px" }}>🔍 配置快照（evidence JSON）：</div>
                      <pre style={{
                        "font-size": "12px",
                        "background": "#f8fafc",
                        "padding": "10px",
                        "border-radius": "6px",
                        "overflow-x": "auto",
                        "max-height": "180px",
                        border: "1px solid #e2e8f0",
                        margin: 0
                      }}>{
                        JSON.stringify(
                          JSON.parse(config()!.init_audit!.evidence!),
                          null, 2
                        )
                      }</pre>
                    </div>
                  </Show>
                </div>
              </div>
            </div>
          </Show>
          <Show when={!config()!.init_audit}>
            <div class="empty-state">未找到 config_init 审计记录</div>
          </Show>
        </div>

        <div class="card" style={{ "margin-top": "16px" }}>
          <div class="card-title">💾 数据库信息</div>
          <div class="info-grid">
            <div class="info-item">
              <span class="info-label">SQLite 路径</span>
              <span class="info-value"><code>{config()!.config.db_path}</code></span>
            </div>
            <div class="info-item">
              <span class="info-label">数据版本</span>
              <span class="info-value"><code>{config()!.config.data_version}</code></span>
            </div>
            <div class="info-item">
              <span class="info-label">system_config 表</span>
              <span class="info-value">7 条配置项</span>
            </div>
            <div class="info-item">
              <span class="info-label">audit_logs 表</span>
              <span class="info-value">含 config_init 审计记录</span>
            </div>
          </div>
        </div>
      </Show>

      <Show when={!config()}>
        <div class="card">
          <div class="empty-state">加载系统配置中...</div>
        </div>
      </Show>
    </Layout>
  );
};

export default Settings;
