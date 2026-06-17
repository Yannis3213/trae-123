import React from "react";

export function DefaultCatchBoundary({ error }: { error: Error }) {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-lg shadow-lg p-6">
        <div className="text-red-600 font-semibold text-lg mb-2">出错了</div>
        <div className="text-gray-700 text-sm">{error.message}</div>
      </div>
    </div>
  );
}

export function NotFound() {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-lg shadow-lg p-6 text-center">
        <div className="text-6xl mb-4">404</div>
        <div className="text-gray-700 text-lg mb-4">页面未找到</div>
      </div>
    </div>
  );
}
