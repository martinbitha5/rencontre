import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Photo } from '@/components/Photo';
import { colors } from '@/theme';

// Rouge des pastilles de nouveauté (likes, non lus) : un rouge franc,
// distinct du rose de marque, lisible d'un coup d'oeil.
export const ALERT_RED = '#d32f2f';

const AVATAR = 64;

// Ligne « Tu veux voir les X personnes qui t'ont donné un Like ? » : photo
// nette (jamais floutée chez Zola), point rouge. Partagée par Discussions et Notifications ; elle
// ouvre la page Likes d'Activité, où les profils sont visibles.
export function LikesTeaserRow({
  count,
  photo,
  onPress,
}: {
  count: number;
  photo: string | null;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Voir les ${count} personnes qui t'ont liké`}
    >
      <View>
        {photo ? (
          <Photo path={photo} style={styles.avatar} contentFit="cover" />
        ) : (
          <View style={[styles.avatar, styles.fallback]}>
            <Ionicons name="heart" size={28} color={colors.accent} />
          </View>
        )}
        <View style={styles.dot} />
      </View>
      <Text style={styles.text} numberOfLines={2}>
        {count === 1
          ? 'Tu veux voir la personne qui t’a donné un Like ?'
          : `Tu veux voir les ${count} personnes qui t’ont donné un Like ?`}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 10 },
  avatar: { width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2 },
  fallback: { backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  dot: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: ALERT_RED,
    borderWidth: 2.5,
    borderColor: colors.background,
  },
  text: { flex: 1, fontSize: 16, lineHeight: 22, color: colors.text },
});
