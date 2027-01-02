import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { Env } from '../src/config/env.js';
import {
  PaymentProvider,
  type PaymentResult,
} from '../src/payments/payment-provider.js';
import { createApp } from './support/create-app.js';

describe('Fake payment provider (e2e)', () => {
  let app: NestExpressApplication;
  let provider: PaymentProvider;
  let receiver: Server;
  let received: (PaymentResult | null)[];

  beforeAll(async () => {
    app = await createApp();
    provider = app.get(PaymentProvider);
    // Stands in for our own API, and checks every signature.
    receiver = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', () => {
        const signature = req.headers['x-payment-signature'] as string;
        received.push(provider.readCallback(Buffer.concat(chunks), signature));
        res.end();
      });
    });
    await new Promise<void>((done) => receiver.listen(0, '127.0.0.1', done));
    const { port } = receiver.address() as AddressInfo;
    app.get(Env).API_URL = `http://127.0.0.1:${port}`;
  });
  beforeEach(() => {
    received = [];
  });
  afterAll(async () => {
    receiver.close();
    await app.close();
  });

  const start = async () => {
    const payment = {
      paymentId: randomUUID(),
      amountPaisa: 20_500,
      currency: 'BDT',
    };
    const { checkoutUrl } = await provider.start(payment);
    return {
      payment,
      id: payment.paymentId,
      path: new URL(checkoutUrl).pathname,
    };
  };
  const choose = (path: string, body: object) =>
    request(app.getHttpServer()).post(path).send(body);

  it.each(['succeeded', 'failed'])(
    'sends a signed result: %s',
    async (outcome) => {
      const { payment, path, id } = await start();
      expect((await provider.getResult(id))!.status).toBe('pending');
      await choose(path, { outcome }).expect(204);
      expect(received).toEqual([{ ...payment, status: outcome }]);
      expect(await provider.getResult(id)).toEqual(received[0]);
    },
  );

  it('can stay silent, and tells the result when asked', async () => {
    const { path, id } = await start();
    await choose(path, { outcome: 'succeeded', callbacks: 0 }).expect(204);
    expect(received).toEqual([]);
    expect((await provider.getResult(id))!.status).toBe('succeeded');
  });

  it('can repeat a result', async () => {
    const { path } = await start();
    await choose(path, { outcome: 'succeeded', callbacks: 3 }).expect(204);
    expect(received).toHaveLength(3);
  });

  it('can send a late result, which is pending until then', async () => {
    const { path, id } = await start();
    await choose(path, { outcome: 'succeeded', delaySeconds: 1 }).expect(204);
    expect(received).toEqual([]);
    expect((await provider.getResult(id))!.status).toBe('pending');
    await vi.waitFor(() => expect(received).toHaveLength(1), 4000);
  });

  it('accepts one result for each payment, and keeps the first request', async () => {
    const { path, id, payment } = await start();
    await provider.start({ ...payment, amountPaisa: 1 });
    await choose(path, { outcome: 'failed' }).expect(204);
    await choose(path, { outcome: 'succeeded' }).expect(409);
    expect(await provider.getResult(id)).toEqual({
      ...payment,
      status: 'failed',
    });
  });

  it('refunds only a payment that succeeded, and can do it twice', async () => {
    const { path, id } = await start();
    await expect(provider.refund(id)).rejects.toThrow('has no money');
    await choose(path, { outcome: 'succeeded' }).expect(204);
    await provider.refund(id);
    await provider.refund(id);
    const { body } = await request(app.getHttpServer()).get(path).expect(200);
    expect(body.refunded).toBe(true);
  });

  it('rejects a changed message and a wrong signature', () => {
    const body = Buffer.from('{"status":"succeeded"}');
    for (const signature of [undefined, '', 'x', 'a'.repeat(64)]) {
      expect(provider.readCallback(body, signature)).toBeNull();
    }
  });

  it('returns 404 for an unknown payment', async () => {
    const path = `/fake-provider/payments/${randomUUID()}`;
    await request(app.getHttpServer()).get(path).expect(404);
    await choose(path, { outcome: 'failed' }).expect(404);
    await choose(path, { outcome: 'maybe' }).expect(400);
    expect(await provider.getResult(randomUUID())).toBeNull();
  });
});
