import 'dotenv/config';
import http from 'http';
import { env } from './config/env.js';
import { connectDatabase } from './config/db.js';
import { seedCatalogOnlyIfEmpty } from './seed/seedData.js';
import { createApiApp } from './app.js';
import { initSocketServer } from './utils/socket.js';

const startServer = async () => {
  await connectDatabase();
  await seedCatalogOnlyIfEmpty();

  const app = createApiApp();
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  const port = env.port || 5000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`[Sahulat Backend] Persistent API + Socket.IO server listening on port ${port}`);
  });
};

startServer().catch((err) => {
  console.error('[Sahulat Backend] Failed to start:', err);
  process.exit(1);
});
