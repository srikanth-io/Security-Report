import { createApp } from './create-app';

async function bootstrap() {
  const app = await createApp();
  const port = Number(process.env.PORT ?? 3001);
  // Default stays 127.0.0.1 (local dev). The production container sets
  // HOST=0.0.0.0 so Caddy can reach it on the Docker network; the container
  // publishes no port to the host, so it is still not reachable directly.
  const host = process.env.HOST ?? '127.0.0.1';
  await app.listen(port, host);
  console.log(`API listening on http://${host}:${port}`);
}
bootstrap();
