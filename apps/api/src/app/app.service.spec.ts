import { Test } from '@nestjs/testing';
import { AppService } from './app.service';
import { PrismaService } from './prisma.service';

describe('AppService', () => {
  let service: AppService;

  beforeAll(async () => {
    const app = await Test.createTestingModule({
      providers: [
        AppService,
        {
          provide: PrismaService,
          useValue: {
            isHealthy: async () => false,
          },
        },
      ],
    }).compile();

    service = app.get<AppService>(AppService);
  });

  describe('getData', () => {
    it('should return "Hello API"', () => {
      expect(service.getData()).toEqual({ message: 'Hello API' });
    });
  });

  describe('getHealth', () => {
    it('reports degraded when database is configured but unreachable', async () => {
      const original = process.env.DATABASE_URL;
      process.env.DATABASE_URL = 'postgresql://localhost:5432/pos';
      try {
        await expect(service.getHealth()).resolves.toMatchObject({
          status: 'degraded',
          database: { configured: true, reachable: false },
        });
      } finally {
        if (original === undefined) {
          delete process.env.DATABASE_URL;
        } else {
          process.env.DATABASE_URL = original;
        }
      }
    });
  });
});
