/**
 * Duyệt nhanh một tài khoản chủ sân khi phát triển, trong lúc chờ màn hình duyệt của mục 3.
 * Chạy: npm run owner:approve -- <email>
 */
import { createDevPrisma } from './dev-prisma';

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    console.error('Cách dùng: npm run owner:approve -- <email>');
    process.exit(1);
  }
  const { prisma, close } = createDevPrisma();
  try {
    const user = await prisma.user.findUnique({
      where: { email },
      include: { ownerApplications: { orderBy: { submittedAt: 'desc' }, take: 1 } },
    });
    const application = user?.ownerApplications[0];
    if (!user || !application) {
      console.error(`Không tìm thấy hồ sơ chủ sân cho ${email}`);
      process.exitCode = 1;
      return;
    }
    await prisma.ownerApplication.update({
      where: { id: application.id },
      data: { status: 'APPROVED', reviewReason: null, reviewedAt: new Date() },
    });
    console.log(`Đã duyệt chủ sân ${email}`);
  } finally {
    await close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
