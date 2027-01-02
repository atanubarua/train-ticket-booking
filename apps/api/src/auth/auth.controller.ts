import { Body, Controller, Get, HttpCode, Ip, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  LoginDto,
  RefreshTokenDto,
  SignedInResponse,
  SignUpDto,
  TokensResponse,
  UserResponse,
} from './auth.dto.js';
import { CurrentUser, Public, type SignedInUser } from './access.js';
import { AuthService } from './auth.service.js';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Creates an account and signs in. */
  @Public()
  @Post('sign-up')
  signUp(@Body() body: SignUpDto): Promise<SignedInResponse> {
    return this.auth.signUp(body);
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  login(@Body() body: LoginDto, @Ip() ip: string): Promise<SignedInResponse> {
    return this.auth.login(body, ip);
  }

  /** Swaps a refresh token for new tokens. Using an old one ends the session. */
  @Public()
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() body: RefreshTokenDto): Promise<TokensResponse> {
    return this.auth.refresh(body.refreshToken);
  }

  /** Cancels the refresh token. */
  @Public()
  @Post('logout')
  @HttpCode(204)
  logout(@Body() body: RefreshTokenDto): Promise<void> {
    return this.auth.logout(body.refreshToken);
  }

  /** Shows the signed-in user. */
  @Get('me')
  me(@CurrentUser() user: SignedInUser): Promise<UserResponse> {
    return this.auth.getUser(user.id);
  }
}
