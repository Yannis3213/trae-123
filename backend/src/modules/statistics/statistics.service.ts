import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In } from 'typeorm';
import { Statistic } from '../../database/entities/statistic.entity';
import {
  MakeUpApplication,
  ApplicationStatus,
} from '../../database/entities/makeup-application.entity';
import { QueryStatisticDto } from './dto/query-statistic.dto';

@Injectable()
export class StatisticsService {
  constructor(
    @InjectRepository(Statistic)
    private statisticsRepository: Repository<Statistic>,
    @InjectRepository(MakeUpApplication)
    private applicationsRepository: Repository<MakeUpApplication>,
  ) {}

  async getOverview() {
    const total = await this.applicationsRepository.count();
    const completed = await this.applicationsRepository.count({
      where: {
        status: In([
          ApplicationStatus.ARCHIVED,
          ApplicationStatus.VERIFIED,
          ApplicationStatus.ACCEPTED,
        ]),
      },
    });
    const pending = await this.applicationsRepository.count({
      where: {
        status: In([
          ApplicationStatus.PENDING_SUBMIT,
          ApplicationStatus.PENDING_ACCEPT,
        ]),
      },
    });
    const rejected = await this.applicationsRepository.count({
      where: {
        status: In([ApplicationStatus.REJECTED, ApplicationStatus.RETURNED]),
      },
    });

    const today = new Date().toISOString().slice(0, 10);
    const overdue = await this.applicationsRepository
      .createQueryBuilder('app')
      .where('app.deadline IS NOT NULL')
      .andWhere('app.deadline < :today', { today })
      .andWhere('app.status NOT IN (:...finalStatuses)', {
        finalStatuses: [
          ApplicationStatus.ARCHIVED,
          ApplicationStatus.REJECTED,
        ],
      })
      .getCount();

    return {
      total,
      completed,
      pending,
      rejected,
      overdue,
    };
  }

  async getStatisticsByDateRange(query: QueryStatisticDto) {
    const where: any = {};

    if (query.startDate && query.endDate) {
      where.date = Between(query.startDate, query.endDate);
    } else if (query.startDate) {
      where.date = Between(query.startDate, new Date().toISOString().slice(0, 10));
    }

    return this.statisticsRepository.find({
      where,
      order: { date: 'ASC' },
    });
  }

  async getByDate(date: string) {
    return this.statisticsRepository.findOne({ where: { date } });
  }

  async createOrUpdate(date: string, data: Partial<Statistic>) {
    const existing = await this.statisticsRepository.findOne({ where: { date } });

    if (existing) {
      await this.statisticsRepository.update(existing.id, data);
      return this.statisticsRepository.findOne({ where: { id: existing.id } });
    } else {
      const stat = this.statisticsRepository.create({ date, ...data });
      return this.statisticsRepository.save(stat);
    }
  }

  async generateDailyStatistic(date?: string) {
    const targetDate = date || new Date().toISOString().slice(0, 10);

    const allApps = await this.applicationsRepository
      .createQueryBuilder('app')
      .where('DATE(app.createdAt) = :date', { date: targetDate })
      .getMany();

    const total = allApps.length;
    const completed = allApps.filter((a) =>
      [
        ApplicationStatus.ARCHIVED,
        ApplicationStatus.VERIFIED,
        ApplicationStatus.ACCEPTED,
      ].includes(a.status),
    ).length;
    const pending = allApps.filter((a) =>
      [ApplicationStatus.PENDING_SUBMIT, ApplicationStatus.PENDING_ACCEPT].includes(
        a.status,
      ),
    ).length;
    const rejected = allApps.filter((a) =>
      [ApplicationStatus.REJECTED, ApplicationStatus.RETURNED].includes(a.status),
    ).length;

    const overdue = await this.applicationsRepository
      .createQueryBuilder('app')
      .where('DATE(app.createdAt) = :date', { date: targetDate })
      .andWhere('app.deadline IS NOT NULL')
      .andWhere('app.deadline < :today', { today: targetDate })
      .andWhere('app.status NOT IN (:...finalStatuses)', {
        finalStatuses: [
          ApplicationStatus.ARCHIVED,
          ApplicationStatus.REJECTED,
        ],
      })
      .getCount();

    return this.createOrUpdate(targetDate, {
      total,
      completed,
      pending,
      rejected,
      overdue,
    });
  }

