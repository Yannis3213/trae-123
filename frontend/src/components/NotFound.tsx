import { Link } from "@tanstack/react-router";

export function NotFound() {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-lg shadow-lg p-6 text-center">
        <div className="text-6xl mb-4">404</div>
        <div className="text-gray-700 text-lg mb-4">页面未找到</div>
        <Link to="/dashboard" className="text-blue-600 hover:underline">
          返回工作台
        </Link>
      </div>
    </div>
  );
}
