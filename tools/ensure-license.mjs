import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';

function arg(name, fallback = '') {
  const prefix = `--${name}=`;
  const hit = process.argv.find((value) => value.startsWith(prefix));
  if (hit) return hit.slice(prefix.length);
  return process.env[name.toUpperCase()] || fallback;
}

const slug = arg('slug', 'demo').trim().toLowerCase();

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

const prisma = new PrismaClient();

async function main() {
  const business = await prisma.business.findUnique({ where: { slug } });
  if (!business) {
    console.error(`Workspace not found: ${slug}`);
    process.exit(1);
  }

  const existing = await prisma.license.findFirst({
    where: { businessId: business.id },
    orderBy: { issuedAt: 'desc' },
  });
  if (existing) {
    console.log(
      JSON.stringify(
        { ok: true, alreadyPresent: true, licenseId: existing.id, slug },
        null,
        2,
      ),
    );
    return;
  }

  const license = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.business_id', ${business.id}, true)`;
    return tx.license.create({
      data: {
        id: randomUUID(),
        businessId: business.id,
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
        source: 'bootstrap-repair',
      },
    });
  });

  console.log(
    JSON.stringify({ ok: true, licenseId: license.id, slug }, null, 2),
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
