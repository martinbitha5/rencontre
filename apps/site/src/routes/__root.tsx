// Gabarit commun à toutes les pages : <html lang="fr">, la tête (titre,
// balises de partage, feuilles de style de la page) et le corps.
// Chaque page déclare sa propre tête dans head() : ce qui est commun à
// toutes les pages (encodage, viewport) est posé ici une fois.
import type { ReactNode } from 'react';
import { createRootRoute, HeadContent, Outlet, Scripts } from '@tanstack/react-router';

export const Route = createRootRoute({
  head: () => ({
    meta: [{ charSet: 'UTF-8' }, { name: 'viewport', content: 'width=device-width, initial-scale=1' }],
  }),
  shellComponent: Shell,
  component: Outlet,
});

function Shell({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
