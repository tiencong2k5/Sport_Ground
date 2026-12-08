import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { UserWithRoles } from '../users/users.service';
import { UsersService } from '../users/users.service';

const userFixture = (
  roleName: string,
  status = 'ACTIVE',
): UserWithRoles => {
  const userId = '10000000-0000-4000-8000-000000000001';
  const roleId = '20000000-0000-4000-8000-000000000001';
  const now = new Date();
  return {
    id: userId,
    email: 'member@example.com',
    name: 'Member',
    phone: '0912345678',
    passwordHash: 'not-used-by-disabled-account',
    avatarUrl: null,
    status,
    createdAt: now,
    updatedAt: now,
    roles: [
      {
        id: '30000000-0000-4000-8000-000000000001',
        userId,
        roleId,
        assignedAt: now,
        role: { id: roleId, name: roleName, description: null },
      },
    ],
  };
};

function createService(options: {
  user?: UserWithRoles | null;
  emailFound?: boolean;
  verifiedPayload?: { sub: string; tokenUse: string };
  onCreateRole?: (roleName: string) => void;
} = {}) {
  const user = options.user ?? userFixture('CUSTOMER');
  const users = {
    findByEmail: async () => (options.emailFound === false ? null : user),
    findByIdWithRoles: async () => user,
    createWithRole: async (
      _data: unknown,
      roleName: string,
    ) => {
      options.onCreateRole?.(roleName);
      return userFixture(roleName);
    },
  } as unknown as UsersService;
  const jwt = {
    signAsync: async () => 'signed-token',
    verifyAsync: async () =>
      options.verifiedPayload ?? {
        sub: user.id,
        tokenUse: 'refresh',
      },
  } as unknown as JwtService;
  const config = {
    get: (_key: string, defaultValue: string) => defaultValue,
  } as unknown as ConfigService;
  return new AuthService(users, jwt, config);
}

describe('AuthService', () => {
  it('registers new public accounts with the CUSTOMER role', async () => {
    let assignedRole = '';
    const service = createService({
      emailFound: false,
      onCreateRole: (roleName) => {
        assignedRole = roleName;
      },
    });

    const session = await service.register({
      name: 'Member',
      email: 'MEMBER@example.com',
      phone: '0912345678',
      password: 'StrongPass123',
    });

    assert.equal(assignedRole, 'CUSTOMER');
    assert.deepEqual(session.user.roles, ['CUSTOMER']);
    assert.equal(typeof session.refreshToken, 'string');
  });

  it('does not authenticate a blocked account', async () => {
    const service = createService({
      user: userFixture('ADMIN', 'BLOCKED'),
    });

    await assert.rejects(
      service.login({ email: 'member@example.com', password: 'StrongPass123' }),
      UnauthorizedException,
    );
  });

  it('rejects an access token presented to the refresh endpoint', async () => {
    const service = createService({
      verifiedPayload: {
        sub: '10000000-0000-4000-8000-000000000001',
        tokenUse: 'access',
      },
    });

    await assert.rejects(service.refresh('not-a-refresh-token'), UnauthorizedException);
  });
});
