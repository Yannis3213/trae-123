import { Component, OnInit, OnDestroy } from '@angular/core';
import { Subject, takeUntil } from 'rxjs';
import { AuthService, DEMO_ACCOUNTS } from '../../services/auth.service';
import { User, Role, RoleDisplayNames } from '../../models/release-application.model';

interface MenuItem {
  title: string;
  icon: string;
  route: string;
  roles: Role[];
  order: number;
}

const ALL_MENUS: MenuItem[] = [
  { title: '仪表盘', icon: 'dashboard', route: '/dashboard', roles: [Role.REGISTRAR, Role.AUDITOR, Role.REVIEWER, Role.PM_ASSISTANT, Role.DEV_LEAD, Role.DELIVERY_MGR, Role.ADMIN], order: 0 },
  { title: '发布申请列表', icon: 'file-text', route: '/applications', roles: [Role.REGISTRAR, Role.AUDITOR, Role.REVIEWER, Role.PM_ASSISTANT, Role.DEV_LEAD, Role.DELIVERY_MGR, Role.ADMIN], order: 1 },
  { title: '新建申请', icon: 'plus-circle', route: '/applications/new', roles: [Role.REGISTRAR], order: 2 },
  { title: '批量导入', icon: 'import', route: '/batch/import', roles: [Role.REGISTRAR], order: 3 },
  { title: '批量处理', icon: 'bulb', route: '/batch/process', roles: [Role.REGISTRAR, Role.AUDITOR, Role.REVIEWER], order: 4 },
  { title: '审计查询', icon: 'audit', route: '/audit', roles: [Role.REGISTRAR, Role.AUDITOR, Role.REVIEWER, Role.PM_ASSISTANT, Role.DEV_LEAD, Role.DELIVERY_MGR, Role.ADMIN], order: 5 },
  { title: '导出', icon: 'export', route: '/export', roles: [Role.REGISTRAR, Role.AUDITOR, Role.REVIEWER, Role.PM_ASSISTANT, Role.DEV_LEAD, Role.DELIVERY_MGR, Role.ADMIN], order: 6 }
];

@Component({
  selector: 'app-main-layout',
  templateUrl: './main-layout.component.html',
  styleUrls: ['./main-layout.component.css']
})
export class MainLayoutComponent implements OnInit, OnDestroy {
  destroy$ = new Subject<void>();
  user: User | null = null;
  collapsed = false;
  menus: MenuItem[] = [];
  roleDisplayNames = RoleDisplayNames;
  demoAccounts = DEMO_ACCOUNTS;
  switchUserId: number | null = null;
  today: Date = new Date();

  constructor(private authService: AuthService) {}

  ngOnInit(): void {
    this.authService.currentUser$.pipe(takeUntil(this.destroy$)).subscribe(user => {
      this.user = user;
      this.buildMenus();
    });
    setInterval(() => { this.today = new Date(); }, 60000);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  buildMenus(): void {
    const userRole = this.user?.role;
    if (!userRole) {
      this.menus = [];
      return;
    }
    this.menus = ALL_MENUS
      .filter(m => m.roles.includes(userRole))
      .sort((a, b) => a.order - b.order);
  }

  canSeeMenu(roles: Role[]): boolean {
    const r = this.user?.role;
    return !!r && roles.includes(r);
  }

  handleSwitchRole(idx: number): void {
    this.switchUserId = idx + 1;
    this.authService.switchRole(this.switchUserId);
  }

  logout(): void {
    this.authService.logout();
  }
}
