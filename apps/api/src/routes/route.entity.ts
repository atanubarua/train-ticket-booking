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

@Entity('routes')
export class Route {
  @PrimaryGeneratedColumn()
  id: number;

  @Column('text')
  name: string;

  @OneToMany(() => RouteStop, (stop) => stop.route)
  stops: Relation<RouteStop>[];
}

@Entity('route_stops')
export class RouteStop {
  @PrimaryColumn('integer')
  routeId: number;

  /** 1 is the first stop. */
  @PrimaryColumn('integer')
  seq: number;

  @Column('integer')
  stationId: number;

  /** Minutes after the train leaves the first stop. */
  @Column('integer')
  arrivalMinute: number;

  @Column('integer')
  departureMinute: number;

  /** Used for fares. It can differ from the real distance. */
  @Column('integer')
  chargeableKm: number;

  @ManyToOne(() => Route, (route) => route.stops)
  @JoinColumn()
  route: Relation<Route>;

  @ManyToOne(() => Station)
  @JoinColumn()
  station: Relation<Station>;
}
