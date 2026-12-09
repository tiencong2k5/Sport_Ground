import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma, User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const userWithRoles = {
  roles: { include: { role: true } },
} satisfies Prisma.UserInclude;

export type UserWithRoles = Prisma.UserGetPayload<{
  include: typeof userWithRoles;
}>;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findByEmail(email: string): Promise<UserWithRoles | null> {
    return this.prisma.user.findUnique({
      where: { email },
      include: userWithRoles,
    });
  }

  findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  findByIdWithRoles(id: string): Promise<UserWithRoles | null> {
    return this.prisma.user.findUnique({
      where: { id },
      include: userWithRoles,
    });
  }

  createWithRole(
    data: Pick<
      Prisma.UserCreateInput,
      'email' | 'name' | 'passwordHash' | 'phone'
    >,
    roleName: string,
    roleDescription: string,
  ): Promise<UserWithRoles> {
    return this.prisma.$transaction(async (transaction) => {
      const role = await transaction.role.upsert({
        where: { name: roleName },
        update: {},
        create: {
          id: randomUUID(),
          name: roleName,
          description: roleDescription,
        },
      });

      return transaction.user.create({
        data: {
          id: randomUUID(),
          ...data,
          roles: {
            create: {
              id: randomUUID(),
              role: { connect: { id: role.id } },
            },
          },
        },
        include: userWithRoles,
      });
    });
  }
}
