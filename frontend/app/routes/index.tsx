import { useState, useEffect } from "react";
import RecordQueue from "~/components/RecordQueue";
import EvidenceSidebar from "~/components/EvidenceSidebar";
import { useApp } from "~/root";

export default function IndexPage() {
  const { currentRole } = useApp();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setSelectedIds([]);
    setRefreshKey((k) => k + 1);
  }, [currentRole]);

  if (!mounted) return null;

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800 mb-1">免疫记录工作台</h1>
        <p className="text-sm text-gray-500">
          以 <span className="font-medium text-purple-600">{currentRole === "breeder" ? "饲养员" : currentRole === "vet" ? "兽医主管" : "场长"}</span>{" "}
          角色查看和处理相关免疫记录
        </p>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 h-[calc(100vh-12rem)]">
        <div className="flex-1 min-w-0 lg:w-[70%]">
          <RecordQueue
            selectedIds={selectedIds}
            onSelectChange={setSelectedIds}
            refreshKey={refreshKey}
          />
        </div>
        <div className="w-full lg:w-[30%] lg:flex-shrink-0">
          <EvidenceSidebar />
        </div>
      </div>
    </div>
  );
}
