import { EnableBtreeGist1798900000000 } from './1798900000000-enable-btree-gist.js';
import { CreateSeatReservations1798900100000 } from './1798900100000-create-seat-reservations.js';
import { CreateUsersAndSessions1798900200000 } from './1798900200000-create-users-and-sessions.js';
import { AddUserRoles1798900300000 } from './1798900300000-add-user-roles.js';
import { CreateSavedPassengers1798900400000 } from './1798900400000-create-saved-passengers.js';
import { CreateStationsAndRoutes1798900500000 } from './1798900500000-create-stations-and-routes.js';
import { CreateTrains1798900600000 } from './1798900600000-create-trains.js';
import { CreateFares1798900700000 } from './1798900700000-create-fares.js';
import { CreateTrips1798900800000 } from './1798900800000-create-trips.js';
import { CreateBookings1798900900000 } from './1798900900000-create-bookings.js';
import { CreateFakePayments1798901000000 } from './1798901000000-create-fake-payments.js';
import { CreatePayments1798901100000 } from './1798901100000-create-payments.js';
import { AddRefunds1798901200000 } from './1798901200000-add-refunds.js';

/** Every migration, oldest first. A test fails if a file is missing here. */
export const migrations = [
  EnableBtreeGist1798900000000,
  CreateSeatReservations1798900100000,
  CreateUsersAndSessions1798900200000,
  AddUserRoles1798900300000,
  CreateSavedPassengers1798900400000,
  CreateStationsAndRoutes1798900500000,
  CreateTrains1798900600000,
  CreateFares1798900700000,
  CreateTrips1798900800000,
  CreateBookings1798900900000,
  CreateFakePayments1798901000000,
  CreatePayments1798901100000,
  AddRefunds1798901200000,
];
