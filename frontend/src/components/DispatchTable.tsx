import { Component } from "solid-js";
import { A } from "@solidjs/router";
import { StatusBadge } from "./StatusBadge";
import type { DispatchOrder } from "../types";

export const DispatchTable: Component<{
  items: DispatchOrder[];
}> = (props) => {
  return (
    <div class="overflow-x-auto bg-white rounded-lg shadow">
      <table class="min-w-full divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
              派遣单号
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
              学生姓名
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
              学校 / 专业
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
              企业 / 岗位
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
              状态
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
              主流程
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
              环节
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
              版本
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
              操作
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-200">
          {props.items.length === 0 ? (
            <tr>
              <td colspan="9" class="px-4 py-8 text-center text-gray-400">
                暂无数据
              </td>
            </tr>
          ) : (
            props.items.map((item) => (
              <tr class="hover:bg-gray-50">
                <td class="px-4 py-3 text-sm font-medium text-blue-600">
                  <A href={`/dispatch/${item.id}`}>{item.order_no}</A>
                  {item.is_duplicate && (
                    <span class="ml-2 text-xs text-orange-500">⚠️重复</span>
                  )}
                </td>
                <td class="px-4 py-3 text-sm text-gray-900">{item.student_name}</td>
                <td class="px-4 py-3 text-sm text-gray-600">
                  <div>{item.school_name}</div>
                  <div class="text-xs text-gray-400">{item.major}</div>
                </td>
                <td class="px-4 py-3 text-sm text-gray-600">
                  <div>{item.enterprise_name}</div>
                  <div class="text-xs text-gray-400">{item.position_name}</div>
                </td>
                <td class="px-4 py-3">
                  <StatusBadge status={item.status} type="status" />
                </td>
                <td class="px-4 py-3">
                  <StatusBadge status={item.main_status} type="main" />
                </td>
                <td class="px-4 py-3">
                  <StatusBadge status={item.current_step} type="step" />
                </td>
                <td class="px-4 py-3 text-sm text-gray-500">v{item.version}</td>
                <td class="px-4 py-3 text-sm">
                  <A
                    href={`/dispatch/${item.id}`}
                    class="text-blue-600 hover:text-blue-800"
                  >
                    详情
                  </A>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
};
