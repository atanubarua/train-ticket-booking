import { Module } from '@nestjs/common';
import { FakeProviderController } from './fake/fake-provider.controller.js';
import { FakePaymentProvider } from './fake/fake-provider.js';
import { PaymentProvider } from './payment-provider.js';

@Module({
  controllers: [FakeProviderController],
  providers: [
    FakePaymentProvider,
    // PAYMENT_PROVIDER has one possible value today. Choose by it here later.
    { provide: PaymentProvider, useExisting: FakePaymentProvider },
  ],
  exports: [PaymentProvider],
})
export class PaymentsModule {}
