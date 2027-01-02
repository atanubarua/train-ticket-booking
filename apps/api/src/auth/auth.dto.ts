import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { NormalizeEmail, NormalizePhone, Trim } from '../common/transforms.js';
import { type Role, ROLE_NAMES } from '../users/user.entity.js';

export class SignUpDto {
  /** @example "Rahim Uddin" */
  @Trim()
  @IsString()
  @Length(1, 100)
  name: string;

  /** @example "rahim@example.com" */
  @NormalizeEmail()
  @IsEmail()
  @MaxLength(254)
  email: string;

  /** A Bangladeshi mobile number. @example "01712345678" */
  @NormalizePhone()
  @Matches(/^\+8801[3-9]\d{8}$/, {
    message: 'phone must be a Bangladeshi mobile number',
  })
  phone: string;

  /** @example "a long password" */
  @IsString()
  @Length(8, 128)
  password: string;
}

export class LoginDto {
  /** @example "rahim@example.com" */
  @NormalizeEmail()
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  email: string;

  /** @example "a long password" */
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password: string;
}

export class RefreshTokenDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  refreshToken: string;
}

export class UserResponse {
  id: string;
  name: string;
  email: string;
  phone: string;
  @ApiProperty({ enum: ROLE_NAMES })
  role: Role;
}

export class TokensResponse {
  /** Send this as "Authorization: Bearer <token>". */
  accessToken: string;
  /** How many seconds the access token works for. */
  expiresIn: number;
  /** Works once. Each refresh returns a new one. */
  refreshToken: string;
}

export class SignedInResponse extends TokensResponse {
  user: UserResponse;
}
