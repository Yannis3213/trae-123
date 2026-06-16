import { Head } from "$fresh/runtime.ts";

export default function NotFound() {
  return (
    <>
      <Head>
        <title>404 - 页面不存在</title>
      </Head>
      <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50">
        <h1 className="text-6xl font-bold text-gray-300">404</h1>
        <p className="mt-4 text-gray-600">页面不存在</p>
        <a href="/" className="mt-6 text-blue-600 hover:underline">返回首页</a>
      </div>
    </>
  );
}
