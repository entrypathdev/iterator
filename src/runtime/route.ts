/**
 * Where a step lives, and how to get there. Routes are paths ("/orders") for
 * history routers and server-rendered apps, or "#/orders" for hash routers.
 * Only the path is compared; a query string in the route is where navigation
 * lands, not a condition.
 */
const trim = (p: string) => (p.length > 1 ? p.replace(/\/+$/, '') : p) || '/';

export interface Here { pathname: string; hash: string }

/** The current path in the same terms as the route: hash path or pathname. */
export function currentPath(route: string | undefined, here: Here = location): string {
  if (route?.startsWith('#')) return trim(here.hash.replace(/^#/, '').split('?')[0] || '/');
  return trim(here.pathname);
}

export function routePath(route: string): string {
  return trim(route.replace(/^#/, '').split(/[?#]/)[0] || '/');
}

export function onRoute(route: string | undefined, here: Here = location): boolean {
  return !route || currentPath(route, here) === routePath(route);
}

export interface NavigateDetail { route: string; step: string }

/**
 * Ask the app to go to a step's route. The app can handle `iterator:navigate`
 * on window (call preventDefault and push the route through its own router);
 * otherwise this sets the hash or loads the page.
 */
export function navigate(route: string, step: string): void {
  if (onRoute(route)) return;
  const event = new CustomEvent<NavigateDetail>('iterator:navigate', { detail: { route, step }, cancelable: true });
  if (!window.dispatchEvent(event)) return;
  if (route.startsWith('#')) location.hash = route;
  else location.assign(new URL(route, location.href).href);
}
