const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function main() {
  const counts = {
    AuditLog: await prisma.auditLog.count(),
    SystemLog: await prisma.systemLog.count(),
    ErrorCatalog: await prisma.errorCatalog.count(),
    Permission: await prisma.permission.count(),
    RolePermission: await prisma.rolePermission.count(),
  };
  console.log(JSON.stringify(counts, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
