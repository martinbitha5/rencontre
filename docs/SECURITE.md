# Sécurité de Zola

État au 01/12/2026, sur le modèle du cahier de sécurité du projet bnpl.

## Fait

| Sujet | Ce qui est en place | Où |
| --- | --- | --- |
| Clé des notifications push | Elle était écrite en clair dans le code et les migrations 007 et 055, alors que le dépôt GitHub est **public**. Elle a été changée et ne vit plus que dans le coffre Supabase (Vault, `push_secret`). L'ancienne est refusée (403, vérifié). | migration 096, `supabase/functions/send-push` |
| Codes de connexion par e-mail | L'app ne demande plus le code à Supabase directement. La fonction `auth-email-code` l'envoie avec la date, le lieu, l'adresse IP et l'appareil de la demande. Limites : 1 code par minute et 5 par heure pour une adresse, 30 demandes par heure depuis une IP. Une fausse IP envoyée dans la requête est ignorée (vérifié). | migrations 096 et 097, `supabase/functions/auth-email-code`, `providers/auth.tsx` |
| Fonctions de déclencheur | Plus appelables par l'API, avec ou sans compte. | migration 096 |
| Médias des conversations | Noms de fichiers avec 128 bits aléatoires : on ne peut plus deviner l'adresse d'une photo, d'une vidéo ou d'une note vocale. Les anciens fichiers gardent leur nom. | `services/api.ts` |
| Mots de passe | 8 caractères minimum, lettres et chiffres obligatoires. Mot de passe actuel exigé et connexion récente pour le changer. | tableau de bord, Authentication > Sign In / Providers > Email |
| Codes et liens par e-mail | Valables 10 minutes au lieu d'une heure. | même écran |
| Base de données | Connexions directes chiffrées (SSL) obligatoires. | tableau de bord, Database > Settings |
| E-mails de Supabase | 10 modèles refaits (code, inscription, invitation, changement d'adresse, mot de passe, confirmation) et 4 alertes de sécurité activées (mot de passe changé, adresse changée, méthode de connexion ajoutée ou retirée). | `supabase/templates/build.py`, logo servi par `supabase/functions/brand-logo` |

Vérifié par l'audit Supabase : toutes les tables ont leurs règles d'accès, et chaque fonction `admin_*` vérifie le rôle d'administrateur.

## Reste à faire

- [ ] **Rendre le dépôt GitHub privé**, ou au minimum ne plus y mettre aucun secret. Tout ce qui y a été publié doit être considéré comme connu.
- [ ] **CAPTCHA Cloudflare Turnstile** sur la connexion et la demande de code (comme bnpl), si les rafales de demandes continuent.
- [ ] **Protection contre les mots de passe divulgués** : réservée à l'offre Pro de Supabase.
- [ ] La demande de code « Magic link » directe à Supabase reste possible pour un robot qui contournerait l'app. Ces e-mails-là n'ont pas l'IP. Le CAPTCHA réglera ce point.
- [ ] Double authentification sur les comptes de l'équipe (Supabase, GitHub, Hostinger, Brevo).
