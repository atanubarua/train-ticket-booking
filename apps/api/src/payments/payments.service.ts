import { Injectable, Logger } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { AppError } from '../common/app-error.js';
import { isUniqueViolation } from '../database/errors.js';
import { CURRENCY, PaymentProvider } from './payment-provider.js';
import type { PaymentResponse, PaymentStatus } from './payments.dto.js';

interface PaymentRow {
  id: string;
  booking_id: string;
  status: PaymentStatus;
  amount_paisa: number;
  currency: string;
  checkout_url: string | null;
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly db: DataSource,
    private readonly provider: PaymentProvider,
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
