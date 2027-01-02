import { Column, Entity, PrimaryColumn } from 'typeorm';
import { SEAT_CLASSES, type SeatClass } from '../trains/train.entity.js';

/** The price of the whole route in one class. */
@Entity('fares')
export class Fare {
  @PrimaryColumn('integer')
  routeId: number;

  @PrimaryColumn({ type: 'enum', enum: SEAT_CLASSES })
  seatClass: SeatClass;

  @Column('integer')
  fullFarePaisa: number;
}
