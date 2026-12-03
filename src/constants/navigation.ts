export const navigation = [
  { path: '/dashboard', label: 'Dashboard', testId: 'nav-dashboard' },
  { path: '/employees', label: 'Employees', testId: 'nav-employees' },
  { path: '/employees/add', label: 'Add Employee', testId: 'nav-add-employee' },
  { path: '/settings', label: 'Settings', testId: 'nav-settings' },
] as const;

export function resolveRoute(hash: string) {
  const path = hash.replace(/^#/, '') || '/dashboard';
  const item = navigation.find((entry) => entry.path === path);
  if (item) return { path, title: item.label, activePath: item.path, found: true };
  if (/^\/employees\/view(?:\/[^/]*)?$/.test(path) || /^\/employees\/edit\/EMP\d{4,}$/.test(path)) {
    return { path, title: path.startsWith('/employees/view/') ? 'View Employee' : 'Edit Employee',
      activePath: '/employees', found: true };
  }
  return { path, title: 'Page not found', activePath: null, found: false };
}

export type ApplicationRoute = ReturnType<typeof resolveRoute>;
