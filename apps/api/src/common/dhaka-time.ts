const SIX_HOURS = 6 * 60 * 60 * 1000;

/**
 * The same moment, written as Asia/Dhaka time: 2027-01-31T07:45:00+06:00.
 * Bangladesh is 6 hours ahead of UTC all year.
 */
export const toDhakaTime = (time: Date): string =>
  `${new Date(time.getTime() + SIX_HOURS).toISOString().slice(0, 19)}+06:00`;
