import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ActionType, ApplicationStatus } from '../../common/enums/application.enum';
import { UserRole } from '../../common/enums/role.enum';
import { SlaughterApplication } from './application.entity';

@Entity('application_logs')
export class ApplicationLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  applicationId: string;

  @Column({ type: 'varchar', length: 50 })
  actionType: ActionType;

  @Column({ type: 'varchar', length: 40, nullable: true })
  fromStatus: ApplicationStatus;

  @Column({ type: 'varchar', length: 40, nullable: true })
  toStatus: ApplicationStatus;

  @Column({ type: 'varchar', length: 30, nullable: true })
  operatorRole: UserRole;

  @Column({ length: 36, nullable: true })
  operatorId: string;

  @Column({ length: 50, nullable: true })
  operatorName: string;

  @Column({ length: 500, nullable: true })
  remark: string;

  @Column({ length: 500, nullable: true })
  exceptionDetail: string;

  @Column({ type: 'simple-json', nullable: true })
  extraData: Record<string, any>;

  @ManyToOne(() => SlaughterApplication, (app) => app.logs)
  @JoinColumn({ name: 'applicationId' })
  application: SlaughterApplication;

  @CreateDateColumn()
  createdAt: Date;
}
