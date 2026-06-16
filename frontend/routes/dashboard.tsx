import { Handlers, PageProps } from "$fresh/server.ts";
import Layout from "../components/Layout.tsx";
import DashboardContent from "../islands/DashboardContent.tsx";
import { UserInfo, DashboardStatistics } from "../utils/types.ts";

interface DashboardData {
  user: UserInfo | null;
  initialStats: DashboardStatistics | null;
}

export const handler: Handlers = {
  async GET(req, ctx) {
    return ctx.render({ user: null, initialStats: null });
  },
};

export default function Dashboard(props: PageProps<DashboardData>) {
  return (
    <Layout user={props.data.user} currentPage="dashboard">
      <div id="dashboard-root"></div>
      <script
        dangerouslySetInnerHTML={{
          __html: `
            (function() {
              const token = localStorage.getItem('token');
              const userStr = localStorage.getItem('user');
              
              if (!token || !userStr) {
                window.location.href = '/login';
                return;
              }
              
              const user = JSON.parse(userStr);
              
              async function loadStats() {
                try {
                  const response = await fetch('http://127.0.0.1:8009/api/v1/statistics/dashboard', {
                    headers: {
                      'Authorization': 'Bearer ' + token,
                      'Content-Type': 'application/json'
                    }
                  });
                  const data = await response.json();
                  return data.code === 0 ? data.data : null;
                } catch (e) {
                  return null;
                }
              }
              
              function render(stats) {
                const root = document.getElementById('dashboard-root');
                const userScript = document.createElement('script');
                userScript.textContent = 'window.__USER__ = ' + JSON.stringify(user) + ';';
                userScript.type = 'application/json';
                userScript.id = 'user-data';
                document.head.appendChild(userScript);
                
                const statsScript = document.createElement('script');
                statsScript.textContent = 'window.__STATS__ = ' + JSON.stringify(stats) + ';';
                statsScript.type = 'application/json';
                statsScript.id = 'stats-data';
                document.head.appendChild(statsScript);
              }
              
              loadStats().then(stats => render(stats));
            })();
          `,
        }}
      />
      <ClientDashboard />
    </Layout>
  );
}

function ClientDashboard() {
  return (
    <div id="client-dashboard-mount"></div>
  );
}
