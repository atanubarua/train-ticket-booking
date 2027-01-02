import { EnableBtreeGist1798900000000 } from './1798900000000-enable-btree-gist.js';
import { CreateSeatReservations1798900100000 } from './1798900100000-create-seat-reservations.js';
import { CreateUsersAndSessions1798900200000 } from './1798900200000-create-users-and-sessions.js';
import { AddUserRoles1798900300000 } from './1798900300000-add-user-roles.js';
import { CreateSavedPassengers1798900400000 } from './1798900400000-create-saved-passengers.js';

/** Every migration, oldest first. A test fails if a file is missing here. */
export const migrations = [
  EnableBtreeGist1798900000000,
  CreateSeatReservations1798900100000,
  CreateUsersAndSessions1798900200000,
  AddUserRoles1798900300000,
  CreateSavedPassengers1798900400000,
];
