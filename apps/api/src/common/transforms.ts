import { Transform } from 'class-transformer';

const text = (change: (value: string) => string) => () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? change(value) : value,
  );

/** Removes spaces at both ends before the value is checked. */
export const Trim = text((value) => value.trim());

export const NormalizeEmail = text((value) => value.trim().toLowerCase());

/** Turns 01712-345678, 8801712345678 and +880 1712 345678 into +8801712345678. */
export const NormalizePhone = text((value) =>
  value.replace(/[\s-]/g, '').replace(/^(\+?88)?(?=01)/, '+88'),
);
