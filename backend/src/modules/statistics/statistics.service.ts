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
}
