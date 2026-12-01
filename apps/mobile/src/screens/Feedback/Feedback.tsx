import { Ionicons } from '@expo/vector-icons';
import { useRouter } from '@/hooks/useRouter';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardAvoidingView } from '@/components/keyboard';
import { Button, HeaderBackButton, ScreenHeader } from '@/components/ui';
import { submitAppFeedback, type FeedbackTopic } from '@/services/api';
import { colors, isDark, keyboardAppearance, spacing } from '@/theme';
import { haptic } from '@/utils/haptics';

// Écrire à l'équipe sans quitter l'application (migration 088).
//
// Exigé par Google Play (normes de sécurité des enfants) : un moyen intégré à
// l'app pour envoyer un retour ou un signalement. Le message arrive dans
// l'onglet Courrier du backoffice, rangé comme s'il avait été écrit à
// l'adresse du sujet ; la sécurité d'un enfant part vers securite@ et passe
// avant le reste.
const TOPICS: { key: FeedbackTopic; label: string; hint: string }[] = [
  {
    key: 'securite',
    label: 'Sécurité d’un enfant',
    hint: 'Un mineur sur Zola, un contenu ou un comportement qui le met en danger',
  },
  {
    key: 'signalement',
    label: 'Signaler un comportement',
    hint: 'Harcèlement, arnaque, faux profil, contenu déplacé',
  },
  { key: 'compte', label: 'Souci avec mon compte', hint: 'Connexion, profil, vérification' },
  { key: 'bug', label: 'Un bug dans l’application', hint: 'Quelque chose ne marche pas' },
  { key: 'idee', label: 'Une idée, un avis', hint: 'Ce que tu aimerais voir dans Zola' },
  { key: 'autre', label: 'Autre chose', hint: 'Tout le reste' },
];

const MIN = 10;
const MAX = 4000;

export default function Feedback() {
  const router = useRouter();
  const [topic, setTopic] = useState<FeedbackTopic | null>(null);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const length = message.trim().length;
  const canSend = !!topic && length >= MIN && !sending;

  const send = async () => {
    if (!topic || !canSend) return;
    setSending(true);
    try {
      const res = await submitAppFeedback(topic, message);
      if (res === 'ok') {
        haptic.success();
        Alert.alert(
          'Message envoyé',
          topic === 'securite'
            ? 'Merci. Ton message est traité en priorité par notre équipe. Si un enfant est en danger immédiat, contacte aussi la police.'
            : 'Merci. Notre équipe lit chaque message et te répond par e-mail si besoin.',
          [{ text: 'OK', onPress: () => router.back() }],
        );
        return;
      }
      Alert.alert(
        'Message non envoyé',
        res === 'too_many'
          ? 'Tu as envoyé plusieurs messages dans l’heure. Réessaie un peu plus tard.'
          : res === 'invalid_message'
            ? `Ton message doit faire entre ${MIN} et ${MAX} caractères.`
            : 'Réessaie dans un instant.',
      );
    } catch {
      Alert.alert('Message non envoyé', 'Vérifie ta connexion et réessaie.');
    } finally {
      setSending(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader title="Signaler un problème" left={<HeaderBackButton />} />
      <KeyboardAvoidingView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.intro}>
            Écris-nous directement depuis l’application. Pour signaler un profil précis, tu
            peux aussi utiliser le bouton Signaler sur son profil ou dans la conversation.
          </Text>

          <Text style={styles.sectionTitle}>Ton besoin</Text>
          <View style={styles.card}>
            {TOPICS.map((t, i) => {
              const active = topic === t.key;
              return (
                <View key={t.key}>
                  {i > 0 && <View style={styles.divider} />}
                  <Pressable
                    style={styles.row}
                    onPress={() => setTopic(t.key)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                  >
                    <View style={styles.rowBody}>
                      <Text style={[styles.rowLabel, active && { color: colors.primary }]}>
                        {t.label}
                      </Text>
                      <Text style={styles.rowHint}>{t.hint}</Text>
                    </View>
                    <Ionicons
                      name={active ? 'radio-button-on' : 'radio-button-off'}
                      size={22}
                      color={active ? colors.primary : colors.border}
                    />
                  </Pressable>
                </View>
              );
            })}
          </View>

          {topic === 'securite' && (
            <Text style={styles.warning}>
              Si un enfant est en danger immédiat, contacte d’abord la police ou les secours.
              Ne joins jamais d’image d’abus : décris simplement ce que tu as vu.
            </Text>
          )}

          <Text style={styles.sectionTitle}>Ton message</Text>
          <View style={styles.card}>
            <TextInput
              keyboardAppearance={keyboardAppearance}
              style={styles.input}
              value={message}
              onChangeText={setMessage}
              multiline
              maxLength={MAX}
              placeholder="Explique ce qui se passe. Si cela concerne un membre, indique son prénom et sa ville."
              placeholderTextColor={colors.textMuted}
              textAlignVertical="top"
            />
          </View>
          <Text style={styles.counter}>
            {length < MIN ? `Encore ${MIN - length} caractères au moins` : `${message.length}/${MAX}`}
          </Text>

          <View style={{ marginTop: spacing.md }}>
            <Button title="Envoyer" onPress={send} loading={sending} disabled={!canSend} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const PANEL_BG = isDark ? '#16171a' : '#f4f4f6';

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PANEL_BG },
  content: { paddingHorizontal: 20, paddingTop: spacing.sm, paddingBottom: spacing.xl * 2 },
  intro: { fontSize: 15, lineHeight: 22, color: colors.textMuted, marginBottom: spacing.sm },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.textMuted,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    marginLeft: 4,
  },
  card: {
    backgroundColor: colors.cardSolid,
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  rowBody: { flex: 1, gap: 3 },
  rowLabel: { fontSize: 16, fontWeight: '600', color: colors.text },
  rowHint: { fontSize: 13, color: colors.textMuted },
  warning: {
    marginTop: spacing.md,
    padding: 14,
    borderRadius: 16,
    backgroundColor: isDark ? 'rgba(248, 113, 113, 0.14)' : '#fef2f2',
    color: colors.danger,
    fontSize: 14,
    lineHeight: 20,
  },
  input: {
    minHeight: 140,
    paddingVertical: 14,
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
  },
  counter: { fontSize: 12.5, color: colors.textMuted, marginTop: 6, marginLeft: 4 },
});
