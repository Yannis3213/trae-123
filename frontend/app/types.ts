export type Role = 
  | 'registrar'
  | 'audit_supervisor' 
  | 'review_leader'
  | 'dispatch_customer_service'
  | 'service_supervisor'
  | 'city_manager';

export type OrderStatus = 
  | 'pending_dispatch'
  | 'processing'
  | 'closed'
  | 'returned_for_correction'
  | 'reviewing'
  | 'completed';

export type OrderCategory = 
  | 'customer_appointment'
  | 'service_dispatch'
  | 'completion_followup';

export type ExceptionType = 
  | 'none'
  | 'material_shortage'
  | 'timeout'
  | 'returned_correction'
  | 'status_conflict';
