import { useParams, Link } from "@remix-run/react";
import RecordDetail from "~/components/RecordDetail";

export default function RecordDetailPage() {
  const params = useParams();
  const id = params.id || "";

  return (
    <div className="p-6">
      <nav className="flex items-center gap-2 text-sm text-gray-500 mb-4">
        <Link to="/" className="hover:text-blue-600 transition-colors">
          工作台
        </Link>
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
        </svg>
        <span className="text-gray-800 font-medium">记录详情</span>
      </nav>
      <RecordDetail recordId={id} />
    </div>
  );
}
