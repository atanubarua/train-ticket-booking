import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { StationResponse } from '../stations/stations.dto.js';
import { SEAT_CLASSES, type SeatClass } from '../trains/train.entity.js';

export class JourneyDto {
  /** ID of the station where the passenger gets on. */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2 ** 31 - 1)
  from: number;

  /** ID of the station where the passenger gets off. */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2 ** 31 - 1)
  to: number;
}

export class SearchTripsDto extends JourneyDto {
  /**
   * The day the train leaves the "from" station, in Asia/Dhaka. A night train
   * may have started the day before.
   * @example "2027-01-31"
   */
  @Matches(/^20\d\d-\d\d-\d\d$/, { message: 'date must look like 2027-01-31' })
  @IsISO8601({ strict: true }, { message: 'date must be a real date' })
  date: string;

  @ApiPropertyOptional({ enum: SEAT_CLASSES })
  @IsOptional()
  @IsIn(SEAT_CLASSES)
  seatClass?: SeatClass;
}

export class SeatMapDto extends OmitType(SearchTripsDto, ['date']) {}

export class TripTrainResponse {
  number: number;
  nameEn: string;
  nameBn: string;
}

export class TripClassResponse {
  @ApiProperty({ enum: SEAT_CLASSES })
  seatClass: SeatClass;
  /** Sample fare for one seat on this journey, in paisa. */
  farePaisa: number;
  /** Seats that are free for the whole journey. */
  freeSeats: number;
}

export class TripResponse {
  id: number;
  train: TripTrainResponse;
  from: StationResponse;
  to: StationResponse;
  /** When the train leaves "from". @example "2027-01-31T07:45:00+06:00" */
  departsAt: string;
  /** When the train reaches "to". @example "2027-01-31T13:30:00+06:00" */
  arrivesAt: string;
  /** Seats cannot be booked before this. @example "2027-01-25T14:00:00+06:00" */
  saleOpensAt: string;
  classes: TripClassResponse[];
}

export class SeatMapSeatResponse {
  /** Use this to book the seat. */
  id: number;
  number: number;
  /** True if nobody has the seat on any part of the journey. */
  free: boolean;
}

export class SeatMapCoachResponse {
  /** @example "KA" */
  code: string;
  @ApiProperty({ enum: SEAT_CLASSES })
  seatClass: SeatClass;
  /** Sample fare for one seat on this journey, in paisa. */
  farePaisa: number;
  seats: SeatMapSeatResponse[];
}
