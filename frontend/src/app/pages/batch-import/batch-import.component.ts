import { Component } from "@angular/core";
import { ApiService } from "../../services/api.service";

@Component({
  selector: "app-batch-import",
  templateUrl: "./batch-import.component.html",
})
export class BatchImportComponent {
  importJson = "";
  batchNo = "";
  result: any = null;
  error = "";
  importing = false;

  sampleData = [
    {
      order_no: "ZGCS-2026-IMP01",
      customer_name: "测试导入企业A",
      test_item: "废水COD",
      original_result: "超标(250mg/L)",
      rectification_requirement: "限期整改并复测",
      retest_date: "2026-07-15",
      retest_result: "",
      status: "pending_review",
      evidence: "现场照片-IMP01.jpg",
      exception_reason: "",
    },
    {
      order_no: "ZGCS-2026-005",
      customer_name: "明达印染公司",
      test_item: "废气VOCs",
      original_result: "超标(45mg/m³)",
      rectification_requirement: "升级处理设备后复测",
      retest_date: "2026-06-20",
      retest_result: "达标(15mg/m³)",
      status: "review_passed",
      evidence: "复测报告-005-v2.pdf;补充检测数据.xlsx",
      exception_reason: "",
    },
    {
      order_no: "ZGCS-2026-006",
      customer_name: "昌盛食品加工厂",
      test_item: "废水氨氮",
      original_result: "超标(28mg/L)",
      rectification_requirement: "改造生化池后复测",
      retest_date: "2026-06-18",
      retest_result: "达标(12mg/L)",
      status: "pending_review",
      evidence: "复测报告-006.pdf;补充数据.xlsx",
      exception_reason: "",
    },
  ];

  constructor(private api: ApiService) {}

  fillSample(): void {
    this.importJson = JSON.stringify(this.sampleData, null, 2);
  }

  doImport(): void {
    this.error = "";
    this.result = null;
    this.importing = true;

    let orders: any[];
    try {
      orders = JSON.parse(this.importJson);
      if (!Array.isArray(orders)) {
        throw new Error("数据必须是数组格式");
      }
    } catch (e: any) {
      this.error = "JSON 格式错误：" + e.message;
      this.importing = false;
      return;
    }

    this.api.batchImport(this.batchNo, orders).subscribe({
      next: (res) => {
        this.result = res;
        this.importing = false;
      },
      error: (err) => {
        this.error = err.error?.error || "导入失败";
        this.importing = false;
      },
    });
  }
}
