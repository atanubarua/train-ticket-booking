import {
  Body,
  Controller,
  Get,
  HttpCode,
  Ip,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  LoginDto,
  RefreshTokenDto,
  SignedInResponse,
  SignUpDto,
  TokensResponse,
  UserResponse,
} from './auth.dto.js';
import { AuthGuard, CurrentUser, type SignedInUser } from './auth.guard.js';
import { AuthService } from './auth.service.js';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Creates an account and signs in. */
  @Post('sign-up')
  signUp(@Body() body: SignUpDto): Promise<SignedInResponse> {
    return this.auth.signUp(body);
  }

  @Post('login')
  @HttpCode(200)
  login(@Body() body: LoginDto, @Ip() ip: string): Promise<SignedInResponse> {
    return this.auth.login(body, ip);
  }

  /** Swaps a refresh token for new tokens. Using an old one ends the session. */
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() body: RefreshTokenDto): Promise<TokensResponse> {
    return this.auth.refresh(body.refreshToken);
  }

  /** Cancels the refresh token. */
  @Post('logout')
  @HttpCode(204)
  logout(@Body() body: RefreshTokenDto): Promise<void> {
    return this.auth.logout(body.refreshToken);
  }

  /** Shows the signed-in user. */
  @Get('me')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  me(@CurrentUser() user: SignedInUser): Promise<UserResponse> {
    return this.auth.getUser(user.id);
  }
}
