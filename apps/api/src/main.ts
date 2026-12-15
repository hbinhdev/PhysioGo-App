import cookieParser from 'cookie-parser';
import { RequestMethod, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.use(helmet());
  app.use(cookieParser());
  if (
    process.env.NODE_ENV === 'production' &&
    (!process.env.CORS_ORIGIN ||
      process.env.CORS_ORIGIN.split(',').some(
        (o) => !o.startsWith('https://') || new URL(o).origin !== o,
      ))
  )
    throw Error('Configure explicit HTTPS CORS_ORIGIN');
  app.enableCors({
    origin: process.env.CORS_ORIGIN?.split(',') ?? ['http://localhost:3000'],
    credentials: true,
  });

  app.setGlobalPrefix('api/v1', {
    exclude: [{ path: 'health', method: RequestMethod.GET }],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.enableShutdownHooks();

  await app.listen(process.env.API_PORT ?? process.env.PORT ?? 8000);
}
await bootstrap();
