import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { IoAdapter } from '@nestjs/platform-socket.io';

async function bootstrap() {
  const logger = new Logger('Server');
  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
  });

  /* ---------- WebSocket (Socket.IO) ---------- */
  app.useWebSocketAdapter(new IoAdapter(app));

  /* ---------- Security ---------- */
  app.use(helmet());

  /* ---------- Body size ---------- */
  app.use(json({ limit: '5mb' }));
  app.use(urlencoded({ limit: '5mb', extended: true }));

  /* ---------- API Prefix ---------- */
  app.setGlobalPrefix('api/v1');

  /* ---------- Graceful Shutdown ---------- */
  app.enableShutdownHooks();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  app.enableCors({
    origin: '*',
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });

  /* ---------- Global Interceptors ---------- */
  app.useGlobalInterceptors(
    new LoggingInterceptor(),
    new ResponseInterceptor(),
  );

  /* ---------- Global Filters ---------- */
  app.useGlobalFilters(new HttpExceptionFilter());

  await app.listen(process.env.PORT ?? 3000);
  logger.log(`Listening on ${process.env.PORT ?? 3000}`);
}
void bootstrap();
