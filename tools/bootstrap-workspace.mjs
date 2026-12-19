import { PrismaClient } from '@prisma/client';
import { hash } from '@node-rs/argon2';
import { randomUUID } from 'node:crypto';

function arg(name, fallback = '') {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  if (hit) return hit.slice(prefix.length);
  return process.env[name.toUpperCase()] || fallback;
}

const slug = arg('slug', 'demo').trim().toLowerCase();
const name = arg('name', 'Demo Business');
const email = arg('email', 'owner@demo.local').trim().toLowerCase();
const password = arg('password', 'ChangeMe123!');
const displayName = arg('display-name', 'Owner');
const permissions = [
  'orders.read',
  'orders.create',
  'orders.refund',
  'products.read',
  'products.manage',
  'inventory.read',
  'inventory.manage',
  'users.manage',
  'settings.manage',
];

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

const prisma = new PrismaClient();

async function main() {
  const existing = await prisma.$queryRaw`
    SELECT business_id, slug, name, status FROM auth_resolve_workspace(${slug})
  `;
  if (existing.length > 0) {
    console.error(`Workspace slug already exists: ${slug}`);
    process.exit(1);
  }

  const businessId = randomUUID();
  const branchId = randomUUID();
  const userId = randomUUID();
  const roleId = randomUUID();
  const userRoleId = randomUUID();
  const passwordHash = await hash(password, {
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  for (const key of permissions) {
    await prisma.permission.upsert({
      where: { key },
      update: {},
      create: { key, description: key.replaceAll('.', ' ') },
    });
  }

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.business_id', ${businessId}, true)`;

    await tx.business.create({
      data: {
        id: businessId,
        slug,
        name,
        legalName: name,
        countryCode: 'MA',
        currencyCode: 'MAD',
        timezone: 'Africa/Casablanca',
        locale: 'fr',
        status: 'active',
      },
    });

    await tx.branch.create({
      data: {
        id: branchId,
        businessId,
        name: 'Main Branch',
        code: 'MAIN',
        timezone: 'Africa/Casablanca',
        status: 'active',
      },
    });

    await tx.user.create({
      data: {
        id: userId,
        businessId,
        emailNormalized: email,
        displayName,
        passwordHash,
        status: 'active',
      },
    });

    await tx.role.create({
      data: {
        id: roleId,
        businessId,
        code: 'owner',
        name: 'Owner',
        isSystem: true,
      },
    });

    await tx.userRole.create({
      data: {
        id: userRoleId,
        businessId,
        userId,
        roleId,
      },
    });

    for (const key of permissions) {
      await tx.rolePermission.create({
        data: {
          id: randomUUID(),
          businessId,
          roleId,
          permissionKey: key,
        },
      });
    }

    await tx.userBranchAccess.create({
      data: {
        id: randomUUID(),
        businessId,
        userId,
        branchId,
      },
    });

    await tx.license.create({
      data: {
        id: randomUUID(),
        businessId,
        editionCode: 'coffee-shop',
        licenseType: 'local_lifetime',
        status: 'active',
        validFrom: new Date(),
        graceDays: 0,
        maxBranches: 1,
        maxDevices: 1,
        maxUsers: 10,
        maxStations: 4,
        maxRegisters: 1,
        purchasedModules: [],
        tokenJti: randomUUID(),
        tokenKid: 'local-bootstrap',
        issuedAt: new Date(),
        activatedAt: new Date(),
        source: 'bootstrap',
      },
    });
  });

  console.log(
    JSON.stringify(
      { ok: true, businessId, slug, email, branchId, userId },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
