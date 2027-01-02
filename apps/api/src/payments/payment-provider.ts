import type { IncomingHttpHeaders } from 'node:http';

/** All prices in this project are in Bangladeshi Taka. */
export const CURRENCY = 'BDT';

export interface PaymentRequest {
  /** Our own ID. The provider uses it to recognise a repeated request. */
  paymentId: string;
  amountPaisa: number;
  currency: string;
}

export interface PaymentResult extends PaymentRequest {
  status: 'pending' | 'succeeded' | 'failed';
}

/**
 * A company that takes payments. The app uses only this class, so a real
 * sandbox can be added next to the fake one.
 *
 * Card numbers never reach this app: the person pays on the provider's page.
 */
export abstract class PaymentProvider {
  /** Starts a payment. A second call with the same ID changes nothing. */
  abstract start(payment: PaymentRequest): Promise<{ checkoutUrl: string }>;

  /** Asks for the result. Null if the provider does not know the payment. */
  abstract getResult(paymentId: string): Promise<PaymentResult | null>;

  /** Gives all the money back. A second call changes nothing. */
  abstract refund(paymentId: string): Promise<void>;

  /** Reads a message from the provider. Null if the signature is wrong. */
  abstract readCallback(
    body: Buffer,
    headers: IncomingHttpHeaders,
  ): PaymentResult | null;
}
