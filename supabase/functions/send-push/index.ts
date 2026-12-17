// Edge Function « send-push » — notifications push Expo.
// Appelée uniquement par les triggers Postgres (via pg_net) avec un secret
// partagé dans l'en-tête x-push-secret ; jamais par les clients.
// Cas gérés : message dans une conversation, invitation DM (premier message
// d'un match pending), match mutuel (voir migration push_notifications_v2),
// les deux avis de fin d'Incognito (trigger profiles_incognito_expiry,
// migration 055), la photo retirée par la modération (migration 063) et la
// décision de vérification du profil (migration 067) et les notifications
// du centre de notifications de l'app (type notice, migration 068), les
// appels entrants et manqués (incoming_call, call_missed, migration 110 ;
// appel Android natif et call_cancel, migration 114),
// les relances de Zola (nudge, migration 113), envoyées par lots.
import { createClient } from 'npm:@supabase/supabase-js@2';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_BATCH = 100; // taille de lot recommandée par l'API Expo Push

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
);

// Secret partagé avec la base (en-tête x-push-secret). Il ne vit que dans le
// coffre Supabase (Vault, clé push_secret), lu par push_config() réservée au
// service_role (migration 096). Jamais écrit dans le code : le dépôt est
// public. Gardé une minute en mémoire pour ne pas relire le coffre à chaque
// notification.
const SECRET_TTL_MS = 60_000;
let secretCache: { value: string; at: number } | null = null;

async function pushSecret(): Promise<string | null> {
  if (secretCache && Date.now() - secretCache.at < SECRET_TTL_MS) return secretCache.value;
  const { data, error } = await supabase.rpc('push_config');
  if (error || typeof data !== 'string' || data.length < 32) return null;
  secretCache = { value: data, at: Date.now() };
  return data;
}

// Comparaison à temps constant : la durée ne révèle rien du secret.
function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

interface PushMessage {
  to: string;
  title?: string;
  body?: string;
  sound?: 'default';
  priority: 'high';
  channelId?: 'default';
  data: Record<string, string>;
  // Durée de vie côté Expo/APNs/FCM, en secondes : une sonnerie d'appel qui
  // arriverait après la fin de l'appel n'a plus de sens.
  ttl?: number;
}

function push(
  to: string,
  title: string,
  body: string,
  data: Record<string, string>,
): PushMessage {
  return { to, title, body, sound: 'default', priority: 'high', channelId: 'default', data };
}

// Message de données sans titre ni texte : Android le remet à l'app sans rien
// afficher, l'app réveillée affiche elle-même l'appel (migration 114).
function dataOnly(to: string, data: Record<string, string>, ttl: number): PushMessage {
  return { to, priority: 'high', data, ttl };
}

// Jetons de l'appelé, séparés selon que l'app sait afficher un appel Android
// (android_calls, build 20 et suivants) ou non.
async function callTokensFor(userId: string): Promise<{ native: string[]; legacy: string[] }> {
  const { data } = await supabase
    .from('push_tokens')
    .select('token, android_calls')
    .eq('user_id', userId);
  const rows = (data ?? []) as { token: string; android_calls: boolean | null }[];
  return {
    native: rows.filter((r) => r.android_calls).map((r) => r.token),
    legacy: rows.filter((r) => !r.android_calls).map((r) => r.token),
  };
}

async function declineToken(callId: string): Promise<string> {
  const { data } = await supabase
    .from('call_secrets')
    .select('decline_token')
    .eq('call_id', callId)
    .maybeSingle();
  return data?.decline_token ?? '';
}

async function tokensFor(userId: string): Promise<string[]> {
  const { data } = await supabase.from('push_tokens').select('token').eq('user_id', userId);
  return (data ?? []).map((r: { token: string }) => r.token);
}

async function displayName(userId: string): Promise<string> {
  const { data } = await supabase
    .from('profiles')
    .select('display_name')
    .eq('user_id', userId)
    .maybeSingle();
  return data?.display_name ?? 'Quelqu’un';
}

async function firstPhoto(userId: string): Promise<string> {
  const { data } = await supabase
    .from('photos')
    .select('storage_path')
    .eq('user_id', userId)
    .order('position')
    .limit(1)
    .maybeSingle();
  return data?.storage_path ?? '';
}

