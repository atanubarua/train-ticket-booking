import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const ROLE_NAMES = ['passenger', 'admin', 'checker'] as const;
export type Role = (typeof ROLE_NAMES)[number];

export const isRole = (value: unknown): value is Role =>
  ROLE_NAMES.includes(value as Role);

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('text')
  name: string;

  /** Always lower case. */
  @Column('text')
  email: string;

  /** Always in the form +8801XXXXXXXXX. */
  @Column('text')
  phone: string;

  /** Loaded only when a query asks for it. */
  @Column('text', { select: false })
  passwordHash: string;

  @Column({ type: 'enum', enum: ROLE_NAMES, default: 'passenger' })
  role: Role;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
