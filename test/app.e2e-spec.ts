import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

describe('App (e2e)', () => {
  let app: INestApplication<App> | undefined;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
    app = undefined;
  });

  it('/health (GET)', () => {
    if (!app) {
      throw new Error('App failed to initialize');
    }
    return request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200)
      .expect(
        (res: { body: { success: boolean; data: { status: string } } }) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data.status).toBe('ok');
        },
      );
  });
});
