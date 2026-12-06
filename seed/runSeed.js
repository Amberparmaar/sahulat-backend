import 'dotenv/config';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { seedDatabaseIfEmpty } from './seedData.js';

const run = async () => {
  try {
    await connectDatabase();
    const force = process.argv.includes('--force');
    const result = await seedDatabaseIfEmpty({ force });
    console.log('[Seed]', result);
  } catch (err) {
    console.error('[Seed] Failed:', err);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
};

run();
