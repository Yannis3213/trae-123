import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { ReleaseApplicationService } from '../../services/release-application.service';
import {
  ReleaseApplication,
  StatisticsData,
  StatusDisplayNames,
  PriorityDisplayNames,
  User,
  Role
} from '../../models/release-application.model';
import { AuthService } from '../../services/auth.service';

interface StatCard {
  title: string;
  value: number;
  icon: string;
  color: string;
  bg: string;
  border: string;
}

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css']
})
export class DashboardComponent implements OnInit {
  loading = false;
  stats: StatisticsData | null = null;
  user: User | null = null;
  statusDisplayNames = StatusDisplayNames;
  priorityDisplayNames = PriorityDisplayNames;

  statCards: StatCard[] = [];

  constructor(
    private releaseService: ReleaseApplicationService,
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.user = this.authService.getCurrentUser();
    this.loadData();
  }

  async loadData(): Promise<void> {
    this.loading = true;
    try {
      this.stats = await this.releaseService.getStatistics();
      this.buildStatCards();
    } finally {
      this.loading = false;
    }
  }

  buildStatCards(): void {
    if (!this.stats) return;
    this.statCards = [
      { title: '待我处理', value: this.stats.pendingMine, icon: 'inbox', color: '#1677ff', bg: '#e6f4ff', border: '#91caff' },
      { title: '待补正', value: this.stats.pendingCorrection, icon: 'warning', color: '#fa8c16', bg: '#fff7e6', border: '#ffd591' },
      { title: '复核中', value: this.stats.reviewing, icon: 'hourglass', color: '#722ed1', bg: '#f9f0ff', border: '#d3adf7' },
      { title: '已办结', value: this.stats.completed, icon: 'check-circle', color: '#52c41a', bg: '#f6ffed', border: '#b7eb8f' },
      { title: '超期数', value: this.stats.overdue, icon: 'clock-circle', color: '#ff4d4f', bg: '#fff1f0', border: '#ffa39e' }
    ];
  }

  goList(filter?: string): void {
    this.router.navigate(['/applications'], { queryParams: filter ? { filter } : undefined });
  }

  goDetail(id: number): void {
    this.router.navigate(['/applications', id]);
  }

  formatDate(d: string): string {
    if (!d) return '-';
    return d.slice(0, 16).replace('T', ' ');
  }

  getPriorityTagClass(p: string): string {
    const map: Record<string, string> = { urgent: 'urgent', high: 'high', medium: 'medium', low: 'low' };
    return map[p] || 'low';
  }

  get statusDistributionTotal(): number {
    return this.stats?.statusDistribution.reduce((sum, s) => sum + s.count, 0) || 0;
  }

  getStatusPercent(count: number): number {
    const total = this.statusDistributionTotal;
    return total === 0 ? 0 : Math.round((count / total) * 100);
  }

  barColor(status: string): string {
    const map: Record<string, string> = {
      draft: '#8c8c8c',
      pending_audit: '#1677ff',
      audit_passed: '#13c2c2',
      pm_review: '#722ed1',
      pm_approved: '#9254de',
      dev_review: '#eb2f96',
      dev_approved: '#f759ab',
      delivery_review: '#fa8c16',
      delivery_approved: '#ffa940',
      released: '#2f54eb',
      completed: '#52c41a',
      cancelled: '#bfbfbf',
      pending_correction: '#ff4d4f'
    };
    return map[status] || '#1677ff';
  }
}
