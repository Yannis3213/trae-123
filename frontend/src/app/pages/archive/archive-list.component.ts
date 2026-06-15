import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { VisitListComponent } from '../../components/visit-list.component';
import { VisitService } from '../../services/visit.service';
import { AuthService } from '../../services/auth.service';
import {
  VisitRecord,
  VisitRecordQuery,
  PaginatedResponse,
} from '../../models/types';

@Component({
  selector: 'app-archive-list',
  standalone: true,
  imports: [CommonModule, VisitListComponent],
  template: `
    <visit-list
      title="复核归档"
      description="所队负责人复核已处理的走访记录，完成最终归档"
      [statuses]="['closed', 'processing', 'pending_dispatch']"
      [defaultStatus]="'closed'"
      [data]="records"
      (dataChange)="onQuery($event)"
    ></visit-list>
  `,
  styles: [],
})
export class ArchiveListComponent {
  records: PaginatedResponse<VisitRecord> | null = null;

  constructor(private visitService: VisitService, public auth: AuthService) {}

  onQuery(query: VisitRecordQuery) {
    this.visitService.list(query).subscribe({
      next: (d) => (this.records = d),
      error: (e) => console.error(e),
    });
  }
}
