import { buildApp } from './app.js';
import { readConfig } from './config.js';

const config = readConfig();
const app = await buildApp(config);
for (const s of ['SIGINT', 'SIGTERM'] as const)
  process.once(s, () => {
    void app.close().then(() => process.exit(0));
  });
await app.listen({ host: config.HOST, port: config.PORT });
