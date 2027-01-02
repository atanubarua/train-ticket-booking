import { ApiProperty, OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  Matches,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { IsName } from '../common/validators.js';
import { RouteSummaryResponse } from '../routes/routes.dto.js';
import {
  SEAT_CLASSES,
  type SeatClass,
  WEEKDAYS,
  type Weekday,
  ZONES,
  type Zone,
} from './train.entity.js';

export class AddCoachDto {
  /** @example "KA" */
  @Matches(/^[A-Z0-9]{1,10}$/, {
    message: 'code must be 1 to 10 capital letters or digits',
  })
  code: string;

  @ApiProperty({ enum: SEAT_CLASSES })
  @IsIn(SEAT_CLASSES)
  seatClass: SeatClass;

  /** Seats are numbered from 1 to this. */
  @IsInt()
  @Min(1)
  @Max(200)
  seatCount: number;
}

export class EditTrainDto {
  /** @example 704 */
  @IsInt()
  @Min(1)
  @Max(99_999)
  number: number;

  /** @example "Mahanagar Provati" */
  @IsName()
  nameEn: string;

  /** @example "মহানগর প্রভাতী" */
  @IsName()
  nameBn: string;

  @IsInt()
  @Min(1)
  @Max(2 ** 31 - 1)
  routeId: number;

  /** When the train leaves the first stop, in Asia/Dhaka. @example "07:45" */
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'departureTime must look like 07:45',
  })
  departureTime: string;

  /** Null if the train runs every day. */
  @ApiProperty({ enum: WEEKDAYS, nullable: true })
  @ValidateIf((_train, value) => value !== null)
  @IsIn(WEEKDAYS)
  weeklyOffDay: Weekday | null;

  @ApiProperty({ enum: ZONES })
  @IsIn(ZONES)
  zone: Zone;
}

export class AddTrainDto extends EditTrainDto {
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => AddCoachDto)
  coaches: AddCoachDto[];
}

export class SeatResponse {
  id: number;
  number: number;
}

export class CoachResponse {
  id: number;
  code: string;
  @ApiProperty({ enum: SEAT_CLASSES })
  seatClass: SeatClass;
  seats: SeatResponse[];
}

export class TrainSummaryResponse extends OmitType(EditTrainDto, ['routeId']) {
  id: number;
  route: RouteSummaryResponse;
}

export class TrainResponse extends TrainSummaryResponse {
  coaches: CoachResponse[];
}
