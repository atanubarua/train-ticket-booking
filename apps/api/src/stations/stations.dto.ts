import { Matches } from 'class-validator';
import { IsName } from '../common/validators.js';

export class SaveStationDto {
  /** Short and unique. @example "DHAKA" */
  @Matches(/^[A-Z][A-Z0-9_]{1,19}$/, {
    message: 'code must be 2 to 20 capital letters, digits or _',
  })
  code: string;

  /** @example "Dhaka" */
  @IsName()
  nameEn: string;

  /** @example "ঢাকা" */
  @IsName()
  nameBn: string;
}

export class StationResponse extends SaveStationDto {
  id: number;
}
