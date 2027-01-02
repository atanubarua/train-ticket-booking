import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { loadRailway, loadUsers } from '../sample-data/load-sample-data.js';
import { SAMPLE_PASSWORD, USERS } from '../sample-data/sample-data.js';
import { TripsService } from '../trips/trips.service.js';

// Usage: pnpm db:sample
const app = await NestFactory.createApplicationContext(AppModule, {
  logger: ['error'],
});
try {
  await loadRailway(app);
  await app.get(TripsService).createUpcoming();
  console.log(
    'Sample stations, trains, trips and fares are ready. They are not an official timetable.',
  );
  if (process.env.NODE_ENV === 'production') {
    console.log('Sample users were skipped, because this is production.');
  } else {
    await loadUsers(app);
    console.log(
      `Sample users: ${USERS.map(({ email }) => email).join(', ')}. Password: ${SAMPLE_PASSWORD}`,
    );
  }
} finally {
  await app.close();
}
