import { Handlers, PageProps } from "$fresh/server.ts";
import LoginForm from "../islands/LoginForm.tsx";

interface ExplanationData {
  title: string;
  content: string;
  roles: Array<{ role: string; name: string; description: string }>;
}

export const handler: Handlers = {
  async GET(_req, ctx) {
    try {
      const resp = await fetch("http://localhost:8008/api/auth/explanation");
      if (resp.ok) {
        const data = await resp.json();
        return ctx.render(data);
      }
    } catch (_e) {
      // Use fallback data
    }
    return ctx.render({
      title: "膳食确认单权限校验说明",
      content: `
为保障幼儿园膳食管理的规范性和安全性，系统采用三级岗位权限分离机制：

【为什么需要权限校验】
1. 岗位职责明确：不同岗位处理不同环节，避免权责不清
2. 数据安全隔离：敏感信息仅授权人员可见
3. 流程可追溯：每一步操作都有明确的经办人记录
4. 合规性要求：符合教育部门幼儿园膳食管理规范

【三类岗位职责】
1. 膳食确认登记员：
   - 发起补正申请
   - 提交补正材料
   - 查看待确认和异常单据

2. 膳食确认审核主管：
   - 办理膳食确认
   - 标记异常状态
   - 复查异常单据

3. 幼儿园复核负责人：
   - 最终复核确认
   - 归档完成的确认单
   - 查看全量统计数据

【队列流转顺序】
班主任建单 → 保健老师推进 → 园长复核

每个环节只能由对应岗位处理，确保流程规范。
      `,
      roles: [
        { role: "registrar", name: "膳食确认登记员", description: "发起补正、提交补正材料" },
        { role: "supervisor", name: "膳食确认审核主管", description: "办理确认、标记异常、复查" },
        { role: "principal", name: "幼儿园复核负责人", description: "复核、归档、查看统计" },
      ],
    });
  },
};

export default function Home({ data }: PageProps<ExplanationData>) {
  const parseContent = (content: string) => {
    const lines = content.trim().split("\n").map((l) => l.trim()).filter((l) => l);
    const sections: { title: string; items: string[] }[] = [];
    let currentSection: { title: string; items: string[] } | null = null;

    for (const line of lines) {
      if (line.startsWith("【") && line.endsWith("】")) {
        if (currentSection) {
          sections.push(currentSection);
        }
        currentSection = { title: line.slice(1, -1), items: [] };
      } else if (currentSection) {
        currentSection.items.push(line);
      }
    }
    if (currentSection) {
      sections.push(currentSection);
    }
    return sections;
  };

  const sections = parseContent(data.content);

  const getRoleColor = (role: string) => {
    switch (role) {
      case "registrar":
        return "bg-indigo-100 text-indigo-800 border-indigo-200";
      case "supervisor":
        return "bg-teal-100 text-teal-800 border-teal-200";
      case "principal":
        return "bg-rose-100 text-rose-800 border-rose-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const getRoleIcon = (role: string) => {
    switch (role) {
      case "registrar":
        return "📝";
      case "supervisor":
        return "✅";
      case "principal":
        return "📋";
      default:
        return "👤";
    }
  };

  return (
    <div class="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50">
      <div class="container mx-auto px-4 py-8">
        <div class="text-center mb-8">
          <h1 class="text-3xl md:text-4xl font-bold text-gray-800 mb-2">
            🏫 幼儿园-月底集中处理膳食确认单系统
          </h1>
          <p class="text-gray-600">规范流程 · 权责清晰 · 安全可追溯</p>
        </div>

        <div class="grid lg:grid-cols-5 gap-8">
          <div class="lg:col-span-3 space-y-6">
            <div class="bg-white rounded-xl shadow-lg p-6 border-l-4 border-blue-500">
              <div class="flex items-center gap-3 mb-4">
                <div class="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center text-2xl">
                  🔐
                </div>
                <div>
                  <h2 class="text-xl font-bold text-gray-800">{data.title}</h2>
                  <p class="text-sm text-gray-500">了解为什么膳食确认单需要停在权限校验环节</p>
                </div>
              </div>

              <div class="space-y-6">
                {sections.map((section, idx) => (
                  <div key={idx}>
                    <h3 class="text-lg font-semibold text-gray-800 mb-2 flex items-center gap-2">
                      <span class="w-6 h-6 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs">
                        {idx + 1}
                      </span>
                      {section.title}
                    </h3>
                    <div class="ml-8 space-y-1">
                      {section.items.map((item, iIdx) => (
                        <p key={iIdx} class="text-gray-600 text-sm leading-relaxed">
                          {item}
                        </p>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div class="bg-white rounded-xl shadow-lg p-6">
              <h3 class="text-lg font-semibold text-gray-800 mb-4">👥 三类岗位说明</h3>
              <div class="grid md:grid-cols-3 gap-4">
                {data.roles.map((role) => (
                  <div
                    key={role.role}
                    class={`p-4 rounded-lg border ${getRoleColor(role.role)}`}
                  >
                    <div class="text-3xl mb-2">{getRoleIcon(role.role)}</div>
                    <div class="font-semibold mb-1">{role.name}</div>
                    <div class="text-xs opacity-80">{role.description}</div>
                  </div>
                ))}
              </div>
            </div>

            <div class="bg-white rounded-xl shadow-lg p-6">
              <h3 class="text-lg font-semibold text-gray-800 mb-4">🔄 业务流程队列</h3>
              <div class="flex items-center justify-center gap-4 flex-wrap">
                <div class="bg-yellow-50 border border-yellow-200 rounded-lg p-4 text-center">
                  <div class="text-2xl mb-1">👩‍🏫</div>
                  <div class="font-medium text-gray-800">班主任</div>
                  <div class="text-xs text-gray-500">建单</div>
                </div>
                <div class="text-2xl text-gray-400">→</div>
                <div class="bg-green-50 border border-green-200 rounded-lg p-4 text-center">
                  <div class="text-2xl mb-1">👩‍⚕️</div>
                  <div class="font-medium text-gray-800">保健老师</div>
                  <div class="text-xs text-gray-500">推进</div>
                </div>
                <div class="text-2xl text-gray-400">→</div>
                <div class="bg-purple-50 border border-purple-200 rounded-lg p-4 text-center">
                  <div class="text-2xl mb-1">👨‍💼</div>
                  <div class="font-medium text-gray-800">园长</div>
                  <div class="text-xs text-gray-500">复核</div>
                </div>
              </div>
              <p class="text-center text-sm text-gray-500 mt-4">
                每个环节只能由对应岗位处理，确保流程规范，责任到人
              </p>
            </div>
          </div>

          <div class="lg:col-span-2">
            <div class="sticky top-8">
              <LoginForm />
              <div class="mt-4 text-center text-sm text-gray-500">
                <p>系统版本：v1.0.0 | 前端端口：3008 | 后端端口：8008</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
