import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module.js';
import { FakeProviderController } from './fake/fake-provider.controller.js';
import { FakePaymentProvider } from './fake/fake-provider.js';
import { PaymentProvider } from './payment-provider.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';

@Module({
  imports: [BookingsModule],
  controllers: [PaymentsController, FakeProviderController],
  providers: [
    PaymentsService,
    FakePaymentProvider,
    // PAYMENT_PROVIDER has one possible value today. Choose by it here later.
    { provide: PaymentProvider, useExisting: FakePaymentProvider },
  ],
  exports: [PaymentsService],
})
export class PaymentsModule {}
