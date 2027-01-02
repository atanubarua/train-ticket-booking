import { Logger } from '@nestjs/common';
import { connect } from './support/test-database.js';

describe('PostgreSQL pool (e2e)', () => {
  it('logs a lost idle connection and keeps working', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockReturnValue();
    const db = await connect(process.env.POSTGRES_DB!);
    const other = await connect(process.env.POSTGRES_DB!);
    try {
      const [{ pid }] = await db.query('SELECT pg_backend_pid() AS pid');
      await other.query('SELECT pg_terminate_backend($1)', [pid]);
      await vi.waitFor(() => expect(warn).toHaveBeenCalled());
      await expect(db.query('SELECT 1 AS ok')).resolves.toEqual([{ ok: 1 }]);
    } finally {
      await db.destroy();
      await other.destroy();
      warn.mockRestore();
    }
  });
});
