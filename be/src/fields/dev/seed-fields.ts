import * as bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { createDevPrisma } from '../../owner/dev/dev-prisma';

const OWNER = {
  email: 'owner.demo@sportground.test',
  password: 'OwnerDemo@2026',
  name: 'Chủ sân Demo',
};

const SAMPLE_FIELDS = [
  { name: 'Sân bóng Mỹ Đình - Sân 1', sportType: 'Bóng đá', location: 'Nam Từ Liêm, Hà Nội', pricePerHour: 400000 },
  { name: 'Sân bóng Mỹ Đình - Sân 2', sportType: 'Bóng đá', location: 'Nam Từ Liêm, Hà Nội', pricePerHour: 400000 },
  { name: 'Sân bóng Mỹ Đình - Sân 3', sportType: 'Bóng đá', location: 'Nam Từ Liêm, Hà Nội', pricePerHour: 450000 },
  { name: 'Sân Cầu Giấy Arena - Sân A', sportType: 'Bóng đá', location: 'Cầu Giấy, Hà Nội', pricePerHour: 350000 },
  { name: 'Sân Cầu Giấy Arena - Sân B', sportType: 'Bóng đá', location: 'Cầu Giấy, Hà Nội', pricePerHour: 350000 },
  { name: 'Cầu lông Thanh Xuân - Sân 1', sportType: 'Cầu lông', location: 'Thanh Xuân, Hà Nội', pricePerHour: 120000 },
  { name: 'Cầu lông Thanh Xuân - Sân 2', sportType: 'Cầu lông', location: 'Thanh Xuân, Hà Nội', pricePerHour: 120000 },
  { name: 'Cầu lông Thanh Xuân - Sân 3', sportType: 'Cầu lông', location: 'Thanh Xuân, Hà Nội', pricePerHour: 120000 },
  { name: 'Tennis Hồ Tây - Sân 1', sportType: 'Tennis', location: 'Tây Hồ, Hà Nội', pricePerHour: 250000 },
  { name: 'Pickleball Quận 7 - Sân 1', sportType: 'Pickleball', location: 'Quận 7, TP. Hồ Chí Minh', pricePerHour: 180000 },
  { name: 'Pickleball Quận 7 - Sân 2', sportType: 'Pickleball', location: 'Quận 7, TP. Hồ Chí Minh', pricePerHour: 180000 },
  { name: 'Bóng rổ Thủ Đức - Sân 1', sportType: 'Bóng rổ', location: 'Thủ Đức, TP. Hồ Chí Minh', pricePerHour: 200000 },
];

async function main() {
  const { prisma, close } = createDevPrisma();
  try {
    const role = await prisma.role.upsert({
      where: { name: 'OWNER' },
      update: {},
      create: { id: randomUUID(), name: 'OWNER', description: 'Chủ sân' },
    });
    const owner = await prisma.user.upsert({
      where: { email: OWNER.email },
      update: {},
      create: {
        id: randomUUID(),
        email: OWNER.email,
        name: OWNER.name,
        passwordHash: await bcrypt.hash(OWNER.password, 12),
      },
    });
    const userRole = await prisma.userRole.findUnique({
      where: { userId_roleId: { userId: owner.id, roleId: role.id } },
    });
    if (!userRole) {
      await prisma.userRole.create({
        data: { id: randomUUID(), userId: owner.id, roleId: role.id },
      });
    }

    const application = await prisma.ownerApplication.findFirst({
      where: { userId: owner.id },
    });
    if (!application) {
      await prisma.ownerApplication.create({
        data: {
          id: randomUUID(),
          userId: owner.id,
          businessName: 'Công ty TNHH Sân Demo',
          representativeName: OWNER.name,
          businessAddress: 'Hà Nội',
          businessPhone: '0912345678',
          status: 'APPROVED',
          reviewedAt: new Date(),
        },
      });
    }

    const complexes = new Map<string, string>();
    let created = 0;
    for (const [index, sample] of SAMPLE_FIELDS.entries()) {
      const [district, province] = sample.location.split(',').map((part) => part.trim());
      const locationKey = `${district}|${province}`;
      let complexId = complexes.get(locationKey);
      if (!complexId) {
        const complex = await prisma.courtComplex.findFirst({
          where: { ownerId: owner.id, district, province },
          select: { id: true },
        });
        if (complex) {
          complexId = complex.id;
        } else {
          const createdComplex = await prisma.courtComplex.create({
            data: {
              id: randomUUID(),
              ownerId: owner.id,
              name: `${district} Demo`,
              address: `Sân thể thao ${district}`,
              district,
              province,
              phone: '0912345678',
              status: 'ACTIVE',
              createdAt: new Date(),
              updatedAt: new Date(),
            },
          });
          complexId = createdComplex.id;
        }
        complexes.set(locationKey, complexId);
      }

      const code = `DEMO-${index + 1}`;
      const existing = await prisma.sportField.findFirst({
        where: { complexId, code },
        select: { id: true },
      });
      if (existing) continue;

      const sportType = await prisma.sportType.upsert({
        where: { name: sample.sportType },
        update: {},
        create: {
          id: randomUUID(),
          name: sample.sportType,
          status: 'ACTIVE',
        },
      });
      await prisma.sportField.create({
        data: {
          complexId,
          sportTypeId: sportType.id,
          name: sample.name,
          code,
          operatingHours: {
            create: Array.from({ length: 7 }, (_, dayOfWeek) => ({
              id: randomUUID(),
              dayOfWeek,
              openTime: minuteToTime(6 * 60),
              closeTime: minuteToTime(22 * 60),
              slotDuration: 60,
            })),
          },
          pricingRules: {
            create: {
              id: randomUUID(),
              name: 'Base rate',
              startTime: minuteToTime(0),
              endTime: minuteToTime(24 * 60),
              pricePerHour: sample.pricePerHour,
            },
          },
        },
      });
      created += 1;
    }
    console.log(`Seeded ${created} sport field(s) for ${OWNER.email}.`);
  } finally {
    await close();
  }
}

function minuteToTime(minute: number) {
  const time = new Date(0);
  time.setUTCHours(Math.floor(minute / 60), minute % 60, 0, 0);
  return time;
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
