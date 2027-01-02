import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../auth/access.js';
import { ChooseResultDto, FakePaymentResponse } from './fake-provider.dto.js';
import { FakePaymentProvider } from './fake-provider.js';

/**
 * The website of the fake payment company. It needs no login, because a real
 * company does not know our users. The payment ID is impossible to guess.
 */
@ApiTags('Fake payment provider')
@Public()
@Controller('fake-provider/payments')
export class FakeProviderController {
  constructor(private readonly provider: FakePaymentProvider) {}

  @Get(':id')
  show(@Param('id', ParseUUIDPipe) id: string): Promise<FakePaymentResponse> {
    return this.provider.show(id);
  }

  /** Chooses how the payment ends. No money and no card number is involved. */
  @Post(':id')
  @HttpCode(204)
  choose(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ChooseResultDto,
  ): Promise<void> {
    return this.provider.choose(id, body);
  }
}
