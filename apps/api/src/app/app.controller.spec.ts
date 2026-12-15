import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';

describe('AppController', () => {
  let app: TestingModule;

  beforeAll(async () => {
    app = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();
  });

  describe('getData', () => {
    it('should return "Hello API"', () => {
      const appController = app.get<AppController>(AppController);
      expect(appController.getData()).toEqual({ message: 'Hello API' });
    });
  });

  describe('getHealth', () => {
    it('reports a healthy process', () => {
      const appController = app.get<AppController>(AppController);
      expect(appController.getHealth()).toMatchObject({ status: 'ok' });
      expect(appController.getHealth().uptimeSeconds).toBeGreaterThanOrEqual(0);
      expect(
        Number.isNaN(Date.parse(appController.getHealth().timestamp)),
      ).toBe(false);
    });
  });
});
