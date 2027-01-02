import { Matches } from 'class-validator';
import { IsName } from '../common/validators.js';

export class SavePassengerDto {
  /** @example "Karim Uddin" */
  @IsName()
  name: string;

  /**
   * A made-up value that starts with DEMO-. Never enter a real NID, passport or
   * birth certificate number.
   * @example "DEMO-1234"
   */
  @Matches(/^DEMO-[A-Z0-9]{1,8}$/, {
    message:
      'sampleId must be made up, such as DEMO-1234. Never enter a real ID number',
  })
  sampleId: string;
}

export class PassengerResponse {
  id: string;
  name: string;
  /** A made-up value, not a real ID number. */
  sampleId: string;
}
