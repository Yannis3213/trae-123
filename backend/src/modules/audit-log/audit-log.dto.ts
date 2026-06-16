export class CreateAuditLogDto {
  application_id: number;
  application_no: string;
  operator: string;
  operator_role: string;
  action: string;
  old_status?: string;
  new_status?: string;
  old_handler?: string;
  new_handler?: string;
  exception_reason?: string;
  failure_reason?: string;
  notes?: string;
  version?: number;
}

export class QueryAuditLogDto {
  application_no?: string;
  operator_role?: string;
  action?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number = 1;
  pageSize?: number = 10;
}
