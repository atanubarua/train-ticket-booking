import { connect, createServer, type AddressInfo, type Socket } from 'node:net';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import { AppModule } from './../src/app.module.js';
import { REDIS_CLIENT, RedisModule } from './../src/redis/redis.module.js';

describe('Redis connection (e2e)', () => {
  it('reconnects when a connection silently stops answering', async () => {
    // Loading AppModule reads .env, which gives the real Redis address.
    expect(AppModule).toBeDefined();
    const target = {
      host: process.env.REDIS_HOST,
      port: Number(process.env.REDIS_PORT),
    };

    // A proxy that can go silent on its first connection without closing it.
    let connections = 0;
    let firstIsSilent = false;
    const sockets: Socket[] = [];
    const proxy = createServer((client) => {
      const id = ++connections;
      const upstream = connect(target);
      const forward = (to: Socket) => (data: Buffer) => {
        if (!(firstIsSilent && id === 1)) to.write(data);
      };
      client.on('data', forward(upstream)).on('error', () => {});
      upstream.on('data', forward(client)).on('error', () => {});
      sockets.push(client, upstream);
    });
    await new Promise<void>((done) => proxy.listen(0, '127.0.0.1', done));

    vi.stubEnv('REDIS_HOST', '127.0.0.1');
    vi.stubEnv('REDIS_PORT', String((proxy.address() as AddressInfo).port));
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        RedisModule,
      ],
    }).compile();

    try {
      const redis = module.get<Redis>(REDIS_CLIENT);
      await expect(redis.ping()).resolves.toBe('PONG');

      firstIsSilent = true;
      await expect(redis.ping()).rejects.toThrow('Command timed out');
      await vi.waitFor(() => expect(redis.ping()).resolves.toBe('PONG'), {
        timeout: 6000,
        interval: 250,
      });
      expect(connections).toBe(2);
    } finally {
      await module.close();
      vi.unstubAllEnvs();
      sockets.forEach((socket) => socket.destroy());
      proxy.close();
    }
  }, 12_000);
});
