import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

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

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
