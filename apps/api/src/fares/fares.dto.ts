import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsDivisibleBy,
  IsIn,
  IsInt,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { SEAT_CLASSES, type SeatClass } from '../trains/train.entity.js';

export class FareDto {
  @ApiProperty({ enum: SEAT_CLASSES })
  @IsIn(SEAT_CLASSES)
  seatClass: SeatClass;

  /** Price of the whole route in paisa. It must be a whole number of Taka. @example 34500 */
  @IsInt()
  @Min(100)
  @Max(10_000_000)
  @IsDivisibleBy(100, {
    message: 'fullFarePaisa must be a whole number of Taka',
  })
  fullFarePaisa: number;
}

export class SaveFaresDto {
  /** One for each class. A class without a fare cannot be sold. */
  @IsArray()
  @ArrayUnique((fare: FareDto | null) => fare?.seatClass, {
    message: 'Each class can have only one fare',
  })
  @ValidateNested({ each: true })
  @Type(() => FareDto)
  fares: FareDto[];
}
