import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Station } from '../stations/station.entity.js';
import { Train } from '../trains/train.entity.js';

/** One train on one day. */
@Entity('trips')
export class Trip {
  @PrimaryGeneratedColumn()
  id: number;

  @Column('integer')
  trainId: number;

  /** The route when the trip was made. Its fares are used for this trip. */
  @Column('integer')
  routeId: number;

  /** The day the train leaves its first stop, in Asia/Dhaka: 2027-01-31. */
  @Column('date')
  serviceDate: string;

  @Column('timestamptz')
  saleOpensAt: Date;

  @ManyToOne(() => Train)
  @JoinColumn()
  train: Relation<Train>;

  @OneToMany(() => TripStop, (stop) => stop.trip)
  stops: Relation<TripStop>[];
}

@Entity('trip_stops')
export class TripStop {
  @PrimaryColumn('integer')
  tripId: number;

  /** 1 is the first stop. */
  @PrimaryColumn('integer')
  seq: number;

  @Column('integer')
  stationId: number;

  @Column('timestamptz')
  arrivesAt: Date;

  @Column('timestamptz')
  departsAt: Date;

  @Column('integer')
  chargeableKm: number;

  @ManyToOne(() => Trip, (trip) => trip.stops)
  @JoinColumn()
  trip: Relation<Trip>;

  @ManyToOne(() => Station)
  @JoinColumn()
  station: Relation<Station>;
}
