import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, HeaderBackButton, ScreenHeader } from '@/components/ui';
import { useAuth } from '@/providers/auth';
import { pauseMyAccount, requestAccountDeletion } from '@/services/api';
import { colors } from '@/theme';
import { formatLongDate } from '@/utils/formatDate';
import { styles } from './DeleteAccount.styles';

// Supprimer mon compte (migration 120). La pause est proposée d'abord : elle
// masque le compte sans rien effacer. La suppression, elle, laisse 30 jours
// pour changer d'avis en se reconnectant avec le même e-mail.
export default function DeleteAccount() {
  const { refreshProfile, signOut } = useAuth();
  const [busy, setBusy] = useState<'pause' | 'delete' | null>(null);

  const pause = async () => {
    if (busy) return;
    setBusy('pause');
    try {
      await pauseMyAccount();
      // Le Gate du layout racine affiche ensuite l'écran « compte en pause ».
      await refreshProfile();
    } catch {
      Alert.alert('Erreur', 'Impossible de suspendre ton compte pour l’instant. Réessaie.');
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (busy) return;
    setBusy('delete');
    try {
      const purgeAt = await requestAccountDeletion();
      await signOut();
      Alert.alert(
        'Suppression enregistrée',
        `Ton compte sera effacé le ${formatLongDate(purgeAt)}. Si tu changes d’avis avant cette date, reconnecte-toi avec le même e-mail pour le retrouver.`,
      );
    } catch {
      Alert.alert('Erreur', 'Suppression impossible. Réessaie.');
    } finally {
      setBusy(null);
    }
  };

  const confirmRemove = () => {
    Alert.alert(
      'Supprimer mon compte ?',
      'Ton profil disparaît tout de suite. Tu as 30 jours pour changer d’avis en te reconnectant avec le même e-mail. Ensuite ton profil, tes photos, tes matchs et tes messages sont effacés pour toujours.',
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Supprimer', style: 'destructive', onPress: remove },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScreenHeader title="Supprimer mon compte" left={<HeaderBackButton />} />
      <ScrollView contentContainerStyle={styles.content}>
        <Ionicons name="pause-outline" size={64} color={colors.primary} />
        <Text style={styles.title}>Besoin d’une pause ?</Text>
        <Text style={styles.text}>
          Prends le temps qu’il te faut. Suspends ton compte et reviens quand tu veux.
        </Text>
        <Text style={styles.text}>
          Ton profil et tes conversations sont masqués aux autres, mais rien n’est effacé. À ton
          retour, tu retrouves tout comme avant.
        </Text>
      </ScrollView>
      <View style={styles.actions}>
        <Button
          title="Suspendre le compte"
          onPress={pause}
          loading={busy === 'pause'}
          disabled={busy !== null}
        />
        <Button
          title="Supprimer mon compte"
          variant="ghost"
          onPress={confirmRemove}
          loading={busy === 'delete'}
          disabled={busy !== null}
        />
      </View>
    </SafeAreaView>
  );
}
