import { QueryFailedError } from 'typeorm';
import { retryDeadlocks } from './retry.js';

const failure = (code: string) =>
  new QueryFailedError('', [], Object.assign(new Error(), { code }));

describe('retryDeadlocks', () => {
  it('tries again after a deadlock', async () => {
    const run = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(failure('40P01'))
      .mockRejectedValueOnce(failure('40P01'))
      .mockResolvedValue('saved');
    expect(await retryDeadlocks(run)).toBe('saved');
    expect(run).toHaveBeenCalledTimes(3);
  });

  it('gives up after a few tries', async () => {
    const run = vi.fn(() => Promise.reject(failure('40P01')));
    await expect(retryDeadlocks(run)).rejects.toThrow(QueryFailedError);
    expect(run).toHaveBeenCalledTimes(4);
  });

  it('does not repeat another error', async () => {
    const run = vi.fn(() => Promise.reject(failure('23P01')));
    await expect(retryDeadlocks(run)).rejects.toThrow(QueryFailedError);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
