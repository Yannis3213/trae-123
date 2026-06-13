'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PackageOpen, Search, RefreshCw, MapPin } from 'lucide-react';
import { apiListEquipments } from '@/lib/api';
import { Equipment } from '@/types';

export default function EquipmentsPage() {
  const [kw, setKw] = useState('');
  const [category, setCategory] = useState('');
  const [onlyAvail, setOnlyAvail] = useState(false);
  const [list, setList] = useState<Equipment[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      setList(
        await apiListEquipments({
          keyword: kw || undefined,
          category: category || undefined,
          only_available: onlyAvail,
        }),
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [category, onlyAvail]);

  const cats = Array.from(new Set(list.map((e) => e.category)));

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <PackageOpen size={22} className="text-brand-600" />
          <div>
            <h2 className="text-xl font-bold text-gray-900">实训设备库</h2>
            <div className="text-xs text-gray-500">
              发起借用单时可从此库选择设备，自动关联预约与可用量
            </div>
          </div>
        </div>
        <Link href="/orders/new" className="btn-primary">
          发起借用单
        </Link>
      </div>

      <div className="card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            className="input pl-9"
            value={kw}
            onChange={(e) => setKw(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            placeholder="搜索编号/名称/型号"
          />
        </div>
        <select className="select !w-auto" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">全部类别</option>
          {cats.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={onlyAvail} onChange={(e) => setOnlyAvail(e.target.checked)} />
          仅看可用
        </label>
        <button className="btn-ghost" onClick={load}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          搜索
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {list.map((e) => {
          const pct = e.total_quantity ? e.available_quantity / e.total_quantity : 0;
          return (
            <div key={e.id} className="card p-5 hover:shadow-md transition">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <div className="text-xs font-mono text-gray-400">{e.code}</div>
                  <div className="font-semibold text-gray-900 text-lg">{e.name}</div>
                </div>
                <span className="tag">{e.category}</span>
              </div>
              <div className="text-sm text-gray-600 space-y-1 mb-4">
                <div className="flex items-center gap-1.5">
                  <span className="text-gray-400">型号</span>
                  {e.model || '-'}
                </div>
                <div className="flex items-center gap-1.5">
                  <MapPin size={12} className="text-gray-400" />
                  {e.location || '-'}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-gray-400">可用</span>
                  <b
                    className={
                      pct > 0.5
                        ? 'text-emerald-600'
                        : pct > 0
                          ? 'text-amber-600'
                          : 'text-rose-600'
                    }
                  >
                    {e.available_quantity}
                  </b>
                  <span className="text-gray-400">/ {e.total_quantity}</span>
                </div>
              </div>
              <div className="w-full h-1.5 rounded-full bg-gray-100 overflow-hidden mb-4">
                <div
                  className={`h-full ${
                    pct > 0.5 ? 'bg-emerald-500' : pct > 0 ? 'bg-amber-500' : 'bg-rose-500'
                  }`}
                  style={{ width: `${Math.round(pct * 100)}%` }}
                />
              </div>
              <Link
                href={`/orders/new?eq=${e.id}`}
                className="btn-primary w-full !py-1.5 text-xs"
              >
                借用此设备
              </Link>
            </div>
          );
        })}
      </div>
      {list.length === 0 && !loading && (
        <div className="card p-16 text-center text-gray-400">暂无设备</div>
      )}
    </div>
  );
}
