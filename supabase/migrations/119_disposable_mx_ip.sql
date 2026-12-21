-- 119 — Signature des boîtes jetables par adresse IP du serveur de mail
-- (21/12/2026), complète 117.
--
-- acebote.com reçoit son courrier sur mail.acebote.com : un autre domaine du
-- même service aurait un serveur au nom différent (mail.autre-domaine.com),
-- mais tournerait sur la même machine. auth-email-code ajoute donc aux MX
-- relevés les adresses IP de ces serveurs, sous la forme 'ip:1.2.3.4'. Une IP
-- partagée avec un domaine bloqué par la modération suffit à bloquer.
-- Exception : un domaine dont un MX appartient à un grand fournisseur
-- (Google, Microsoft…) n'est jamais comparé par IP, ses IP sont celles de
-- millions d'autres domaines.

create or replace function public.email_domain_blocked(p_domain text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  d text := public.email_domain_normalize(p_domain);
begin
  if d is null or position('.' in d) = 0 or public.email_domain_is_major(d) then
    return false;
  end if;

  if exists (select 1 from public.blocked_email_domains b
             where b.domain = any (public.email_domain_suffixes(d))) then
    return true;
  end if;

  return exists (
    select 1
    from public.email_domain_mx m, unnest(m.mx) as h
    where m.domain = d
      and not public.mx_is_shared_provider(h)
      and not (h like 'ip:%' and exists (select 1 from unnest(m.mx) as h2
                                         where public.mx_is_shared_provider(h2)))
      and (
        exists (select 1
                from public.blocked_email_domains b
                join public.email_domain_mx bm on bm.domain = b.domain
                where b.source in ('admin', 'mx') and b.domain <> d and h = any (bm.mx))
        or (h not like 'ip:%' and exists (select 1 from public.blocked_email_domains b
                                          where b.domain = any (public.email_domain_suffixes(h))))
      )
  );
end;
$$;

revoke execute on function public.email_domain_blocked(text) from public, anon, authenticated;
