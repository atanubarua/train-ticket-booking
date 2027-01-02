import { createHmac, timingSafeEqual } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AppError } from '../../common/app-error.js';
import { Env } from '../../config/env.js';
import {
  PaymentProvider,
  type PaymentRequest,
  type PaymentResult,
} from '../payment-provider.js';
import type {
  ChooseResultDto,
  FakePaymentResponse,
} from './fake-provider.dto.js';

export const SIGNATURE_HEADER = 'x-payment-signature';

interface FakePaymentRow {
  id: string;
  amount_paisa: number;
  currency: string;
  status: PaymentResult['status'];
  refunded: boolean;
}

/**
 * Plays the part of a payment company, without money. It keeps its own records
 * in its own table, and the rest of the app must not read that table.
 */
@Injectable()
export class FakePaymentProvider
  extends PaymentProvider
  implements OnModuleDestroy
{
  private readonly logger = new Logger(FakePaymentProvider.name);
  private readonly timers = new Set<NodeJS.Timeout>();

  constructor(
    private readonly db: DataSource,
    private readonly env: Env,
  ) {
    super();
  }

  async start(payment: PaymentRequest): Promise<{ checkoutUrl: string }> {
    await this.db.query(
      `INSERT INTO fake_payments (id, amount_paisa, currency)
       VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING`,
      [payment.paymentId, payment.amountPaisa, payment.currency],
    );
    return {
      checkoutUrl: `${this.url}/fake-provider/payments/${payment.paymentId}`,
    };
  }

  async getResult(paymentId: string): Promise<PaymentResult | null> {
    const row = await this.find(paymentId);
    return row ? toResult(row) : null;
  }

  async refund(paymentId: string): Promise<void> {
    const [, count] = await this.db.query<[unknown, number]>(
      `UPDATE fake_payments SET refunded_at = COALESCE(refunded_at, now())
       WHERE id = $1 AND outcome = 'succeeded' AND settled_at <= now()`,
      [paymentId],
    );
    if (count === 0) throw new Error(`Payment ${paymentId} has no money`);
  }

  readCallback(
    body: Buffer,
    headers: IncomingHttpHeaders,
  ): PaymentResult | null {
    const expected = Buffer.from(this.sign(body));
    const actual = Buffer.from(String(headers[SIGNATURE_HEADER]));
    if (
      actual.length !== expected.length ||
      !timingSafeEqual(actual, expected)
    ) {
      return null;
    }
    return JSON.parse(body.toString()) as PaymentResult;
  }

  sign(body: Buffer): string {
    return createHmac('sha256', this.env.PAYMENT_SECRET)
      .update(body)
      .digest('hex');
  }

  /** What the person sees on the provider's own page. */
  async show(paymentId: string): Promise<FakePaymentResponse> {
    const row = await this.find(paymentId);
    if (!row) throw paymentNotFound();
    const { refunded } = row;
    return { ...toResult(row), refunded };
  }

  /** The person pays, or the payment fails. This can happen only once. */
  async choose(
    paymentId: string,
    { outcome, callbacks, delaySeconds }: ChooseResultDto,
  ): Promise<void> {
    const [, count] = await this.db.query<[unknown, number]>(
      `UPDATE fake_payments
       SET outcome = $2, settled_at = now() + make_interval(secs => $3)
       WHERE id = $1 AND outcome IS NULL`,
      [paymentId, outcome, delaySeconds],
    );
    if (count === 0) {
      if (!(await this.find(paymentId))) throw paymentNotFound();
      throw new AppError(
        409,
        'ALREADY_CHOSEN',
        'This payment already has a result',
      );
    }
    if (delaySeconds === 0) {
      await this.sendCallbacks(paymentId, callbacks);
      return;
    }
    // Lost if the app stops. Real callbacks get lost too, and the app must
    // find the result by asking for it.
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      void this.sendCallbacks(paymentId, callbacks);
    }, delaySeconds * 1000);
    this.timers.add(timer);
  }

  onModuleDestroy(): void {
    for (const timer of this.timers) clearTimeout(timer);
  }

  /** Sends all of them at the same moment, which is the hardest case. */
  private async sendCallbacks(paymentId: string, times: number): Promise<void> {
    try {
      const result = await this.getResult(paymentId);
      const body = Buffer.from(JSON.stringify(result));
      await Promise.all(
        Array.from({ length: times }, async () => {
          const response = await fetch(`${this.url}/payments/callback`, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              [SIGNATURE_HEADER]: this.sign(body),
            },
            body,
            signal: AbortSignal.timeout(5000),
          });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
        }),
      );
    } catch (error) {
      this.logger.warn(`Callback for ${paymentId} failed: ${String(error)}`);
    }
  }

  private async find(id: string): Promise<FakePaymentRow | undefined> {
    const [row] = await this.db.query<FakePaymentRow[]>(
      `SELECT id, amount_paisa, currency, refunded_at IS NOT NULL AS refunded,
         CASE WHEN settled_at <= now() THEN outcome ELSE 'pending' END AS status
       FROM fake_payments WHERE id = $1`,
      [id],
    );
    return row;
  }

  private get url(): string {
    return this.env.API_URL ?? `http://127.0.0.1:${this.env.PORT}`;
  }
}

const paymentNotFound = () =>
  new AppError(404, 'PAYMENT_NOT_FOUND', 'This payment does not exist');

const toResult = (row: FakePaymentRow): PaymentResult => ({
  paymentId: row.id,
  status: row.status,
  amountPaisa: row.amount_paisa,
  currency: row.currency,
});
