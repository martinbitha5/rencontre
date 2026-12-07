import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from '@/hooks/useRouter';
import { Photo } from '@/components/Photo';
import { getMyMatches, searchMyMessages, type MessageHit } from '@/services/api';
import { colors, keyboardAppearance } from '@/theme';
import { cacheGet } from '@/utils/cache';
import { safeBack } from '@/utils/safeBack';
import { timeAgo, type Message, type MatchSummary } from '@/types';
import { styles } from './ChatSearch.styles';

// Recherche dans les discussions : un nom, ou un message particulier.
//
// Deux passes, pour qu'aucune frappe n'attende le réseau :
//   1. instantanée, en mémoire : noms des contacts, derniers messages et
//      historiques déjà en cache local (`messages:<match>`) ;
//   2. au repos de la frappe (250 ms), la base : tout l'historique texte de
//      mes conversations (RLS), fusionné sans doublon avec la passe 1.

type Result =
  | { kind: 'contact'; key: string; m: MatchSummary }
  | { kind: 'message'; key: string; m: MatchSummary; text: string; at: string; id: number };

const DEBOUNCE_MS = 250;

function norm(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// Extrait centré sur le mot trouvé, pour qu'il soit visible sur une ligne.
function snippet(text: string, q: string): string {
  const i = norm(text).indexOf(norm(q));
  if (i <= 24) return text;
  return '…' + text.slice(i - 20);
}

function Highlight({ text, q, style }: { text: string; q: string; style: object }) {
  const i = norm(text).indexOf(norm(q));
  if (!q || i < 0) {
    return (
      <Text style={style} numberOfLines={1}>
        {text}
      </Text>
    );
  }
  return (
    <Text style={style} numberOfLines={1}>
      {text.slice(0, i)}
      <Text style={styles.hl}>{text.slice(i, i + q.length)}</Text>
      {text.slice(i + q.length)}
    </Text>
  );
}

export default function ChatSearch() {
  const router = useRouter();
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [cachedMsgs, setCachedMsgs] = useState<Record<string, Message[]>>({});
  const [serverHits, setServerHits] = useState<{ q: string; hits: MessageHit[] }>({
    q: '',
    hits: [],
  });

  // Conversations depuis le cache (immédiat), puis le serveur. Les
  // historiques en cache local alimentent la recherche instantanée.
  useEffect(() => {
    let alive = true;
    const loadCachedMessages = async (list: MatchSummary[]) => {
      const entries = await Promise.all(
        list.map(async (m) => [m.match_id, (await cacheGet<Message[]>(`messages:${m.match_id}`)) ?? []] as const),
      );
      if (alive) setCachedMsgs(Object.fromEntries(entries));
    };
    cacheGet<MatchSummary[]>('matches').then((c) => {
      if (c && alive) {
        setMatches((p) => (p.length ? p : c));
        loadCachedMessages(c);
      }
    });
    getMyMatches()
      .then((all) => {
        if (!alive) return;
        const list = all.filter((m) => m.status !== 'pending');
        setMatches(list);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // Focus automatique : le clavier monte pendant la transition d'entrée.
  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, []);

  // Passe serveur, au repos de la frappe ; une réponse en retard (requête
  // plus ancienne) est ignorée grâce à la requête qu'elle porte.
  const latest = useRef('');
  useEffect(() => {
    const q = query.trim();
    latest.current = q;
    if (q.length < 2) return;
    const t = setTimeout(() => {
      searchMyMessages(q)
        .then((hits) => {
          if (latest.current === q) setServerHits({ q, hits });
        })
        .catch(() => {});
    }, DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [query]);

  const results = useMemo<Result[]>(() => {
    const q = query.trim();
    if (!q) return [];
    const nq = norm(q);
    const byId = new Map(matches.map((m) => [m.match_id, m]));
    const contacts: Result[] = matches
      .filter((m) => norm(m.display_name ?? '').includes(nq))
      .map((m) => ({ kind: 'contact', key: `c:${m.match_id}`, m }));
    const seen = new Set<number>();
    const msgs: Result[] = [];
    const push = (matchId: string, id: number, text: string, at: string) => {
      const m = byId.get(matchId);
      if (!m || seen.has(id) || !norm(text).includes(nq)) return;
      seen.add(id);
      msgs.push({ kind: 'message', key: `m:${id}`, m, text, at, id });
    };
    for (const [matchId, list] of Object.entries(cachedMsgs)) {
      for (const msg of list) {
        if (msg.kind === 'text' && !msg.deleted_at && msg.id > 0) {
          push(matchId, msg.id, msg.content, msg.created_at);
        }
      }
    }
    if (serverHits.q && nq.includes(norm(serverHits.q))) {
      for (const h of serverHits.hits) push(h.match_id, h.id, h.content, h.created_at);
    }
    msgs.sort((a, b) =>
      a.kind === 'message' && b.kind === 'message' ? (a.at < b.at ? 1 : -1) : 0,
    );
    return [...contacts, ...msgs];
  }, [query, matches, cachedMsgs, serverHits]);

  const open = useCallback(
    (m: MatchSummary) =>
      router.push({
        pathname: '/chat/[matchId]',
        params: {
          matchId: m.match_id,
          name: m.display_name,
          otherUserId: m.other_user_id,
          photoPath: m.photo_path ?? '',
        },
      }),
    [router],
  );

  const q = query.trim();
  const firstMessageIndex = results.findIndex((r) => r.kind === 'message');

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.bar}>
        <View style={styles.field}>
          <Ionicons name="search" size={20} color={colors.textMuted} />
          <TextInput
            ref={inputRef}
            value={query}
            onChangeText={setQuery}
            placeholder="Rechercher"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            keyboardAppearance={keyboardAppearance}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            clearButtonMode="while-editing"
          />
        </View>
        <Pressable
          onPress={() => safeBack(router)}
          hitSlop={10}
          style={({ pressed }) => pressed && { opacity: 0.5 }}
          accessibilityRole="button"
        >
          <Text style={styles.cancel}>Annuler</Text>
        </Pressable>
      </View>

      {!q ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyText}>
            Vous pouvez rechercher un nom ou un message particulier
          </Text>
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(r) => r.key}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={15}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Text style={styles.emptyText}>Aucun résultat pour « {q} »</Text>
            </View>
          }
          renderItem={({ item, index }) => (
            <>
              {index === 0 && item.kind === 'contact' && (
                <Text style={styles.section}>Contacts</Text>
              )}
              {index === firstMessageIndex && <Text style={styles.section}>Messages</Text>}
              <Pressable
                onPress={() => open(item.m)}
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
              >
                {item.m.photo_path ? (
                  <Photo path={item.m.photo_path} style={styles.avatar} contentFit="cover" />
                ) : (
                  <View style={[styles.avatar, styles.avatarFallback]}>
                    <Text style={styles.avatarLetter}>
                      {item.m.display_name?.[0]?.toUpperCase() ?? '?'}
                    </Text>
                  </View>
                )}
                <View style={styles.body}>
                  {item.kind === 'contact' ? (
                    <>
                      <Highlight text={item.m.display_name} q={q} style={styles.name} />
                      {!!item.m.last_message && (
                        <Text style={styles.preview} numberOfLines={1}>
                          {item.m.last_message}
                        </Text>
                      )}
                    </>
                  ) : (
                    <>
                      <View style={styles.nameLine}>
                        <Text style={styles.name} numberOfLines={1}>
                          {item.m.display_name}
                        </Text>
                        <Text style={styles.time}>{timeAgo(item.at)}</Text>
                      </View>
                      <Highlight text={snippet(item.text, q)} q={q} style={styles.preview} />
                    </>
                  )}
                </View>
              </Pressable>
            </>
          )}
        />
      )}
    </SafeAreaView>
  );
}
