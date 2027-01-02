import { plainToInstance, Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsString,
  Matches,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

/** Secrets in .env.example contain this, so production can refuse them. */
const LOCAL_ONLY = 'local_dev_only';

/** A whole number. "1e3" and " " are not accepted as numbers. */
const IsSetting =
  (min: number, max: number) => (target: object, key: string) => {
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value,
    )(target, key);
    const message = `$property must be a whole number from ${min} to ${max}`;
    IsInt({ message })(target, key);
    Min(min, { message })(target, key);
    Max(max, { message })(target, key);
  };

const IsPort = () => IsSetting(1, 65535);

const IsText = () => (target: object, key: string) => {
  const message = '$property is missing';
  IsString({ message })(target, key);
  IsNotEmpty({ message })(target, key);
};

const IsTime = () =>
  Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: '$property must be a time like 08:00',
  });

const IsSecret = () => (target: object, key: string) => {
  const message = '$property must be a random text of at least 32 characters';
  IsString({ message })(target, key);
  MinLength(32, { message })(target, key);
};

/**
 * Every setting the app uses. Inject this class to read them.
 * Settings with a value here are optional in the environment.
 */
export class Env {
  @IsPort() PORT: number = 4000;

  @IsText() POSTGRES_HOST: string;
  @IsPort() POSTGRES_PORT: number;
  @IsText() POSTGRES_USER: string;
  @IsText() POSTGRES_PASSWORD: string;
  @IsText() POSTGRES_DB: string;

  @IsText() REDIS_HOST: string;
  @IsPort() REDIS_PORT: number;
  @IsSetting(0, 15) REDIS_DB: number = 0;

  /** How many proxies are in front of the API. Needed to find a user's IP. */
  @IsSetting(0, 5) TRUSTED_PROXIES: number = 0;

  /** Signs access tokens. Changing it makes every access token invalid. */
  @IsSecret() ACCESS_TOKEN_SECRET: string;
  @IsSetting(1, 60) ACCESS_TOKEN_MINUTES: number = 15;
  /** How long a person stays signed in without entering a password. */
  @IsSetting(1, 90) SESSION_DAYS: number = 30;

  /** How many days ahead passengers can book, counting today. */
  @IsSetting(1, 60) BOOKING_WINDOW_DAYS: number = 7;
  /**
   * When a day's tickets go on sale, in Asia/Dhaka, on the first day of its
   * booking window. Each zone has its own time. Trips that exist keep theirs.
   */
  @IsTime() SALE_OPENS_EAST: string = '14:00';
  @IsTime() SALE_OPENS_WEST: string = '08:00';
  /** The most seats in one booking. */
  @IsSetting(1, 20) SEAT_LIMIT: number = 4;
  /** How long seats are kept while the passenger pays. */
  @IsSetting(1, 60) HOLD_MINUTES: number = 10;
}

/** Checks all settings, and throws one error that lists every problem. */
export function readEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const env = plainToInstance(Env, source, { exposeDefaultValues: true });
  // The values are left out, because some of them are secrets.
  const problems = validateSync(env, { stopAtFirstError: true }).flatMap(
    ({ constraints }) => Object.values(constraints ?? {}),
  );
  if (
    source.NODE_ENV === 'production' &&
    env.ACCESS_TOKEN_SECRET?.includes(LOCAL_ONLY)
  ) {
    problems.push(
      'ACCESS_TOKEN_SECRET still has the public value from .env.example',
    );
  }
  if (problems.length > 0) {
    throw new Error(
      `The app cannot start because of these settings:\n${problems.map((problem) => `- ${problem}`).join('\n')}\nSee .env.example.`,
    );
  }
  return env;
}
