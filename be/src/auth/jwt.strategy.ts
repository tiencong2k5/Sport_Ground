import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { UsersService } from '../users/users.service';

export interface AuthenticatedUser {
  userId: string;
  email: string;
  name: string;
  phone: string | null;
  roles: string[];
  status: string;
}

interface JwtPayload {
  sub: string;
  tokenUse: string;
  tokenVersion?: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly users: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    if (payload.tokenUse !== 'access') {
      throw new UnauthorizedException('Invalid access token');
    }
    const user = await this.users.findByIdWithRoles(payload.sub);
    if (
      !user ||
      user.status !== 'ACTIVE' ||
      (payload.tokenVersion ?? 0) !== user.tokenVersion
    ) {
      throw new UnauthorizedException('Account is unavailable');
    }
    return {
      userId: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      roles: user.roles.map(({ role }) => role.name),
      status: user.status,
    };
  }
}
