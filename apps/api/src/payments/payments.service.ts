import { Injectable, Logger } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { BookingsService } from '../bookings/bookings.service.js';
import { AppError } from '../common/app-error.js';
import { isUniqueViolation } from '../database/errors.js';
import {
  CURRENCY,
  PaymentProvider,
  type PaymentResult,
} from './payment-provider.js';
import type { PaymentResponse, PaymentStatus } from './payments.dto.js';

interface PaymentRow {
  id: string;
  booking_id: string;
  status: PaymentStatus;
  amount_paisa: number;
  currency: string;
  checkout_url: string | null;
}

/** How many payments the clean-up checks in one run. */
const CHECK_BATCH = 100;

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly db: DataSource,
    private readonly provider: PaymentProvider,
    private readonly bookings: BookingsService,
  ) {}

  /**
   * Starts a payment for a booking on hold. The same key always returns the
   * same payment. A new key returns the payment that is already in progress,
   * and makes a new one only if the last one failed.
   */
  async start(
    userId: string,
    bookingId: string,
    key: string,
  ): Promise<PaymentResponse> {
    const payment = await this.db
      .transaction((manager) => this.save(manager, userId, bookingId, key))
      .catch((error) => {
        // Two requests used one key for two bookings at the same moment.
        if (isUniqueViolation(error, 'payment_keys_pkey')) throw keyReused();
        throw error;
      });
    // The transaction has ended, so a slow provider does not block the booking.
    const checkoutUrl = payment.checkout_url ?? (await this.open(payment));
    return {
      id: payment.id,
      bookingId: payment.booking_id,
      status: payment.status,
      amountPaisa: payment.amount_paisa,
      currency: payment.currency,
      checkoutUrl,
    };
  }

  /**
   * Uses a result from the provider. The same result can come many times, and
   * only the first one counts.
   */
  async handle(result: PaymentResult): Promise<void> {
    const status = await this.db.transaction((manager) =>
      this.apply(manager, result),
    );
    if (status === 'refund_due') await this.refund(result.paymentId);
  }

  /**
   * Asks for results that never arrived, and tries failed refunds again. Open
   * payments are asked about every minute at first, and then less often.
   */
  async checkOpen(): Promise<void> {
    // Setting the time first keeps other app instances away from these.
    const [open] = await this.db.query<[Pick<PaymentRow, 'id' | 'status'>[]]>(
      `UPDATE payments SET checked_at = now()
       WHERE id IN (
         SELECT id FROM payments
         WHERE status IN ('pending', 'refund_due')
           AND checked_at <= now() - interval '1 minute'
           AND (status = 'refund_due'
             OR checked_at <= now() - (now() - created_at) / 10)
         ORDER BY checked_at
         LIMIT $1
         FOR UPDATE SKIP LOCKED
       )
       RETURNING id, status`,
      [CHECK_BATCH],
    );
    for (const { id, status } of open) {
      try {
        if (status === 'refund_due') {
          await this.refund(id);
        } else {
          const result = await this.provider.getResult(id);
          // Null if the provider never got it. A new request opens it again.
          if (result) await this.handle(result);
        }
      } catch (error) {
        this.logger.error(`Could not check payment ${id}`, error);
      }
    }
  }

  private async apply(
    manager: EntityManager,
    { paymentId, status, amountPaisa, currency }: PaymentResult,
  ): Promise<PaymentStatus> {
    // The booking is always locked before the payment, as in "save".
    await manager.query(
      `SELECT FROM bookings
       WHERE id = (SELECT booking_id FROM payments WHERE id = $1)
       FOR UPDATE`,
      [paymentId],
    );
    const [payment] = await manager.query<PaymentRow[]>(
      'SELECT * FROM payments WHERE id = $1',
      [paymentId],
    );
    if (!payment) {
      throw new AppError(
        404,
        'PAYMENT_NOT_FOUND',
        'This payment does not exist',
      );
    }
    if (amountPaisa !== payment.amount_paisa || currency !== payment.currency) {
      this.logger.error(
        `Payment ${paymentId} has the wrong amount: ${amountPaisa} ${currency}`,
      );
      throw new AppError(
        422,
        'WRONG_AMOUNT',
        'The amount or currency is not the one of this payment',
      );
    }

    let next: PaymentStatus;
    if (payment.status === 'pending' && status !== 'pending') {
      const lost =
        status === 'succeeded' &&
        !(await this.bookings.confirm(manager, payment.booking_id));
      next = lost ? 'refund_due' : status;
    } else if (payment.status === 'failed' && status === 'succeeded') {
      // The provider changed its mind. The passenger may have paid again.
      next = 'refund_due';
    } else {
      return payment.status;
    }
    await manager.query('UPDATE payments SET status = $2 WHERE id = $1', [
      paymentId,
      next,
    ]);
    return next;
  }

  /** If this fails, the payment stays "refund_due" and the clean-up retries. */
  private async refund(id: string): Promise<void> {
    try {
      await this.provider.refund(id);
      await this.db.query(
        `UPDATE payments SET status = 'refunded'
         WHERE id = $1 AND status = 'refund_due'`,
        [id],
      );
    } catch (error) {
      this.logger.error(`Could not refund payment ${id}`, error);
    }
  }

  private async save(
    manager: EntityManager,
    userId: string,
    bookingId: string,
    key: string,
  ): Promise<PaymentRow> {
    // Requests for the same booking wait here, so they come one by one.
    const [booking] = await manager.query<
      { total_paisa: number; is_active: boolean }[]
    >(
      `SELECT total_paisa,
         status = 'held' AND hold_expires_at > clock_timestamp() AS is_active
       FROM bookings WHERE id = $1 AND user_id = $2 FOR UPDATE`,
      [bookingId, userId],
    );
    if (!booking) {
      throw new AppError(
        404,
        'BOOKING_NOT_FOUND',
        'This booking does not exist',
      );
    }

    const [known] = await manager.query<PaymentRow[]>(
      `SELECT payment.* FROM payments payment
       JOIN payment_keys used ON used.payment_id = payment.id
       WHERE used.user_id = $1 AND used.key = $2`,
      [userId, key],
    );
    if (known && known.booking_id !== bookingId) throw keyReused();
    // A payment without a page never reached the passenger, so it must not
    // start after the hold has ended.
    if (known?.checkout_url) return known;
    if (!booking.is_active) {
      throw new AppError(
        409,
        'HOLD_ENDED',
        'These seats are not on hold any more. Book them again',
      );
    }
    if (known) return known;

    let [payment] = await manager.query<PaymentRow[]>(
      `SELECT * FROM payments WHERE booking_id = $1 AND status = 'pending'`,
      [bookingId],
    );
    if (!payment) {
      [payment] = await manager.query<PaymentRow[]>(
        `INSERT INTO payments (booking_id, amount_paisa, currency)
         VALUES ($1, $2, $3) RETURNING *`,
        [bookingId, booking.total_paisa, CURRENCY],
      );
    }
    await manager.query(
      'INSERT INTO payment_keys (user_id, key, payment_id) VALUES ($1, $2, $3)',
      [userId, key, payment.id],
    );
    return payment;
  }

  /**
   * Opens the payment at the provider. If this fails, the next request tries
   * again with the same ID, so the provider never sees two payments.
   */
  private async open(payment: PaymentRow): Promise<string> {
    try {
      const { checkoutUrl } = await this.provider.start({
        paymentId: payment.id,
        amountPaisa: payment.amount_paisa,
        currency: payment.currency,
      });
      await this.db.query(
        'UPDATE payments SET checkout_url = $2 WHERE id = $1',
        [payment.id, checkoutUrl],
      );
      return checkoutUrl;
    } catch (error) {
      this.logger.error(`Could not open payment ${payment.id}`, error);
      throw new AppError(
        503,
        'PAYMENT_UNAVAILABLE',
        'Payments do not work at the moment. Please try again',
      );
    }
  }
}

const keyReused = () =>
  new AppError(
    422,
    'IDEMPOTENCY_KEY_REUSED',
    'This Idempotency-Key was used for another booking',
  );
