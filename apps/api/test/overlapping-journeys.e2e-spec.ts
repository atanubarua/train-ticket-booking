import type { DataSource } from 'typeorm';
import { connect } from './support/test-database.js';

// Stops on the sample route, in order.
const DHAKA = 1;
const BHAIRAB_BAZAR = 4;
const CUMILLA = 7;
const FENI = 9;
const CHATTOGRAM = 11;

const OVERLAP = { code: '23P01', constraint: 'no_overlapping_journeys' };

describe('Overlapping journeys (e2e)', () => {
  let db: DataSource;

  beforeAll(async () => {
    db = await connect(process.env.POSTGRES_DB!);
  });
  beforeEach(() => db.query('TRUNCATE seat_reservations'));
  afterAll(() => db.destroy());

  const reserve = (
    from: number,
    to: number,
    { status = 'confirmed', trip = 1, seat = 1 } = {},
  ) =>
    db.query(
      `INSERT INTO seat_reservations (trip_id, seat_id, from_seq, to_seq, status)
       VALUES ($1, $2, $3, $4, $5)`,
      [trip, seat, from, to, status],
    );

  it('lets two journeys share a seat when one starts where the other ends', async () => {
    await reserve(DHAKA, CUMILLA);
    await reserve(CUMILLA, CHATTOGRAM);
  });

  it.each([
    ['Dhaka to Cumilla', DHAKA, CUMILLA],
    ['Cumilla to Chattogram', CUMILLA, CHATTOGRAM],
  ])('rejects Bhairab Bazar to Feni after %s', async (_name, from, to) => {
    await reserve(from, to);
    await expect(reserve(BHAIRAB_BAZAR, FENI)).rejects.toMatchObject(OVERLAP);
  });

  it.each([
    ['held', 'held'],
    ['held', 'confirmed'],
    ['confirmed', 'held'],
  ])('rejects %s, then %s, for one journey', async (first, second) => {
    await reserve(DHAKA, CUMILLA, { status: first });
    await expect(
      reserve(DHAKA, CUMILLA, { status: second }),
    ).rejects.toMatchObject(OVERLAP);
  });

  it.each(['cancelled', 'expired'])('ignores a %s journey', async (status) => {
    await reserve(DHAKA, CHATTOGRAM, { status });
    await reserve(DHAKA, CHATTOGRAM);
  });

  it('rejects making an old journey active again when the seat is sold', async () => {
    await reserve(DHAKA, CUMILLA, { status: 'expired' });
    await reserve(DHAKA, CUMILLA);
    await expect(
      db.query(
        `UPDATE seat_reservations SET status = 'confirmed' WHERE status = 'expired'`,
      ),
    ).rejects.toMatchObject(OVERLAP);
  });

  it('treats other seats and other trips separately', async () => {
    await reserve(DHAKA, CHATTOGRAM);
    await reserve(DHAKA, CHATTOGRAM, { seat: 2 });
    await reserve(DHAKA, CHATTOGRAM, { trip: 2 });
  });

  it.each([
    ['backwards', CUMILLA, DHAKA],
    ['empty', CUMILLA, CUMILLA],
  ])('rejects a journey that is %s', async (_name, from, to) => {
    await expect(reserve(from, to)).rejects.toMatchObject({
      code: '23514',
      constraint: 'journey_goes_forward',
    });
  });

  it('accepts only one of many requests at the same moment', async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () => reserve(DHAKA, CHATTOGRAM)),
    );
    const won = results.filter(({ status }) => status === 'fulfilled');
    expect(won).toHaveLength(1);
    for (const result of results) {
      if (result.status === 'rejected') {
        // PostgreSQL may also stop one of them as a deadlock. Either is safe.
        expect(['23P01', '40P01']).toContain(result.reason.code);
      }
    }
  });
});
