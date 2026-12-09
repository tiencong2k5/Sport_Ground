import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '../generated/prisma/client';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service';
import { UserWithRoles } from '../users/users.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

interface RefreshPayload {
  sub: string;
  tokenUse: 'refresh';
  tokenVersion?: number;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async register(input: RegisterDto) {
    this.validatePasswordLength(input.password);
    const email = input.email.trim().toLowerCase();
    if (await this.users.findByEmail(email)) {
      throw new ConflictException('Email is already registered');
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    let user: UserWithRoles;
    try {
      user = await this.users.createWithRole(
        {
          email,
          name: input.name.trim(),
          phone: input.phone,
          passwordHash,
        },
        'CUSTOMER',
        'Khách đặt sân',
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Email is already registered');
      }
      throw error;
    }

    return this.createSession(user);
  }

  async login(input: LoginDto) {
    this.validatePasswordLength(input.password);
    const user = await this.users.findByEmail(input.email.trim().toLowerCase());
    const passwordMatches = user
      ? await bcrypt.compare(input.password, user.passwordHash)
      : false;
    const isLockedOwner =
      user !== null &&
      ['LOCKED', 'BLOCKED'].includes(user.status) &&
      user.roles.some(({ role }) => role.name === 'OWNER');
    if (!user || !passwordMatches || (user.status !== 'ACTIVE' && !isLockedOwner)) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.createSession(user);
  }

  async refresh(refreshToken: string) {
    let payload: RefreshPayload;
    try {
      payload = await this.jwt.verifyAsync<RefreshPayload>(refreshToken);
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (!payload.sub || payload.tokenUse !== 'refresh') {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.users.findByIdWithRoles(payload.sub);
    const isLockedOwner =
      user !== null &&
      ['LOCKED', 'BLOCKED'].includes(user.status) &&
      user.roles.some(({ role }) => role.name === 'OWNER');
    if (
      !user ||
      (payload.tokenVersion ?? 0) !== user.tokenVersion ||
      (user.status !== 'ACTIVE' && !isLockedOwner)
    ) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    return this.createSession(user);
  }

  private async createSession(user: UserWithRoles) {
    const roles = user.roles.map(({ role }) => role.name);
    const tokenPayload = {
      sub: user.id,
      email: user.email,
      roles,
      tokenVersion: user.tokenVersion,
    };
    const accessToken = await this.jwt.signAsync({
      ...tokenPayload,
      tokenUse: 'access',
    });
    const refreshToken = await this.jwt.signAsync(
      {
        sub: user.id,
        tokenUse: 'refresh',
        tokenVersion: user.tokenVersion,
      },
      {
        expiresIn: this.config.get<string>(
          'JWT_REFRESH_EXPIRES_IN',
          '7d',
        ) as `${number}${'s' | 'm' | 'h' | 'd'}`,
      },
    );

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: user.phone,
        roles,
        status: user.status,
        lockedAt: user.lockedAt,
        lockedReason: user.lockedReason,
      },
    };
  }

  private validatePasswordLength(password: string) {
    if (Buffer.byteLength(password, 'utf8') > 72) {
      throw new BadRequestException('Password must not exceed 72 UTF-8 bytes');
    }
  }
}
