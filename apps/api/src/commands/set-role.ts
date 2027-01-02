import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { AuthService } from '../auth/auth.service.js';
import { isRole, ROLE_NAMES } from '../users/user.entity.js';

// Usage: pnpm user:role <email> <role>
const [email, role] = process.argv.slice(2);

if (!email || !isRole(role)) {
  console.error(`Usage: pnpm user:role <email> <${ROLE_NAMES.join('|')}>`);
  process.exit(1);
}

const app = await NestFactory.createApplicationContext(AppModule, {
  logger: ['error'],
});
const changed = await app.get(AuthService).setRole(email, role);
await app.close();

if (!changed) {
  console.error('No account has this email. Sign up first.');
  process.exit(1);
}
console.log(`The role is now ${role}. The user must log in again.`);
