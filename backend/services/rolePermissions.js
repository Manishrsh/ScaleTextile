const { prisma } = require('../db');

async function grantAllActivePermissions(roleId) {
  const permissions = await prisma.permissions.findMany({
    where: { is_active: true },
    select: { id: true },
  });

  return prisma.$transaction(async (tx) => {
    await tx.role_permissions.deleteMany({ where: { role_id: roleId } });
    if (permissions.length) {
      await tx.role_permissions.createMany({
        data: permissions.map(({ id }) => ({ role_id: roleId, permission_id: id })),
        skipDuplicates: true,
      });
    }
    return tx.roles.update({
      where: { id: roleId },
      data: { permissions: { menus: [], apis: [] } },
    });
  });
}

module.exports = { grantAllActivePermissions };
