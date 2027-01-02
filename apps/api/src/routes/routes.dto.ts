import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { IsName } from '../common/validators.js';
import { StationResponse } from '../stations/stations.dto.js';

const FOUR_DAYS = 4 * 24 * 60;

export class RouteStopDto {
  @IsInt()
  @Min(1)
  @Max(2 ** 31 - 1)
  stationId: number;

  /** Minutes after the train leaves the first stop. 0 for the first stop. */
  @IsInt()
  @Min(0)
  @Max(FOUR_DAYS)
  arrivalMinute: number;

  /** The same as arrivalMinute for the last stop. */
  @IsInt()
  @Min(0)
  @Max(FOUR_DAYS)
  departureMinute: number;

  /** Distance from the first stop, used for fares. It can differ from the real distance. */
  @IsInt()
  @Min(0)
  @Max(5000)
  chargeableKm: number;
}

export class SaveRouteDto {
  /** @example "Dhaka to Chattogram" */
  @IsName()
  name: string;

  /** In the order that the train reaches them. */
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => RouteStopDto)
  stops: RouteStopDto[];
}

export class RouteStopResponse {
  /** 1 is the first stop. */
  seq: number;
  station: StationResponse;
  arrivalMinute: number;
  departureMinute: number;
  chargeableKm: number;
}

export class RouteSummaryResponse {
  id: number;
  name: string;
}

export class RouteResponse extends RouteSummaryResponse {
  stops: RouteStopResponse[];
}
