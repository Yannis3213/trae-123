import pandas as pd
import os


def generate_import_template(output_path: str = "./data/访客预约批量导入模板.xlsx"):
    os.makedirs(os.path.dirname(output_path), exist_ok=True)

    data = [
        {
            "访客姓名": "张三",
            "访客电话": "13900000001",
            "访客身份证": "110101199001010001",
            "访客单位": "示例科技有限公司",
            "被访部门": "技术部",
            "被访人": "李经理",
            "被访人电话": "13800000001",
            "访问日期": "2025-06-20",
            "开始时间": "09:00",
            "结束时间": "11:00",
            "访问事由": "项目对接",
            "访问区域": "A栋3楼研发区",
            "访客人数": 2,
            "车辆信息": "京A12345",
            "携带物品": "笔记本电脑2台"
        },
        {
            "访客姓名": "李四",
            "访客电话": "13900000002",
            "访客身份证": "110101199002020002",
            "访客单位": "示例贸易有限公司",
            "被访部门": "市场部",
            "被访人": "王主管",
            "被访人电话": "13800000002",
            "访问日期": "2025-06-21",
            "开始时间": "14:00",
            "结束时间": "16:00",
            "访问事由": "商务洽谈",
            "访问区域": "B栋2楼会客区",
            "访客人数": 1,
            "车辆信息": "",
            "携带物品": ""
        }
    ]

    df = pd.DataFrame(data)

    with pd.ExcelWriter(output_path, engine='openpyxl') as writer:
        df.to_excel(writer, index=False, sheet_name='访客预约数据')

        instructions = pd.DataFrame([
            ["批量导入模板说明"],
            [""],
            ["必填字段（不能为空）："],
            ["  - 访客姓名"],
            ["  - 访客电话"],
            ["  - 被访部门"],
            ["  - 被访人"],
            ["  - 被访人电话"],
            ["  - 访问日期（格式：YYYY-MM-DD）"],
            ["  - 开始时间（格式：HH:MM）"],
            ["  - 结束时间（格式：HH:MM）"],
            ["  - 访问事由"],
            [""],
            ["可选字段："],
            ["  - 访客身份证"],
            ["  - 访客单位"],
            ["  - 访问区域"],
            ["  - 访客人数（默认1）"],
            ["  - 车辆信息"],
            ["  - 携带物品"],
            [""],
            ["注意事项："],
            ["  1. 同一访客同一天只能有一条预约记录"],
            ["  2. 手机号建议11位有效号码"],
            ["  3. 访问日期不能早于导入日期"],
            ["  4. 时间格式必须正确，否则会导入失败"],
            ["  5. 第一行为表头，请勿修改"],
            ["  6. 请从第二行开始填写数据"],
            ["  7. 带*号的行为示例数据，导入前请删除或修改"]
        ])
        instructions.to_excel(writer, index=False, header=False, sheet_name='填写说明')

    print(f"✓ 批量导入模板已生成: {output_path}")
    return output_path


def generate_test_batch_data(output_path: str = "./data/测试批量导入数据.xlsx"):
    os.makedirs(os.path.dirname(output_path), exist_ok=True)

    data = []
    for i in range(10):
        suffix = f"{i+1:02d}"
        has_error = i >= 8

        row = {
            "访客姓名": f"测试访客{suffix}",
            "访客电话": "139000000" + suffix if not has_error else "",
            "访客身份证": f"1101011990{suffix}000{i+1}",
            "访客单位": f"测试公司{suffix}号",
            "被访部门": "技术部" if i % 2 == 0 else "市场部",
            "被访人": "李经理" if i % 2 == 0 else "王主管",
            "被访人电话": "1380000000" + suffix,
            "访问日期": "2025-06-20" if not has_error else "无效日期",
            "开始时间": f"{9 + i % 4:02d}:00",
            "结束时间": f"{11 + i % 4:02d}:00",
            "访问事由": f"测试访问事由{i+1}",
            "访问区域": f"A栋{i+1}楼",
            "访客人数": (i % 3) + 1,
            "车辆信息": f"京A{i+1:05d}" if i % 2 == 0 else "",
            "携带物品": f"测试物品{i+1}" if i % 3 == 0 else ""
        }
        data.append(row)

    df = pd.DataFrame(data)
    df.to_excel(output_path, index=False, sheet_name='访客预约数据')

    print(f"✓ 测试批量数据已生成: {output_path}（包含8条成功、2条失败测试数据）")
    return output_path


if __name__ == "__main__":
    generate_import_template()
    generate_test_batch_data()
    print("\n模板文件说明：")
    print("  - 访客预约批量导入模板.xlsx：正式导入模板，含填写说明")
    print("  - 测试批量导入数据.xlsx：测试用数据，可用于验证批量导入功能")
