import { createRouter } from '@tanstack/react-router';
import { routeTree } from './routeTree.gen';

export function getRouter() {
  return createRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: false,
    // Hostinger sert /faq et /faq.html (voir public/.htaccess) : le routeur
    // lit les deux comme la même page.
    rewrite: {
      input: ({ url }) => {
        if (/\/index\.html$/.test(url.pathname)) url.pathname = url.pathname.replace(/index\.html$/, '');
        else if (url.pathname.endsWith('.html')) url.pathname = url.pathname.slice(0, -5);
        return url;
      },
    },
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
