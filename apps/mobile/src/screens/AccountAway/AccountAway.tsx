import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/ui';
import { useAuth } from '@/providers/auth';
import { styles } from '@/screens/DeleteAccount/DeleteAccount.styles';
import { deleteMyAccountNow, restoreMyAccount } from '@/services/api';
import { colors } from '@/theme';
import { formatLongDate } from '@/utils/formatDate';

// Retour sur un compte en pause ou en cours de suppression (migration 120).
// On y arrive en ouvrant l'app, en se connectant, ou en se réinscrivant avec
// le même e-mail. Rien ne se réactive sans un appui.
export default function AccountAway() {
  const { profile, refreshProfile, signOut } = useAuth();
  const [busy, setBusy] = useState<'restore' | 'delete' | null>(null);
  const deleting = profile?.account_status === 'deleting';
  const name = profile?.display_name;

  const restore = async () => {
    if (busy) return;
    setBusy('restore');
    try {
      await restoreMyAccount();
      // Le Gate rouvre l'app dès que le profil relu est actif.
      await refreshProfile();
    } catch {
      Alert.alert('Erreur', 'Impossible de réactiver ton compte pour l’instant. Réessaie.');
    } finally {
      setBusy(null);
    }
  };

  const removeNow = async () => {
    if (busy) return;
    setBusy('delete');
    try {
      await deleteMyAccountNow();
      await signOut();
    } catch {
      Alert.alert('Erreur', 'Suppression impossible. Réessaie.');
    } finally {
      setBusy(null);
    }
  };

  const confirmRemoveNow = () => {
    Alert.alert(
      'Tout effacer maintenant ?',
      'Ton profil, tes photos, tes matchs et tes messages seront effacés tout de suite, sans retour possible.',
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Effacer maintenant', style: 'destructive', onPress: removeNow },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={[styles.content, styles.centered]}>
        <Ionicons
          name={deleting ? 'time-outline' : 'pause-outline'}
          size={64}
          color={colors.primary}
        />
        <Text style={styles.title}>{name ? `Te revoilà, ${name} !` : 'Te revoilà !'}</Text>
        <Text style={styles.text}>
          {deleting
            ? `Tu as demandé la suppression de ce compte.${
                profile?.purge_at ? ` Il sera effacé le ${formatLongDate(profile.purge_at)}.` : ''
              }`
            : 'Ton compte est en pause : personne ne voit ton profil.'}
        </Text>
        <Text style={styles.text}>
          {deleting
            ? 'Tu peux encore le récupérer, avec ton profil, tes matchs et tes messages.'
            : 'Réactive-le pour retrouver ton profil, tes matchs et tes messages.'}
        </Text>
      </ScrollView>
      <View style={styles.actions}>
        <Button
          title={deleting ? 'Récupérer mon compte' : 'Réactiver mon compte'}
          onPress={restore}
          loading={busy === 'restore'}
          disabled={busy !== null}
        />
        <Button title="Me déconnecter" variant="outline" onPress={signOut} disabled={busy !== null} />
        {deleting && (
          <Button
            title="Effacer maintenant"
            variant="ghost"
            onPress={confirmRemoveNow}
            loading={busy === 'delete'}
            disabled={busy !== null}
          />
        )}
      </View>
    </SafeAreaView>
  );
}
