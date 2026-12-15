function normalizePath(pathname = '/') {
  const path = String(pathname).split('?')[0].split('#')[0].replace(/\/+$/, '');
  return path || '/';
}

function uniqueMenus(records) {
  const seen = new Set();
  return (Array.isArray(records) ? records : []).filter((menu) => {
    const identity = menu.route
      ? `${menu.parent_id ? 'child' : 'root'}:${normalizePath(menu.route)}`
      : `${menu.parent_id ?? 'root'}:${menu.code || menu.name?.trim().toLowerCase()}`;
    if (seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
}

export function buildMenuTree(records, iconRegistry = {}, fallbackIcon = null) {
  const menus = uniqueMenus(records);
  return menus
    .filter((menu) => !menu.parent_id)
    .map((menu) => ({
      ...menu,
      icon: iconRegistry[menu.icon_key] || fallbackIcon,
      submenus: menus
        .filter((child) => child.parent_id === menu.id)
        .map((child) => ({ ...child, icon: iconRegistry[child.icon_key] || fallbackIcon })),
    }));
}

export function getCurrentMenuRecord(records, pathname) {
  const path = normalizePath(pathname);
  return uniqueMenus(records)
    .filter((menu) => menu.route)
    .map((menu) => ({ menu, route: normalizePath(menu.route) }))
    .filter(({ route }) => path === route || (route !== '/' && path.startsWith(`${route}/`)))
    .sort((a, b) => b.route.length - a.route.length)[0]?.menu || null;
}

export function isRouteAllowed(menus, pathname) {
  const path = normalizePath(pathname);
  return uniqueMenus(menus).some((menu) => {
    if (!menu.route) return false;
    const route = normalizePath(menu.route);
    return path === route || (route !== '/' && path.startsWith(`${route}/`));
  });
}

export function getCurrentMenuName(menus, pathname) {
  return getCurrentMenuRecord(menus, pathname)?.name || 'Dashboard';
}
