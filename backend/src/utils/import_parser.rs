use crate::models::{CreateOrderRequest, CreateOrderItemRequest, CreateOverseasInfoRequest, CreateCustomsInfoRequest};
use crate::utils::{AppError, AppResult};
use calamine::{Reader, open_workbook_auto, Sheets};
use std::collections::HashMap;
use std::path::Path;

pub struct ImportRow {
    pub row_number: i64,
    pub order_no: Option<String>,
    pub data: HashMap<String, String>,
}

pub enum ImportFileType {
    Csv,
    Excel,
}

pub fn detect_file_type(file_name: &str) -> AppResult<ImportFileType> {
    let ext = Path::new(file_name)
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_lowercase())
        .ok_or_else(|| AppError::BatchImportError("无法识别文件格式".to_string()))?;

    match ext.as_str() {
        "csv" => Ok(ImportFileType::Csv),
        "xlsx" | "xls" => Ok(ImportFileType::Excel),
        _ => Err(AppError::BatchImportError(format!(
            "不支持的文件格式: .{}，请上传 .csv 或 .xlsx 格式文件",
            ext
        ))),
    }
}

pub fn parse_csv(file_path: &str) -> AppResult<Vec<ImportRow>> {
    let mut rdr = csv::Reader::from_path(file_path)?;
    let headers = rdr.headers()?.clone();
    let mut rows = Vec::new();
    let mut row_number = 2;

    for result in rdr.records() {
        let record = result?;
        let mut data = HashMap::new();

        for (i, header) in headers.iter().enumerate() {
            if let Some(value) = record.get(i) {
                data.insert(header.trim().to_string(), value.trim().to_string());
            }
        }

        let order_no = data.get("补货计划单号").or_else(|| data.get("order_no")).cloned();

        rows.push(ImportRow {
            row_number,
            order_no,
            data,
        });

        row_number += 1;
    }

    Ok(rows)
}

pub fn parse_excel(file_path: &str) -> AppResult<Vec<ImportRow>> {
    let mut workbook = open_workbook_auto(file_path)?;
    let mut rows = Vec::new();

    let sheets = workbook.worksheets();
    if sheets.is_empty() {
        return Err(AppError::BatchImportError("Excel 文件为空".to_string()));
    }

    let (_, sheet) = &sheets[0];
    if sheet.is_empty() {
        return Err(AppError::BatchImportError("Excel 文件为空".to_string()));
    }

    let headers: Vec<String> = sheet.rows().next()
        .ok_or_else(|| AppError::BatchImportError("Excel 文件没有表头行".to_string()))?
        .iter()
        .map(|c| c.to_string().trim().to_string())
        .collect();

    for (row_idx, row) in sheet.rows().enumerate().skip(1) {
        let mut data = HashMap::new();
        for (col_idx, cell) in row.iter().enumerate() {
            if let Some(header) = headers.get(col_idx) {
                data.insert(header.clone(), cell.to_string().trim().to_string());
            }
        }

        let order_no = data.get("补货计划单号").or_else(|| data.get("order_no")).cloned();

        rows.push(ImportRow {
            row_number: (row_idx + 1) as i64,
            order_no,
            data,
        });
    }

    Ok(rows)
}

