export class CreateReportDto {
  title: string;
  module: 'weekly' | 'deviation' | 'owner';
  content: string;
  creatorId: string;
  offlineLedgerNo?: string;
}

export class UpdateReportDto {
  operatorId: string;
  title?: string;
  content?: string;
  version: number;
}

export class ActionDto {
  operatorId: string;
  comment?: string;
  version?: number;
}

export class CorrectDto {
  operatorId: string;
  title?: string;
  content?: string;
  version: number;
  comment?: string;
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
