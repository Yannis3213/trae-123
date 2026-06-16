export class CreateVisitorApplicationDto {
  visitor_name: string;
  visitor_phone?: string;
  visitor_id_card?: string;
  company_name: string;
  host_name?: string;
  host_department?: string;
  visit_purpose?: string;
  visit_date: string;
  expected_entry_time?: string;
  expected_exit_time?: string;
  vehicle_plate?: string;
  materials_status?: string;
  missing_materials_desc?: string;
  module?: string;
  audit_notes?: string;
  operator?: string;
  operator_role?: string;
}

export class TransitionStatusDto {
  new_status: string;
  operator: string;
  operator_role: string;
  notes?: string;
  exception_reason?: string;
}

export class BatchTransitionDto {
  ids: number[];
  new_status: string;
  operator: string;
  operator_role: string;
  notes?: string;
  exception_reason?: string;
}

export class ReturnForCorrectionDto {
  operator: string;
  operator_role: string;
  exception_reason: string;
  notes?: string;
}

export class QueryVisitorApplicationDto {
  status?: string;
  module?: string;
  is_overdue?: number;
  materials_status?: string;
  handler?: string;
  keyword?: string;
  page?: number;
  pageSize?: number;
  dateFrom?: string;
  dateTo?: string;
}

export class MaterialItemDto {
  material_name: string;
  material_status: 'pending' | 'supplemented' | 'verified';
  remarks?: string;
  supplemented_by?: string;
  supplement_time?: string;
}

export class SupplementMaterialsDto {
  operator: string;
  operator_role: string;
  materials: MaterialItemDto[];
  notes?: string;
  auto_transition?: boolean;
}

export class ReviewConflictDto {
  operator: string;
  operator_role: string;
  review_result: 'resolved' | 'rejected' | 'escalated';
  review_notes: string;
  exception_reason?: string;
  auto_transition?: boolean;
}

export class ReleaseOverdueDto {
  operator: string;
  operator_role: string;
  release_notes: string;
  exception_reason?: string;
  notes?: string;
}
