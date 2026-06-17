export type CertificateStatus =
  | '待签收'
  | '异常回传'
  | '签收完成'
  | '顺利办结'
  | '缺料'
  | '超时'
  | '退回补正'
  | '状态冲突';

export type Priority = '高' | '中' | '低';

export type WarningLevel = '红色预警' | '橙色预警' | '黄色预警' | '无';

export type Role = '招生顾问' | '教务主管' | '校务负责人';

export type ProcessingResult =
  | '顺利办结'
  | '缺料'
  | '退回补正'
  | '状态冲突';
