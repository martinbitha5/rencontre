import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Photo } from '@/components/Photo';
import { colors } from '@/theme';
import type { Liker } from '@/types';

// Rouge des pastilles de nouveauté (likes, non lus) : un rouge franc,
// distinct du rose de marque, lisible d'un coup d'oeil.
export const ALERT_RED = '#d32f2f';

const AVATAR = 44;
const MAX_FACES = 3;

// « Merveille t'a liké », « Merveille et Nadège t'ont liké »,
// « Merveille et 3 autres personnes t'ont liké ». Le prénom seul : le nom
// affiché peut être long, la phrase doit tenir sur deux lignes.
export function likersSentence(likers: Liker[]): { lead: string; rest: string } {
  const first = (l: Liker) => l.display_name.trim().split(/\s+/)[0] || l.display_name;
  const n = likers.length;
  if (n === 1) return { lead: first(likers[0]), rest: ' t’a liké' };
  if (n === 2) return { lead: `${first(likers[0])} et ${first(likers[1])}`, rest: ' t’ont liké' };
  const others = n - 1;
  return { lead: first(likers[0]), rest: ` et ${others} autres personnes t’ont liké` };
}

// Ligne des likes reçus, en tête des Notifications. Elle ne doit pas passer
// pour un message : photos empilées des derniers likes (jusqu'à trois), une
// phrase avec les prénoms, et un chevron vers la page Likes d'Activité, où
// les profils sont visibles. Les photos restent nettes (jamais floutées chez
// Zola).
export function LikesTeaserRow({ likers, onPress }: { likers: Liker[]; onPress: () => void }) {
  const faces = likers.filter((l) => l.photos?.[0]?.path).slice(0, MAX_FACES);
  const { lead, rest } = likersSentence(likers);
  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${lead}${rest}. Voir les likes`}
    >
      <View style={[styles.faces, { width: AVATAR + Math.max(faces.length - 1, 0) * (AVATAR * 0.55) }]}>
        {faces.length ? (
          faces.map((l, i) => (
            <Photo
              key={l.user_id}
              path={l.photos[0].path}
              style={[styles.avatar, { left: i * AVATAR * 0.55, zIndex: MAX_FACES - i }]}
              contentFit="cover"
            />
          ))
        ) : (
          <View style={[styles.avatar, styles.fallback]}>
            <Ionicons name="heart" size={20} color={colors.accent} />
          </View>
        )}
      </View>
      <Text style={styles.text} numberOfLines={2}>
        <Text style={styles.lead}>{lead}</Text>
        {rest}
      </Text>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  faces: { height: AVATAR },
  avatar: {
    position: 'absolute',
    top: 0,
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    borderWidth: 2,
    borderColor: colors.background,
  },
  fallback: { backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, fontSize: 15, lineHeight: 21, color: colors.text },
  lead: { fontWeight: '700' },
});
