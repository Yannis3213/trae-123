import { Link, ErrorComponent } from "@tanstack/react-router";
import type { ErrorRouteProps } from "@tanstack/react-router";

export function DefaultCatchBoundary({ error }: ErrorRouteProps) {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-lg shadow-lg p-6">
        <div className="text-red-600 font-semibold text-lg mb-2">出错了</div>
        <ErrorComponent error={error} />
        <div className="mt-4">
          <Link to="/" className="text-blue-600 hover:underline">
            返回首页
          </Link>
        </div>
      </div>
    </div>
  );
}
