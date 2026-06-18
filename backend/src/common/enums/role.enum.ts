export enum UserRole {
  FEEDER = 'FEEDER',
  VET_SUPERVISOR = 'VET_SUPERVISOR',
  FARM_MANAGER = 'FARM_MANAGER',
}

export const RoleDisplayMap: Record<UserRole, string> = {
  [UserRole.FEEDER]: '饲养员',
  [UserRole.VET_SUPERVISOR]: '兽医主管',
  [UserRole.FARM_MANAGER]: '场长',
};
