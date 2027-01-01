// Site public et backoffice de Zola, construits par TanStack Start.
//
// Le résultat (dist/client/) est un site 100 % statique : chaque page est
// pré-rendue en HTML à la construction et déposée telle quelle sur
// Hostinger, comme avec Astro avant. Les noms de fichiers restent les mêmes
// (faq.html, blog.html, article/<slug>.html) : le .htaccess et tous les
// liens existants continuent de marcher.
import { defineConfig } from 'vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';
import { prerenderPages } from './src/lib/prerender-pages.ts';

export default defineConfig(async () => ({
  server: { port: 4173 },
  // Version des feuilles de style du backoffice (admin.css?v=...).
  // Année du pied de page dans le HTML pré-rendu (components/Copyright.tsx).
  define: { __BUILD_ID__: JSON.stringify(Date.now().toString(36)), __BUILD_YEAR__: new Date().getFullYear() },
  build: { chunkSizeWarningLimit: 800, assetsDir: 'assets' },
  plugins: [
    tanstackStart({
      prerender: {
        enabled: true,
        // /faq -> faq.html (et non faq/index.html), comme avant.
        autoSubfolderIndex: false,
        crawlLinks: false,
        failOnError: true,
      },
      pages: await prerenderPages(),
    }),
    viteReact(),
  ],
}));
