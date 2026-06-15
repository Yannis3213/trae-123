import { Suspense } from "solid-js";
import { Body, FileRoutes, Head, Html, Meta, Scripts, Title } from "@solidjs/start";
import { Layout } from "./components/Layout";
import { AuthProvider } from "./lib/auth";

export default function Root() {
  return (
    <Html lang="zh-CN">
      <Head>
        <Title>B2B批发平台 - 批量导入后校验授信申请系统</Title>
        <Meta charset="utf-8" />
        <Meta name="viewport" content="width=device-width, initial-scale=1" />
        <script src="https://cdn.tailwindcss.com"></script>
      </Head>
      <Body class="bg-gray-50">
        <AuthProvider>
          <Layout>
            <Suspense fallback={<div class="p-12 text-center text-gray-400">加载中...</div>}>
              <FileRoutes />
            </Suspense>
          </Layout>
        </AuthProvider>
        <Scripts />
      </Body>
    </Html>
  );
}
