import { InspectionOrder } from '../../entities/inspection-order.entity';

export class StatusActionDto {
  targetStatus: string;
  label: string;
}

export class PermissionsDto {
  editableMatchingModules: string[];
  canSubmitCorrection: boolean;
  availableStatusActions: StatusActionDto[];
  viewOnlyReason: string;
}

export class InspectionOrderDetailDto {
  order: InspectionOrder;
  permissions: PermissionsDto;
}
