import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';

export interface HealthStatus {
  status: 'ok' | 'degraded';
  uptimeSeconds: number;
  timestamp: string;
  database: {
    configured: boolean;
    reachable: boolean;
  };
}

@Injectable()
export class AppService {
  constructor(private readonly prisma: PrismaService) {}

  getData(): { message: string } {
    return { message: 'Hello API' };
  }

  async getHealth(): Promise<HealthStatus> {
    const databaseConfigured = Boolean(process.env.DATABASE_URL);
    const databaseReachable = databaseConfigured
      ? await this.prisma.isHealthy()
      : false;

    return {
      status: databaseReachable || !databaseConfigured ? 'ok' : 'degraded',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      database: {
        configured: databaseConfigured,
        reachable: databaseReachable,
      },
    };
  }
}
