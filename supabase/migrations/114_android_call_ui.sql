-- 114 — Appel entrant Android « comme un vrai appel » (17/12/2026)
--
-- Avant : l'appel entrant arrivait comme une simple notification en haut de
-- l'écran, sur le canal « default », sans sonnerie qui dure. On ne savait pas
-- qu'on nous appelait.
--
-- Maintenant, sur les téléphones Android dont l'app sait afficher un appel
-- (module natif zola-call, à partir du build 20), le serveur envoie un
-- message de données silencieux. L'app réveillée en arrière-plan affiche
-- elle-même l'appel : canal « Appels » avec la sonnerie du téléphone en
-- boucle, plein écran sur l'écran verrouillé, boutons Répondre / Refuser.
-- Les anciens builds gardent la notification d'avant.
--
-- 1. push_tokens.android_calls : posé à vrai par l'app quand elle sait
--    afficher l'appel. send-push choisit le format d'après lui.
-- 2. call_secrets : un jeton de refus par appel, envoyé seulement à l'appelé
--    dans le message de données. Le bouton Refuser de la notification
--    l'utilise sans ouvrir l'app (aucune session n'est disponible à ce
--    moment-là), via decline_call_with_token().
-- 3. Quand l'appelant raccroche pendant que ça sonne, send-push envoie
--    call_cancel en même temps que l'appel manqué : la sonnerie s'arrête.

alter table public.push_tokens
  add column if not exists android_calls boolean not null default false;

create table if not exists public.call_secrets (
  call_id       uuid primary key references public.calls(id) on delete cascade,
  decline_token text not null,
  created_at    timestamptz not null default now()
);

alter table public.call_secrets enable row level security;
revoke all on public.call_secrets from public, anon, authenticated;

-- Le jeton naît avec l'appel. Deux UUID v4 aléatoires : 244 bits de hasard,
-- impossible à deviner.
create or replace function public.calls_create_secret()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.call_secrets (call_id, decline_token)
  values (
    new.id,
    replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
  )
  on conflict (call_id) do nothing;
  return new;
end $$;

revoke all on function public.calls_create_secret() from public, anon, authenticated;

drop trigger if exists calls_create_secret on public.calls;
create trigger calls_create_secret
  after insert on public.calls
  for each row execute function public.calls_create_secret();

-- Refus depuis la notification. Le jeton tient lieu de session : il n'a été
-- envoyé qu'aux téléphones de l'appelé. Il ne sert qu'à refuser cet appel,
-- et seulement tant qu'il sonne.
create or replace function public.decline_call_with_token(p_call_id uuid, p_token text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_call  public.calls;
  v_token text;
begin
  if p_call_id is null or p_token is null or length(p_token) < 32 then
    return 'not_allowed';
  end if;

  select decline_token into v_token from public.call_secrets where call_id = p_call_id;
  if v_token is null or v_token <> p_token then
    return 'not_allowed';
  end if;

  select * into v_call from public.calls where id = p_call_id for update;
  if v_call.id is null then return 'not_allowed'; end if;
  if v_call.status <> 'ringing' then return 'expired'; end if;

  perform public.finish_call(p_call_id, 'declined', v_call.callee_id);
  return 'declined';
end $$;

revoke all on function public.decline_call_with_token(uuid, text) from public;
grant execute on function public.decline_call_with_token(uuid, text) to anon, authenticated;
