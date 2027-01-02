import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('saved_passengers')
export class SavedPassenger {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @Column('text')
  name: string;

  @Column('text')
  sampleId: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
