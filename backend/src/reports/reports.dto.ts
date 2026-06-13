export class CreateReportDto {
  title: string;
  module: 'weekly' | 'deviation' | 'owner';
  content: string;
  creatorId: string;
  offlineLedgerNo?: string;
}

export class UpdateReportDto {
  title?: string;
  content?: string;
  version: number;
}

export class ActionDto {
  operatorId: string;
  operatorRole: 'registrar' | 'reviewer' | 'approver';
  comment?: string;
  version: number;
}

export class BatchImportDto {
  operatorId: string;
  importSource: string;
  reports: Array<{
    reportNo: string;
    title: string;
    module: 'weekly' | 'deviation' | 'owner';
    content: string;
    offlineLedgerNo?: string;
  }>;
}

export class QueryReportDto {
  status?: string;
  module?: string;
  creatorId?: string;
  currentHandlerId?: string;
  startDate?: string;
  endDate?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}