  async getStatusDistribution() {
    const statuses = Object.values(ApplicationStatus);
    const result: Record<string, number> = {};

    for (const status of statuses) {
      result[status] = await this.applicationsRepository.count({
        where: { status },
      });
    }

    return result;
  }

  async getCourseTypeDistribution() {
    const result = await this.applicationsRepository
      .createQueryBuilder('app')
      .select('app.courseType', 'courseType')
      .addSelect('COUNT(*)', 'count')
      .groupBy('app.courseType')
      .getRawMany();

    return result.map((item) => ({
      courseType: item.courseType,
      count: parseInt(item.count, 10),
    }));
  }

  async getGradeDistribution() {
    const result = await this.applicationsRepository
      .createQueryBuilder('app')
      .select('app.grade', 'grade')
      .addSelect('COUNT(*)', 'count')
      .groupBy('app.grade')
      .getRawMany();

    return result.map((item) => ({
      grade: item.grade,
      count: parseInt(item.count, 10),
    }));
  }

  async getPriorityDistribution() {
    const result = await this.applicationsRepository
      .createQueryBuilder('app')
      .select('app.priority', 'priority')
      .addSelect('COUNT(*)', 'count')
      .groupBy('app.priority')
      .getRawMany();

    return result.map((item) => ({
      priority: item.priority,
      count: parseInt(item.count, 10),
    }));
  }

  async getTrend(days = 30) {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - days + 1);

    const rows = await this.applicationsRepository
      .createQueryBuilder('app')
      .select("DATE(app.createdAt)", 'date')
      .addSelect("SUM(CASE WHEN app.status IN ('archived','verified','accepted') THEN 1 ELSE 0 END)", 'completed')
      .addSelect("SUM(CASE WHEN app.status IN ('pending_submit','pending_accept','returned') THEN 1 ELSE 0 END)", 'pending')
      .addSelect('COUNT(*)', 'total')
      .where("DATE(app.createdAt) BETWEEN DATE(:start) AND DATE(:end)", {
        start: start.toISOString().slice(0, 10),
        end: end.toISOString().slice(0, 10),
      })
      .groupBy("DATE(app.createdAt)")
      .orderBy("DATE(app.createdAt)", 'ASC')
      .getRawMany();

    const map: Record<string, any> = {};
    rows.forEach((r) => { map[r.date] = r; });

    const list: any[] = [];
    for (let i = 0; i < days; i++) {
      const d = new Date();
      d.setDate(end.getDate() - (days - 1 - i));
      const key = d.toISOString().slice(0, 10);
      const row = map[key] || {};
      list.push({
        date: key,
        total: parseInt(row.total || 0, 10),
        completed: parseInt(row.completed || 0, 10),
        pending: parseInt(row.pending || 0, 10),
      });
    }
    return { days, list };
  }

  async getHandlerEfficiencyRanking() {
    const allRecords = await this.applicationsRepository
      .createQueryBuilder('app')
      .leftJoinAndSelect('app.assignee', 'assignee')
      .where('app.assigneeId IS NOT NULL')
      .getMany();

    const byUserId: Record<number, any> = {};
    allRecords.forEach((app) => {
      const uid = app.assigneeId;
      if (!uid) return;
      if (!byUserId[uid]) {
        byUserId[uid] = {
          userId: uid,
          name: app.assignee?.name || '未知',
          total: 0,
          completed: 0,
          pending: 0,
          overdue: 0,
          warning: 0,
          avgTime: 0,
        };
      }
      const bucket = byUserId[uid];
      bucket.total++;
      if (['archived', 'verified', 'accepted'].includes(app.status)) bucket.completed++;
      else bucket.pending++;
      const today = new Date().toISOString().slice(0, 10);
      if (app.deadline && app.deadline < today && !['archived', 'rejected'].includes(app.status)) {
        bucket.overdue++;
      } else if (app.deadline) {
        const diff = (new Date(app.deadline).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24);
        if (diff <= 3 && diff >= 0) bucket.warning++;
      }
    });

    const list = Object.values(byUserId).map((b) => ({
      ...b,
      efficiency: b.total > 0 ? Math.max(0, Math.round((b.completed / b.total) * 100)) : 0,
    }));
    list.sort((a, b) => b.total - a.total);
    return list;
  }
}
