import { buildMenuTree, getCurrentMenuName, isRouteAllowed } from './navigation';

describe('database-driven navigation', () => {
  const fallback = () => null;
  const icon = () => null;
  const records = [
    { id: 1, code: 'menu:analytics', name: 'Analytics', route: '/analytics', icon_key: 'ChartBar', parent_id: null },
    { id: 2, code: 'menu:production', name: 'Production Analytics', route: '/analytics/production', icon_key: 'UnknownIcon', parent_id: 1 },
    { id: 3, code: 'menu:dashboard', name: 'Dashboard', route: '/dashboard', icon_key: 'House', parent_id: null },
  ];

  test('builds nested menus and falls back safely for unknown icons', () => {
    const tree = buildMenuTree(records, { ChartBar: icon, House: icon }, fallback);
    expect(tree).toHaveLength(2);
    expect(tree[0].submenus.map(({ name }) => name)).toEqual(['Production Analytics']);
    expect(tree[0].icon).toBe(icon);
    expect(tree[0].submenus[0].icon).toBe(fallback);
  });

  test('matches routes for direct-route authorization and normalizes trailing slashes', () => {
    expect(isRouteAllowed(records, '/analytics/production')).toBe(true);
    expect(isRouteAllowed(records, '/analytics/production/')).toBe(true);
    expect(isRouteAllowed(records, '/analytics/production/detail')).toBe(true);
    expect(isRouteAllowed(records, '/settings/users')).toBe(false);
    expect(getCurrentMenuName(records, '/dashboard')).toBe('Dashboard');
    expect(getCurrentMenuName(records, '/not-in-catalog')).toBe('Dashboard');
  });

  test('deduplicates identical menu entries and selects the deepest active route', () => {
    const duplicated = [...records, { ...records[0], id: 4, code: 'menu:analytics_duplicate' }];
    expect(buildMenuTree(duplicated)).toHaveLength(2);
    expect(getCurrentMenuName(records, '/analytics/production/detail')).toBe('Production Analytics');
  });
});