// Lien d'ouverture d'une conversation, avec le nom, la photo et l'identifiant
// de l'autre personne (02/12/2026) : l'écran s'affiche complet dès l'ouverture
// depuis la notification, sans attendre de retrouver qui est en face.
function chatUrl(matchId: string, otherId: string, name: string, photo: string): string {
  const q = new URLSearchParams({ otherUserId: otherId, name, photoPath: photo });
  return `/chat/${matchId}?${q.toString()}`;
}

/** Envoie par lots et purge les tokens expirés (DeviceNotRegistered). */
async function sendAll(messages: PushMessage[]): Promise<void> {
  if (!messages.length) return;
  const dead: string[] = [];
  for (let i = 0; i < messages.length; i += EXPO_BATCH) {
    const chunk = messages.slice(i, i + EXPO_BATCH);
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(chunk),
      });
      if (!res.ok) continue;
      const json = await res.json().catch(() => null);
      const tickets: { status: string; details?: { error?: string } }[] = json?.data ?? [];
      tickets.forEach((t, j) => {
        if (t.status === 'error' && t.details?.error === 'DeviceNotRegistered') {
          dead.push(chunk[j].to);
        }
      });
    } catch {
      // lot en échec : on continue avec les suivants
    }
  }
  if (dead.length) {
    await supabase.from('push_tokens').delete().in('token', dead);
  }
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response('method not allowed', { status: 405 });
  }
  const expected = await pushSecret();
  const given = req.headers.get('x-push-secret') ?? '';
  if (!expected || !sameSecret(given, expected)) {
    return new Response('forbidden', { status: 403 });
  }

  let payload: Record<string, string>;
  try {
    payload = await req.json();
  } catch {
    return new Response('bad request', { status: 400 });
  }

  try {
    if (payload.type === 'message') {
      const { match_id, sender_id, kind, preview } = payload;
      const { data: match } = await supabase
        .from('matches')
        .select('user_a, user_b, status, initiated_by')
        .eq('id', match_id)
        .maybeSingle();
      if (!match) return new Response('ok');

      // Destinataire : l'autre membre du match, jamais l'expéditeur.
      const recipient = match.user_a === sender_id ? match.user_b : match.user_a;
      const [tokens, name, photo] = await Promise.all([
        tokensFor(recipient),
        displayName(sender_id),
        firstPhoto(sender_id),
      ]);
      if (!tokens.length) return new Response('ok');

      // Invitation DM : le match est encore pending et c'est l'initiateur qui
      // écrit. Le destinataire la retrouve dans l'onglet Activité.
      const isInvite = match.status === 'pending' && match.initiated_by === sender_id;
      if (isInvite) {
        await sendAll(
          tokens.map((to) =>
            push(to, 'Nouveau message', `${name} t'a écrit`, {
              type: 'dm_invite',
              match_id,
              url: '/(tabs)/likes',
            }),
          ),
        );
      } else {
        // Aperçu court seulement, jamais le contenu entier (tronqué côté SQL).
        const body =
          kind === 'audio'
            ? `${name} t'a envoyé une note vocale`
            : kind === 'image'
              ? `${name} t'a envoyé une photo`
              : kind === 'video'
                ? `${name} t'a envoyé une vidéo`
                : `${name} : ${preview || 'Nouveau message'}`;
        await sendAll(
          tokens.map((to) =>
            push(to, 'Nouveau message', body, {
              type: 'message',
              match_id,
              url: chatUrl(match_id, sender_id, name, photo),
            }),
          ),
        );
      }
    } else if (payload.type === 'match') {
      // Match actif dès la création (like mutuel) : on prévient les deux.
      const { match_id, user_a, user_b } = payload;
      const [tokensA, tokensB, nameA, nameB, photoA, photoB] = await Promise.all([
        tokensFor(user_a),
        tokensFor(user_b),
        displayName(user_a),
        displayName(user_b),
        firstPhoto(user_a),
        firstPhoto(user_b),
      ]);
      const make = (tokens: string[], otherId: string, otherName: string, otherPhoto: string) =>
        tokens.map((to) =>
          push(to, 'Nouveau match !', `Tu peux discuter avec ${otherName}`, {
            type: 'match',
            match_id,
            url: chatUrl(match_id, otherId, otherName, otherPhoto),
          }),
        );
      await sendAll([
        ...make(tokensA, user_b, nameB, photoB),
        ...make(tokensB, user_a, nameA, photoA),
      ]);
    } else if (payload.type === 'incoming_call' || payload.type === 'call_missed') {
      // Appels (migrations 110 et 114). La sonnerie vit 45 s, comme l'appel.
      //
      // Téléphones Android à jour (android_calls) : message de données
      // silencieux, l'app affiche l'appel avec la sonnerie du téléphone,
      // l'écran plein et Répondre / Refuser. À l'appel manqué, call_cancel
      // arrête cette sonnerie, puis la notification « manqué » habituelle.
      //
      // Les autres : la notification d'avant, dont le lien ouvre l'écran
      // d'appel (qui relit l'état et se ferme si l'appel est déjà terminé).
      // L'appel manqué ouvre la discussion.
      const { call_id, match_id, caller_id, callee_id, video } = payload;
      const incoming = payload.type === 'incoming_call';
      const [tokens, name, photo, secret] = await Promise.all([
        callTokensFor(callee_id),
        displayName(caller_id),
        firstPhoto(caller_id),
        incoming ? declineToken(call_id) : Promise.resolve(''),
      ]);
      if (!tokens.native.length && !tokens.legacy.length) return new Response('ok');
      const isVideo = String(video) === 'true';
      const kind = isVideo ? 'vidéo' : 'audio';
      const messages: PushMessage[] = [];
      if (incoming) {
        // Sans jeton de refus, l'app ne pourrait pas refuser depuis la
        // notification : on retombe sur l'ancienne notification.
        const native = secret ? tokens.native : [];
        const legacy = secret ? tokens.legacy : [...tokens.native, ...tokens.legacy];
        native.forEach((to) =>
          messages.push(
            dataOnly(
              to,
              {
                type: 'incoming_call',
                call_id,
                match_id,
                caller_name: name,
                caller_photo: photo,
                video: isVideo ? 'true' : 'false',
                decline_token: secret,
              },
              45,
            ),
          ),
        );
        legacy.forEach((to) =>
          messages.push({
            ...push(to, `Appel ${kind} de ${name}`, 'Touche pour répondre', {
              type: 'incoming_call',
              call_id,
              match_id,
              url: `/call/${call_id}`,
            }),
            ttl: 45,
          }),
        );
      } else {
        tokens.native.forEach((to) =>
          messages.push(dataOnly(to, { type: 'call_cancel', call_id }, 60)),
        );
        [...tokens.native, ...tokens.legacy].forEach((to) =>
          messages.push(
            push(to, `Appel ${kind} manqué`, `${name} a essayé de t'appeler`, {
              type: 'call_missed',
              call_id,
              match_id,
              url: chatUrl(match_id, caller_id, name, photo),
            }),
          ),
        );
      }
      await sendAll(messages);
    } else if (payload.type === 'incognito_ending') {
      // Trigger profiles_incognito_expiry (migration 055) : l'abonnement
      // Incognito se termine dans moins de 3 jours. Le lien ouvre le Profil,
      // où la carte Incognito affiche l'échéance et permet de prolonger.
      const { user_id, until } = payload;
      const tokens = await tokensFor(user_id);
      if (!tokens.length) return new Response('ok');
      const date = until
        ? new Date(until).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
        : null;
      const body = date
        ? `Tu redeviendras visible dans Rencontres le ${date}. Prolonge-le si tu veux rester discret.`
        : 'Tu redeviendras bientôt visible dans Rencontres. Prolonge-le si tu veux rester discret.';
      await sendAll(
        tokens.map((to) =>
          push(to, 'Ton mode Incognito se termine bientôt', body, {
            type: 'incognito_ending',
            url: '/(tabs)/profile',
          }),
        ),
      );
    } else if (payload.type === 'incognito_ended') {
      // Même trigger : l'échéance est passée, l'incognito vient d'être coupé.
      const { user_id } = payload;
      const tokens = await tokensFor(user_id);
      if (!tokens.length) return new Response('ok');
      await sendAll(
        tokens.map((to) =>
          push(
            to,
            'Ton mode Incognito est terminé',
            'Ton profil apparaît de nouveau dans Rencontres. Tu peux le réactiver depuis ton profil.',
            { type: 'incognito_ended', url: '/(tabs)/profile' },
          ),
        ),
      );
    } else if (payload.type === 'photo_removed') {
      // admin_delete_photo (migration 063) : la modération a retiré une photo.
      // Le lien ouvre Modifier le profil, qui affiche un bandeau au-dessus de
      // la grille. Le motif interne du backoffice n'est jamais envoyé.
      const { user_id, photos_left } = payload;
      const tokens = await tokensFor(user_id);
      if (!tokens.length) return new Response('ok');
      const body =
        photos_left === '0'
          ? "Elle ne respectait pas nos règles. Ton profil n'a plus de photo : ajoutes-en une pour rester visible."
          : 'Elle ne respectait pas nos règles. Touche ici pour en ajouter une nouvelle.';
      await sendAll(
        tokens.map((to) =>
          push(to, 'Une de tes photos a été retirée', body, {
            type: 'photo_removed',
            url: '/(tabs)/profile/edit?focus=photos',
          }),
        ),
      );
    } else if (payload.type === 'verification_approved' || payload.type === 'verification_rejected') {
      // admin_review_verification et admin_set_verified (migration 067).
      // L'app ouverte relit le profil dès réception, sans attendre une
      // relance. Le motif d'un refus reste interne : la personne voit
      // seulement qu'elle peut réessayer.
      const { user_id } = payload;
      const tokens = await tokensFor(user_id);
      if (!tokens.length) return new Response('ok');
      const approved = payload.type === 'verification_approved';
      await sendAll(
        tokens.map((to) =>
          approved
            ? push(
                to,
                'Ton profil est vérifié',
                'Le badge bleu s’affiche maintenant sur ton profil.',
                { type: 'verification_approved', url: '/(tabs)/profile' },
              )
            : push(
                to,
                'Ta vérification n’a pas abouti',
                'La photo ne permettait pas de te reconnaître. Touche ici pour réessayer avec un nouveau geste.',
                { type: 'verification_rejected', url: '/verify-profile' },
              ),
        ),
      );
    } else if (payload.type === 'nudge') {
      // Relances quotidiennes (migration 113) : le texte et le lien sont
      // choisis côté SQL. items : JSON [{ user_id, variant, title, body, url }].
      let items: { user_id?: string; variant?: string; title?: string; body?: string; url?: string }[] = [];
      try {
        items = JSON.parse(payload.items ?? '[]');
      } catch {
        items = [];
      }
      const valid = items.filter((it) => it.user_id && it.title);
      if (!valid.length) return new Response('ok');
      const { data } = await supabase
        .from('push_tokens')
        .select('user_id, token')
        .in('user_id', valid.map((it) => it.user_id as string));
      const byUser = new Map<string, string[]>();
      for (const row of (data ?? []) as { user_id: string; token: string }[]) {
        byUser.set(row.user_id, [...(byUser.get(row.user_id) ?? []), row.token]);
      }
      const messages: PushMessage[] = [];
      for (const it of valid) {
        const url = typeof it.url === 'string' && it.url.startsWith('/') ? it.url : '/(tabs)';
        for (const to of byUser.get(it.user_id as string) ?? []) {
          messages.push(push(to, it.title as string, it.body ?? '', {
            type: 'nudge',
            variant: it.variant ?? '',
            url,
          }));
        }
      }
      await sendAll(messages);
    } else if (payload.type === 'notice') {
      // Centre de notifications (migration 068) : le texte est écrit côté
      // SQL, en même temps que la notification enregistrée dans l'app. data.type
      // porte le genre de notification, pour que l'app ouverte se resynchronise.
      const { user_id, notice_type, title, body, url } = payload;
      const tokens = await tokensFor(user_id);
      if (!tokens.length || !title) return new Response('ok');
      await sendAll(
        tokens.map((to) =>
          push(to, title, body ?? '', {
            type: notice_type ?? 'notice',
            url: url || '/notifications',
          }),
        ),
      );
    }
  } catch {
    // Ne jamais faire échouer la requête du trigger : les push sont best-effort.
  }

  return new Response(JSON.stringify({ ok: true }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
