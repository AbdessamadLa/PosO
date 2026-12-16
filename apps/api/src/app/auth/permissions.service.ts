import { Injectable } from '@nestjs/common';
import { withTenantTransaction } from '../tenant-transaction';
import { PrismaService } from '../prisma.service';

@Injectable()
export class PermissionsService {
  constructor(private readonly prisma: PrismaService) {}

  async listUserPermissions(
    businessId: string,
    userId: string,
  ): Promise<string[]> {
    return withTenantTransaction(this.prisma, { businessId }, async (tx) => {
      const rows = await tx.rolePermission.findMany({
        where: {
          businessId,
          role: {
            userRoles: {
              some: { businessId, userId },
            },
          },
        },
        select: { permissionKey: true },
        distinct: ['permissionKey'],
        orderBy: { permissionKey: 'asc' },
      });

      return rows.map((row) => row.permissionKey);
    });
  }

  async hasAllPermissions(
    businessId: string,
    userId: string,
    required: string[],
  ): Promise<boolean> {
    if (required.length === 0) {
      return true;
    }

    const granted = await this.listUserPermissions(businessId, userId);
    const grantedSet = new Set(granted);
    return required.every((key) => grantedSet.has(key));
  }
}
