import { connectDatabase } from '../config/db.js';
import { seedCatalogOnlyIfEmpty } from '../seed/seedData.js';
import { createApiApp } from '../app.js';

const app = createApiApp();
let initialized = false;

export default async function handler(req, res) {
  if (!initialized) {
    await connectDatabase();
    await seedCatalogOnlyIfEmpty();
    initialized = true;
  }
  return app(req, res);
}
