import { closeSoon } from './close-soon.js';

describe('closeSoon', () => {
  it('waits for a normal close', async () => {
    const disconnect = vi.fn(() => Promise.resolve());
    await closeSoon({ close: () => Promise.resolve(), disconnect });
    expect(disconnect).not.toHaveBeenCalled();
  });

  it('disconnects when closing takes too long', async () => {
    const disconnect = vi.fn(() => Promise.resolve());
    await closeSoon({ close: () => new Promise(() => {}), disconnect }, 10);
    expect(disconnect).toHaveBeenCalledOnce();
  });
});
