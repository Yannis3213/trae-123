import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-pagination',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="pagination" *ngIf="total > 0">
      <span class="total-text">共 {{ total }} 条</span>
      <div class="page-buttons">
        <button
          class="page-btn"
          [disabled]="currentPage === 1"
          (click)="goToPage(currentPage - 1)"
        >
          上一页
        </button>
        <ng-container *ngFor="let page of pageList">
          <button
            *ngIf="!isEllipsis(page)"
            class="page-btn"
            [class.active]="page === currentPage"
            (click)="goToPage(page)"
          >
            {{ page }}
          </button>
          <span *ngIf="isEllipsis(page)" class="page-ellipsis">...</span>
        </ng-container>
        <button
          class="page-btn"
          [disabled]="currentPage === totalPages"
          (click)="goToPage(currentPage + 1)"
        >
          下一页
        </button>
      </div>
      <div class="page-size">
        <span>每页</span>
        <select [value]="pageSize" (change)="onPageSizeChange($event)">
          <option [value]="10">10</option>
          <option [value]="20">20</option>
          <option [value]="50">50</option>
        </select>
        <span>条</span>
      </div>
    </div>
  `,
  styles: [`
    .pagination {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 16px;
      padding: 16px 0;
    }
    .total-text {
      font-size: 13px;
      color: #8c8c8c;
    }
    .page-buttons {
      display: flex;
      gap: 4px;
    }
    .page-btn {
      min-width: 32px;
      height: 32px;
      padding: 0 8px;
      border: 1px solid #d9d9d9;
      background: #fff;
      border-radius: 4px;
      font-size: 13px;
      color: #262626;
      cursor: pointer;
      transition: all 0.3s;
    }
    .page-btn:hover:not([disabled]):not(.active) {
      border-color: #1890ff;
      color: #1890ff;
    }
    .page-btn.active {
      background: #1890ff;
      border-color: #1890ff;
      color: #fff;
    }
    .page-btn[disabled] {
      cursor: not-allowed;
      opacity: 0.5;
    }
    .page-ellipsis {
      padding: 0 4px;
      color: #bfbfbf;
      line-height: 32px;
    }
    .page-size {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
      color: #8c8c8c;
    }
    .page-size select {
      padding: 4px 8px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 13px;
      cursor: pointer;
    }
  `]
})
export class PaginationComponent {
  @Input() currentPage = 1;
  @Input() pageSize = 10;
  @Input() total = 0;
  @Output() pageChange = new EventEmitter<number>();
  @Output() pageSizeChange = new EventEmitter<number>();

  get totalPages(): number {
    return Math.ceil(this.total / this.pageSize) || 1;
  }

  get pageList(): (number | string)[] {
    const pages: (number | string)[] = [];
    const totalPages = this.totalPages;
    const current = this.currentPage;

    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      pages.push(1);
      if (current > 4) {
        pages.push('...');
      }

      const start = Math.max(2, current - 2);
      const end = Math.min(totalPages - 1, current + 2);

      for (let i = start; i <= end; i++) {
        pages.push(i);
      }

      if (current < totalPages - 3) {
        pages.push('...');
      }
      pages.push(totalPages);
    }

    return pages;
  }

  isEllipsis(page: number | string): boolean {
    return page === '...';
  }

  goToPage(page: number | string): void {
    const pageNum = typeof page === 'number' ? page : parseInt(page, 10);
    if (pageNum >= 1 && pageNum <= this.totalPages && pageNum !== this.currentPage) {
      this.pageChange.emit(pageNum);
    }
  }

  onPageSizeChange(event: Event): void {
    const value = parseInt((event.target as HTMLSelectElement).value, 10);
    this.pageSizeChange.emit(value);
  }
}
