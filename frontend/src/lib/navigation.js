export function buildMenuTree(records, iconRegistry = {}, fallbackIcon = null) {
  const menus = Array.isArray(records) ? records : [];
  return menus
    .filter((menu) => !menu.parent_id)
    .map((menu) => ({
      ...menu,
      icon: iconRegistry[menu.icon_key] || fallbackIcon,
      submenus: menus.filter((child) => child.parent_id === menu.id).map((child) => ({
        ...child,
        icon: iconRegistry[child.icon_key] || fallbackIcon,
      })), 
    }));
}

export function isRouteAllowed(menus, pathname) {
  return (Array.isArray(menus) ? menus : []).some((menu) => menu.route === pathname);
}

export function getCurrentMenuName(menus, pathname) {
  return (Array.isArray(menus) ? menus : []).find((menu) => menu.route === pathname)?.name || 'Dashboard';
}
