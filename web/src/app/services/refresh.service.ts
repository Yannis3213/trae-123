import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class RefreshService {
  private refreshStatsSource = new Subject<void>();
  private refreshWarningsSource = new Subject<void>();

  refreshStats$ = this.refreshStatsSource.asObservable();
  refreshWarnings$ = this.refreshWarningsSource.asObservable();

  triggerStats() { this.refreshStatsSource.next(); }
  triggerWarnings() { this.refreshWarningsSource.next(); }
  triggerAll() { this.triggerStats(); this.triggerWarnings(); }
}
