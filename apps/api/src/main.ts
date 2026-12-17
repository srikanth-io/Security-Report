import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { cors: false });
  app.use(cookieParser());
  app.setGlobalPrefix('api');
  const port = Number(process.env.PORT ?? 3010);
  await app.listen(port, '127.0.0.1');
  // bound to localhost only — see CLAUDE.md §14 Security
  console.log(`API listening on http://127.0.0.1:${port}`);
}
bootstrap();
