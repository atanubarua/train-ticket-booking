import { plainToInstance, Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  Min,
  validateSync,
} from 'class-validator';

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

  /** How many days ahead passengers can book, counting today. */
  @IsSetting(1, 60) BOOKING_WINDOW_DAYS: number = 7;
  /** The most seats in one booking. */
  @IsSetting(1, 20) SEAT_LIMIT: number = 4;
  /** How long seats are kept while the passenger pays. */
  @IsSetting(1, 60) HOLD_MINUTES: number = 10;
}

/** Checks all settings, and throws one error that lists every problem. */
export function readEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const env = plainToInstance(Env, source, { exposeDefaultValues: true });
  const errors = validateSync(env, { stopAtFirstError: true });
  if (errors.length > 0) {
    // The values are left out, because some of them are secrets.
    const problems = errors
      .flatMap(({ constraints }) => Object.values(constraints ?? {}))
      .map((problem) => `- ${problem}`);
    throw new Error(
      `The app cannot start because of these settings:\n${problems.join('\n')}\nSee .env.example.`,
    );
  }
  return env;
}
