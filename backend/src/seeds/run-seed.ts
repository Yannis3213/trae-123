import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { SeedService } from './seed.service';

async function run() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const seedService = app.get(SeedService);
  await seedService.run();
  await app.close();
  console.log('Seed completed!');
}

run().catch((e) => {
  console.error('Seed failed:', e);
  process.exit(1);
});
