import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { IsName } from '../common/validators.js';
import { StationResponse } from '../stations/stations.dto.js';
import { SEAT_CLASSES, type SeatClass } from '../trains/train.entity.js';
import { JourneyDto, TripTrainResponse } from '../trips/trips.dto.js';

export const BOOKING_STATUSES = [
  'held',
  'confirmed',
  'cancelled',
  'expired',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export class HoldSeatDto {
  @IsInt()
  @Min(1)
  @Max(2 ** 31 - 1)
  seatId: number;

  /** The person who will use this seat. @example "Karim Uddin" */
  @IsName()
  passengerName: string;
}

export class HoldSeatsDto extends JourneyDto {
  @IsInt()
  @Min(1)
  @Max(2 ** 31 - 1)
  tripId: number;

  /** All of them are held, or none. The most in one booking is 4 by default. */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ArrayUnique((seat: HoldSeatDto | null) => seat?.seatId, {
    message: 'Each seat can be chosen only once',
  })
  @ValidateNested({ each: true })
  @Type(() => HoldSeatDto)
  seats: HoldSeatDto[];
}

export class BookedSeatResponse {
  /** @example "KA" */
  coach: string;
  number: number;
  @ApiProperty({ enum: SEAT_CLASSES })
  seatClass: SeatClass;
  passengerName: string;
  /** Sample fare in paisa, fixed when the seat was held. */
  farePaisa: number;
}

export class BookingResponse {
  id: string;
  @ApiProperty({ enum: BOOKING_STATUSES })
  status: BookingStatus;
  /** The seats are kept until then. @example "2027-01-31T07:45:00+06:00" */
  holdExpiresAt: string;
  /** Sample price of all seats, in paisa. */
  totalPaisa: number;
  tripId: number;
  train: TripTrainResponse;
  from: StationResponse;
  to: StationResponse;
  /** @example "2027-01-31T07:45:00+06:00" */
  departsAt: string;
  /** @example "2027-01-31T13:30:00+06:00" */
  arrivesAt: string;
  seats: BookedSeatResponse[];
}