pub fn parse_import_row(row: &ImportRow) -> AppResult<CreateOrderRequest> {
    let data = &row.data;

    let get_value = |key: &str| -> AppResult<String> {
        data.get(key)
            .or_else(|| data.get(&key.to_lowercase()))
            .filter(|v| !v.is_empty())
            .cloned()
            .ok_or_else(|| AppError::ValidationError(format!("第{}行: 必填字段[{}]缺失", row.row_number, key)))
    };

    let get_optional = |key: &str| -> Option<String> {
        data.get(key)
            .or_else(|| data.get(&key.to_lowercase()))
            .filter(|v| !v.is_empty())
            .cloned()
    };

    let parse_i64 = |key: &str| -> AppResult<i64> {
        get_value(key)?
            .parse::<i64>()
            .map_err(|_| AppError::ValidationError(format!("第{}行: 字段[{}]必须是整数", row.row_number, key)))
    };

    let parse_f64 = |key: &str| -> AppResult<f64> {
        get_value(key)?
            .parse::<f64>()
            .map_err(|_| AppError::ValidationError(format!("第{}行: 字段[{}]必须是数字", row.row_number, key)))
    };

    let order_no = get_value("补货计划单号").or_else(|_| get_value("order_no"))?;
    let source = get_value("来源").or_else(|_| get_value("source"))?;
    let overseas_warehouse = get_value("海外仓").or_else(|_| get_value("overseas_warehouse"))?;

    let sku = get_value("SKU").or_else(|_| get_value("sku"))?;
    let product_name = get_value("商品名称").or_else(|_| get_value("product_name"))?;
    let quantity = parse_i64("数量").or_else(|_| parse_i64("quantity"))?;
    let unit_price = parse_f64("单价").or_else(|_| parse_f64("unit_price"))?;

    let item = CreateOrderItemRequest {
        sku,
        product_name,
        quantity,
        unit_price,
        currency: get_optional("币种").or_else(|| get_optional("currency")),
        origin_country: get_optional("原产国").or_else(|| get_optional("origin_country")),
        hs_code: get_optional("HS编码").or_else(|| get_optional("hs_code")),
        weight_per_unit: get_optional("单重").or_else(|| get_optional("weight_per_unit"))
            .and_then(|v| v.parse::<f64>().ok()),
        volume_per_unit: get_optional("单体体积").or_else(|| get_optional("volume_per_unit"))
            .and_then(|v| v.parse::<f64>().ok()),
        remarks: get_optional("商品备注").or_else(|| get_optional("item_remarks")),
    };

    let overseas_info = if get_optional("仓库编码").is_some() || get_optional("warehouse_code").is_some() {
        Some(CreateOverseasInfoRequest {
            warehouse_code: get_value("仓库编码").or_else(|_| get_value("warehouse_code"))?,
            warehouse_name: get_value("仓库名称").or_else(|_| get_value("warehouse_name"))?,
            expected_delivery_date: get_optional("预计到货日期").or_else(|| get_optional("expected_delivery_date")),
            logistics_provider: get_optional("物流商").or_else(|| get_optional("logistics_provider")),
            shipping_method: get_optional("运输方式").or_else(|| get_optional("shipping_method")),
            insurance_amount: get_optional("保险金额").or_else(|| get_optional("insurance_amount"))
                .and_then(|v| v.parse::<f64>().ok()),
        })
    } else {
        None
    };

    let customs_info = if get_optional("报关单号").is_some() || get_optional("declaration_no").is_some() {
        Some(CreateCustomsInfoRequest {
            declaration_no: get_optional("报关单号").or_else(|| get_optional("declaration_no")),
            customs_broker: get_optional("报关行").or_else(|| get_optional("customs_broker")),
            declaration_type: get_optional("报关类型").or_else(|| get_optional("declaration_type")),
            documents: get_optional("随附单证").or_else(|| get_optional("documents")),
        })
    } else {
        None
    };

    Ok(CreateOrderRequest {
        order_no,
        batch_no: get_optional("批次号").or_else(|| get_optional("batch_no")),
        source,
        overseas_warehouse,
        customs_declaration_no: get_optional("统一报关单号").or_else(|| get_optional("customs_declaration_no")),
        remarks: get_optional("备注").or_else(|| get_optional("remarks")),
        items: vec![item],
        overseas_info,
        customs_info,
    })
}

pub fn validate_row(row: &ImportRow) -> Vec<(String, String, Option<String>)> {
    let mut errors = Vec::new();
    let data = &row.data;

    let required_fields = ["补货计划单号", "来源", "海外仓", "SKU", "商品名称", "数量", "单价"];
    let required_fields_en = ["order_no", "source", "overseas_warehouse", "sku", "product_name", "quantity", "unit_price"];

    for i in 0..required_fields.len() {
        let value = data.get(required_fields[i])
            .or_else(|| data.get(required_fields_en[i]))
            .filter(|v| !v.is_empty());

        if value.is_none() {
            errors.push((
                "4002".to_string(),
                format!("必填字段[{}]缺失", required_fields[i]),
                Some(required_fields[i].to_string()),
            ));
        }
    }

    if let Some(qty) = data.get("数量").or_else(|| data.get("quantity")) {
        if qty.parse::<i64>().map_or(true, |v| v <= 0) {
            errors.push((
                "4002".to_string(),
                "数量必须大于0".to_string(),
                Some("数量".to_string()),
            ));
        }
    }

    if let Some(price) = data.get("单价").or_else(|| data.get("unit_price")) {
        if price.parse::<f64>().map_or(true, |v| v <= 0.0) {
            errors.push((
                "4002".to_string(),
                "单价必须大于0".to_string(),
                Some("单价".to_string()),
            ));
        }
    }

    errors
}
