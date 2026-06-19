import { Component, createResource, For, Show } from "solid-js";
import { Layout } from "../components/Layout";
import { api, API_BASE_URL, SystemConfig, formatDate } from "../lib/api";

const Settings: Component = () => {
  const [config] = createResource(async () => {
    const r = await api.getSystemConfig();
    return r.code === 0 ? (r.data as SystemConfig) : null;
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
              {config()!.frontend_port}
            </div>
            <div style={{ "font-size": "12px", color: "#6b7280", "margin-top": "4px" }}>SolidStart 开发服务器</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">后端端口</div>
            <div style={{ "font-size": "28px", "font-weight": 700, color: "#059669" }}>
              {config()!.backend_port}
            </div>
            <div style={{ "font-size": "12px", color: "#6b7280", "margin-top": "4px" }}>Rust Axum API 服务</div>
          </div>
          <div class="stat-card yellow">
            <div class="stat-label">数据版本</div>
            <div style={{ "font-size": "16px", "font-weight": 600, color: "#92400e" }}>
              {config()!.data_version}
            </div>
            <div style={{ "font-size": "12px", color: "#6b7280", "margin-top": "4px" }}>SQLite seed 版本</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">初始化时间</div>
            <div style={{ "font-size": "13px", "font-weight": 600, color: "#374151" }}>
              {formatDate(config()!.initialized_at)}
            </div>
            <div style={{ "font-size": "12px", color: "#6b7280", "margin-top": "4px" }}>数据库创建时间</div>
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
                {config()!.api_base_url}
              </span>
            </div>
            <div class="info-item">
              <span class="info-label">前端配置一致</span>
              <span class="info-value">
                <Show when={API_BASE_URL === config()!.api_base_url}>
                  <span class="badge badge-green">✅ 一致</span>
                </Show>
                <Show when={API_BASE_URL !== config()!.api_base_url}>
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
              <For each={config()!.allowed_origins}>
                {(origin) => {
                  const matches = frontendOrigin === origin;
                  return (
                    <tr>
                      <td style={{ "font-weight": 600, color: matches ? "#059669" : "#6b7280" }}>
                        {origin}
                      </td>
                      <td style={{ "font-size": "13px", color: "#6b7280" }}>
                        {origin.includes("localhost") ? "localhost 域名访问" : "127.0.0.1 IP 访问"}
                      </td>
                      <td>
                        <Show when={matches}>
                          <span class="badge badge-green">✅ 匹配当前来源</span>
                        </Show>
                        <Show when={!matches}>
                          <span class="badge badge-gray">当前来源不匹配</span>
                        </Show>
                      </td>
                    </tr>
                  );
                }}
              </For>
            </tbody>
          </table>

          <div class="alert-box alert-info" style={{ "margin-top": "12px" }}>
            <strong>配置一致性验证：</strong>
            <div>前端当前来源：<code style={{ background: "#dbeafe", padding: "2px 6px", "border-radius": "4px" }}>{frontendOrigin}</code></div>
            <div style={{ "margin-top": "4px" }}>
              是否在白名单中：
              <Show when={config()!.allowed_origins.includes(frontendOrigin)}>
                <span class="badge badge-green">✅ 是</span>
              </Show>
              <Show when={!config()!.allowed_origins.includes(frontendOrigin)}>
                <span class="badge badge-red">❌ 否（跨域请求将被浏览器阻止）</span>
              </Show>
            </div>
          </div>
        </div>

        <div class="card" style={{ "margin-top": "16px" }}>
          <div class="card-title">💾 数据库信息</div>
          <div class="info-grid">
            <div class="info-item">
              <span class="info-label">SQLite 路径</span>
              <span class="info-value"><code>{config()!.db_path}</code></span>
            </div>
            <div class="info-item">
              <span class="info-label">数据版本</span>
              <span class="info-value"><code>{config()!.data_version}</code></span>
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
