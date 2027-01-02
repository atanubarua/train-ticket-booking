import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Route } from '../routes/route.entity.js';

/** In the order of JavaScript's Date.getDay(). */
export const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export const ZONES = ['east', 'west'] as const;
export type Zone = (typeof ZONES)[number];

export const SEAT_CLASSES = ['shovan_chair', 'snigdha', 'ac_seat'] as const;
export type SeatClass = (typeof SEAT_CLASSES)[number];

@Entity('trains')
export class Train {
  @PrimaryGeneratedColumn()
  id: number;

  @Column('integer')
  number: number;

  @Column('text')
  nameEn: string;

  @Column('text')
  nameBn: string;

  @Column('integer')
  routeId: number;

  /** When it leaves the first stop, in Asia/Dhaka. */
  @Column('time')
  departureTime: string;

  /** Null if the train runs every day. */
  @Column({ type: 'enum', enum: WEEKDAYS, nullable: true })
  weeklyOffDay: Weekday | null;

  @Column({ type: 'enum', enum: ZONES })
  zone: Zone;

  @ManyToOne(() => Route)
  @JoinColumn()
  route: Relation<Route>;

  @OneToMany(() => Coach, (coach) => coach.train)
  coaches: Relation<Coach>[];
}

@Entity('coaches')
export class Coach {
  @PrimaryGeneratedColumn()
  id: number;

  @Column('integer')
  trainId: number;

  @Column('text')
  code: string;

  @Column({ type: 'enum', enum: SEAT_CLASSES })
  seatClass: SeatClass;

  @ManyToOne(() => Train, (train) => train.coaches)
  @JoinColumn()
  train: Relation<Train>;

  @OneToMany(() => Seat, (seat) => seat.coach)
  seats: Relation<Seat>[];
}

@Entity('seats')
export class Seat {
  @PrimaryGeneratedColumn()
  id: number;

  @Column('integer')
  coachId: number;

  @Column('integer')
  number: number;

  @ManyToOne(() => Coach, (coach) => coach.seats)
  @JoinColumn()
  coach: Relation<Coach>;
}
