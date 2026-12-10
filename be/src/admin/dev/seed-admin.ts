import * as bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '../../generated/prisma/client';
import { createDevPrisma } from '../../owner/dev/dev-prisma';

/** Dev only: creates an admin account plus demo customers, bookings and complaints. */
const ADMIN = { email: 'admin@sportground.test', password: 'AdminDemo@2026', name: 'Admin Demo' };
const pick = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)];

async function ensureRole(prisma: PrismaClient, name: string) {
  return prisma.role.upsert({
    where: { name },
    update: {},
    create: { id: randomUUID(), name, description: name },
  });
}

async function ensureUser(prisma: PrismaClient, email: string, name: string, password: string, role: string, createdAt?: Date) {
  const roleRow = await ensureRole(prisma, role);
  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { id: randomUUID(), email, name, passwordHash: await bcrypt.hash(password, 10), ...(createdAt ? { createdAt } : {}) },
  });
  const link = await prisma.userRole.findUnique({ where: { userId_roleId: { userId: user.id, roleId: roleRow.id } } });
  if (!link) await prisma.userRole.create({ data: { id: randomUUID(), userId: user.id, roleId: roleRow.id } });
  return user;
}

async function main() {
  const { prisma, close } = createDevPrisma();
  try {
    await ensureUser(prisma, ADMIN.email, ADMIN.name, ADMIN.password, 'ADMIN');
    const fields = await prisma.sportField.findMany({ include: { pricingRules: true } });
    if (!fields.length) throw new Error('Run `npm run db:seed:fields` first.');
    if ((await prisma.booking.count()) > 0) {
      console.log('Bookings already exist; admin account ensured only.');
      return;
    }
    const day = 86_400_000;
    const customers = [] as { id: string; name: string; email: string }[];
    const names = ['Nguyễn Văn An', 'Trần Thị Bình', 'Lê Quang Cường', 'Phạm Minh Đức', 'Hoàng Thu Hà', 'Vũ Đình Khoa', 'Đặng Mỹ Linh', 'Bùi Tuấn Nam', 'Ngô Bảo Ngọc', 'Đỗ Hải Phong'];
    for (const [i, name] of names.entries()) {
      customers.push(await ensureUser(prisma, `customer${i + 1}@sportground.test`, name, 'DemoPass123', 'CUSTOMER', new Date(Date.now() - Math.random() * 90 * day)));
    }
    const statuses = ['COMPLETED', 'COMPLETED', 'COMPLETED', 'CONFIRMED', 'PENDING', 'CANCELLED', 'REJECTED'] as const;
    const bookings: { id: string; userId: string }[] = [];
    for (let i = 0; i < 260; i += 1) {
      const field = pick(fields);
      const customer = pick(customers);
      const daysAgo = Math.floor(Math.pow(Math.random(), 1.3) * 60);
      const start = new Date(Date.now() - daysAgo * day);
      start.setUTCHours(Math.floor(Math.random() * 14) + 1, 0, 0, 0);
      const hours = pick([1, 1, 2]);
      const rate = Number(field.pricingRules[0]?.pricePerHour ?? 200000);
      const status = pick([...statuses]);
      const total = rate * hours;
      const booking = await prisma.booking.create({
        data: {
          id: randomUUID(),
          bookingCode: `BK${Date.now().toString(36).toUpperCase()}${i}`,
          startAt: start,
          endAt: new Date(start.getTime() + hours * 3_600_000),
          totalDuration: hours * 60,
          totalPrice: total,
          status,
          customerName: customer.name,
          customerEmail: customer.email,
          userId: customer.id,
          fieldId: field.id,
          createdAt: new Date(start.getTime() - 2 * day),
        },
      });
      bookings.push(booking);
    }
    const cats = ['PAYMENT', 'FIELD_QUALITY', 'OWNER_BEHAVIOR', 'OTHER'];
    const cstatus = ['OPEN', 'OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
    for (let i = 0; i < 14; i += 1) {
      const b = pick(bookings);
      await prisma.complaint.create({
        data: {
          id: randomUUID(), bookingId: b.id, userId: b.userId, category: pick(cats),
          title: `Khiếu nại demo #${i + 1}`, description: 'Dữ liệu mẫu cho dashboard.',
          status: pick(cstatus), createdAt: new Date(Date.now() - Math.random() * 45 * day),
        },
      });
    }
    console.log('Seeded demo data. Admin:', ADMIN.email, ADMIN.password);
  } finally {
    await close();
  }
}

void main().catch((error) => { console.error(error); process.exit(1); });
