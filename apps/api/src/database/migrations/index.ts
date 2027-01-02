import { EnableBtreeGist1798900000000 } from './1798900000000-enable-btree-gist.js';
import { CreateSeatReservations1798900100000 } from './1798900100000-create-seat-reservations.js';

/** Every migration, oldest first. A test fails if a file is missing here. */
export const migrations = [
  EnableBtreeGist1798900000000,
  CreateSeatReservations1798900100000,
];
