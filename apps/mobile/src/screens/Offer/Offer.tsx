import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderBackButton, VerifiedBadge } from '@/components/ui';
import { TEAM_AVATAR, TEAM_NAME } from '@/config/team';
import { useRouter } from '@/hooks/useRouter';
import { getTeamMessages, markTeamMessagesRead, type TeamMessage } from '@/services/api';
import { colors, radius, spacing } from '@/theme';
import { cacheGet } from '@/utils/cache';

// Écran dédié à une offre de l'équipe Zola (migration 100) : image, titre,
// texte, date de fin, et le bouton d'action choisi au backoffice. Le serveur
// ne renvoie que les offres encore visibles : une offre finie ou retirée
// affiche « Cette offre n'est plus disponible ».

const CACHE_KEY = 'team-messages';

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function Offer() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const offerId = Number(id);
  // undefined : en cours ; null : introuvable ou terminée.
  const [offer, setOffer] = useState<TeamMessage | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    // Affichage immédiat depuis la conversation déjà chargée.
    cacheGet<TeamMessage[]>(CACHE_KEY).then((cached) => {
      const hit = cached?.find((m) => m.id === offerId);
      if (live && hit) setOffer((prev) => prev ?? hit);
    });
    getTeamMessages()
      .then((list) => {
        if (live) setOffer(list.find((m) => m.id === offerId) ?? null);
      })
      .catch(() => {
        if (live) setOffer((prev) => prev ?? null);
      });
    // Ouverte depuis une notification : le message compte comme lu.
    markTeamMessagesRead().catch(() => {});
    return () => {
      live = false;
    };
  }, [offerId]);

  const act = useCallback(() => {
    const url = offer?.cta_url;
    if (!url) return;
    if (url.startsWith('/')) router.push(url as never);
    else if (url.startsWith('https://')) WebBrowser.openBrowserAsync(url).catch(() => {});
  }, [offer, router]);

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
      <View style={styles.header}>
        <HeaderBackButton />
        <Image source={TEAM_AVATAR} style={styles.headerAvatar} contentFit="cover" />
        <View style={styles.nameRow}>
          <Text style={styles.headerName} numberOfLines={1}>
            {TEAM_NAME}
          </Text>
          <VerifiedBadge size={15} />
        </View>
      </View>

      {offer === undefined ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : offer === null ? (
        <View style={styles.center}>
          <Ionicons name="pricetag-outline" size={40} color={colors.textMuted} />
          <Text style={styles.goneTitle}>Cette offre n’est plus disponible</Text>
          <Text style={styles.goneText}>Elle est terminée ou a été retirée par l’équipe Zola.</Text>
        </View>
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.content}>
            {offer.offer_image_url ? (
              <Image
                source={{ uri: offer.offer_image_url }}
                style={styles.image}
                contentFit="cover"
                transition={150}
                accessibilityIgnoresInvertColors
              />
            ) : null}
            <Text style={styles.title}>{offer.offer_title ?? 'Offre de l’équipe Zola'}</Text>
            {offer.expires_at ? (
              <View style={styles.untilRow}>
                <Ionicons name="time-outline" size={16} color={colors.accent} />
                <Text style={styles.until}>{`Valable jusqu’au ${formatDay(offer.expires_at)}`}</Text>
              </View>
            ) : null}
            <Text style={styles.body} selectable>
              {offer.body}
            </Text>
          </ScrollView>

          {offer.cta_label && offer.cta_url ? (
            <View style={styles.footer}>
              <Pressable
                style={({ pressed }) => [styles.cta, pressed && { opacity: 0.85 }]}
                onPress={act}
                accessibilityRole="button"
                accessibilityLabel={offer.cta_label}
              >
                <Text style={styles.ctaText} numberOfLines={1}>
                  {offer.cta_label}
                </Text>
                <Ionicons
                  name={offer.cta_url.startsWith('/') ? 'arrow-forward' : 'open-outline'}
                  size={18}
                  color={colors.textOnPrimary}
                />
              </Pressable>
            </View>
          ) : null}
        </>
      )}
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
  headerAvatar: { width: 32, height: 32, borderRadius: 16 },
  nameRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  headerName: { fontSize: 16, fontWeight: '700', color: colors.text, flexShrink: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.sm },
  goneTitle: { fontSize: 18, fontWeight: '700', color: colors.text, textAlign: 'center' },
  goneText: { fontSize: 15, color: colors.textMuted, textAlign: 'center', lineHeight: 21 },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  image: {
    width: '100%',
    aspectRatio: 16 / 10,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    marginBottom: spacing.md,
  },
  title: { fontSize: 24, fontWeight: '800', color: colors.text, lineHeight: 30 },
  untilRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.sm },
  until: { fontSize: 14, fontWeight: '600', color: colors.accent },
  body: { fontSize: 16, lineHeight: 24, color: colors.text, marginTop: spacing.md },
  footer: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
  },
  ctaText: { fontSize: 17, fontWeight: '700', color: colors.textOnPrimary, flexShrink: 1 },
});
