import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { HeaderBackButton, VerifiedBadge } from '@/components/ui';
import { TEAM_AVATAR, TEAM_NAME } from '@/config/team';
import { useRouter } from '@/hooks/useRouter';
import { getTeamMessages, markTeamMessagesRead, type TeamMessage } from '@/services/api';
import { colors, isDark, radius, spacing } from '@/theme';
import { cacheGet, cacheSet } from '@/utils/cache';

// Conversation « Équipe Zola » (migration 092). L'équipe écrit depuis le
// backoffice, à une personne ou à tout le monde ; ici on lit seulement. Pour
// écrire à l'équipe, le lien du bas ouvre « Signaler un problème ».

const CACHE_KEY = 'team-messages';

function formatDay(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

export default function Team() {
  const router = useRouter();
  const [messages, setMessages] = useState<TeamMessage[] | null>(null);
  const listRef = useRef<FlatList<TeamMessage>>(null);

  // Affichage immédiat depuis le cache, le réseau corrige ensuite.
  useEffect(() => {
    cacheGet<TeamMessage[]>(CACHE_KEY).then((cached) => {
      if (cached) setMessages((prev) => prev ?? cached);
    });
  }, []);

  const load = useCallback(() => {
    getTeamMessages()
      .then((list) => {
        setMessages(list);
        cacheSet(CACHE_KEY, list);
      })
      .catch(() => setMessages((prev) => prev ?? []));
    markTeamMessagesRead().catch(() => {});
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Liste inversée : elle s'ouvre sur le message le plus récent.
  const data = messages ? [...messages].reverse() : [];

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
      <View style={styles.header}>
        <HeaderBackButton />
        <Image source={TEAM_AVATAR} style={styles.headerAvatar} contentFit="cover" />
        <View style={{ flex: 1 }}>
          <View style={styles.nameRow}>
            <Text style={styles.headerName} numberOfLines={1}>
              {TEAM_NAME}
            </Text>
            <VerifiedBadge size={15} />
          </View>
          <Text style={styles.headerSub}>Compte officiel</Text>
        </View>
      </View>

      {messages === null ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          inverted
          data={data}
          keyExtractor={(m) => String(m.id)}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <Text style={styles.empty}>Aucun message de l’équipe pour le moment.</Text>
          }
          renderItem={({ item, index }) => {
            // Liste inversée : le message précédent dans le temps est à index + 1.
            const prev = data[index + 1];
            const newDay =
              !prev || new Date(prev.created_at).toDateString() !== new Date(item.created_at).toDateString();
            return (
              <View>
                {newDay && <Text style={styles.day}>{formatDay(item.created_at)}</Text>}
                <View style={styles.msgLine}>
                  <Image source={TEAM_AVATAR} style={styles.msgAvatar} contentFit="cover" />
                  <View style={styles.bubble}>
                    <Text style={styles.bubbleText} selectable>
                      {item.body}
                    </Text>
                    <Text style={styles.time}>{formatTime(item.created_at)}</Text>
                  </View>
                </View>
              </View>
            );
          }}
        />
      )}

      {/* Pas de réponse ici : la conversation est en lecture seule. */}
      <View style={styles.footer}>
        <Ionicons name="lock-closed-outline" size={16} color={colors.textMuted} />
        <Text style={styles.footerText}>
          Tu ne peux pas répondre ici. Pour écrire à l’équipe,{' '}
          <Text style={styles.footerLink} onPress={() => router.push('/feedback')}>
            signale un problème
          </Text>
          .
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  headerAvatar: { width: 40, height: 40, borderRadius: 20 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  headerName: { fontSize: 17, fontWeight: '700', color: colors.text, flexShrink: 1 },
  headerSub: { fontSize: 12, color: colors.textMuted, marginTop: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: spacing.md, gap: spacing.sm },
  empty: { textAlign: 'center', color: colors.textMuted, marginTop: spacing.xl },
  day: {
    alignSelf: 'center',
    fontSize: 12,
    color: colors.textMuted,
    marginVertical: spacing.sm,
  },
  msgLine: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, maxWidth: '88%' },
  msgAvatar: { width: 28, height: 28, borderRadius: 14 },
  bubble: {
    flexShrink: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.lg,
    borderBottomLeftRadius: 6,
    backgroundColor: isDark ? 'rgba(255, 225, 234, 0.12)' : '#f0f1f4',
  },
  bubbleText: { fontSize: 16, lineHeight: 22, color: colors.text },
  time: { fontSize: 11, color: colors.textMuted, marginTop: 4, alignSelf: 'flex-end' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
  },
  footerText: { flex: 1, fontSize: 13, color: colors.textMuted, lineHeight: 18 },
  footerLink: { color: colors.accent, fontWeight: '700' },
});
