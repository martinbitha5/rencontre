import { Ionicons } from '@expo/vector-icons';
import { useRouter } from '@/hooks/useRouter';
import { useRef, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { KeyboardAvoidingView } from '@/components/keyboard';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, ErrorText, Input, StepIntro } from '@/components/ui';
import { useAuth } from '@/providers/auth';
import { colors } from '@/theme';
import { styles } from './SignIn.styles';
import { safeBack } from '@/utils/safeBack';
import { type InputHandle, useFocusWhenShown } from '@/utils/useFocusWhenShown';

// Connexion par e-mail : un seul champ. Si le compte a un mot de passe, on le
// demande tout de suite ; sinon l'app envoie un code de vérification. Si aucun compte n'existe avec cet e-mail, on propose d'en créer un.
export default function SignIn() {
  const router = useRouter();
  const { sendEmailCode } = useAuth();
  const [email, setEmail] = useState('');
  const emailRef = useRef<InputHandle>(null);
  useFocusWhenShown(emailRef);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [proposeSignup, setProposeSignup] = useState(false);

  const valid = /^\S+@\S+\.\S+$/.test(email.trim());

  const goVerify = (create: boolean) =>
    router.push({
      pathname: '/(auth)/verify',
      params: { email: email.trim(), create: create ? '1' : '0' },
    });

  const submit = async () => {
    if (!valid || loading) return;
    setLoading(true);
    setError(null);
    const res = await sendEmailCode(email.trim(), false, true);
    setLoading(false);
    if (res === 'password') {
      router.push({ pathname: '/(auth)/password', params: { email: email.trim() } });
      return;
    }
    if (res === 'sent') {
      goVerify(false);
      return;
    }
    if (res === 'not_found') {
      setProposeSignup(true);
      return;
    }
    setError(res);
  };

  const createInstead = async () => {
    setProposeSignup(false);
    setLoading(true);
    const res = await sendEmailCode(email.trim(), true);
    setLoading(false);
    if (res === 'sent') {
      goVerify(true);
      return;
    }
    setError(res === 'not_found' ? "Impossible d'envoyer le code. Réessaie." : res);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <Pressable onPress={() => safeBack(router, '/(auth)/welcome')} hitSlop={10} style={styles.backBtn}>
        <Ionicons name="chevron-back" size={26} color={colors.text} />
      </Pressable>
      <KeyboardAvoidingView
        style={styles.container}
      >
        <StepIntro
          icon="mail-outline"
          title="Entre ton e-mail"
          subtitle="Si ton compte a un mot de passe, tu le saisis juste après. Sinon, on t’envoie un code par e-mail."
        />
        <View style={styles.form}>
          <Input
            placeholder="E-mail"
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            ref={emailRef}
            value={email}
            onChangeText={(v) => {
              setEmail(v);
              setError(null);
            }}
          />
          <Pressable onPress={() => router.push('/(auth)/password')} hitSlop={6}>
            <Text style={styles.altLink}>
              Tu n’as pas accès à tes e-mails ? Connexion avec mot de passe
            </Text>
          </Pressable>
          <ErrorText>{error}</ErrorText>
        </View>
        <View style={styles.footer}>
          <Button title="Continuer" onPress={submit} loading={loading} disabled={!valid} />
        </View>
      </KeyboardAvoidingView>

      {/* L'e-mail n'existe pas : proposer la création de compte */}
      <Modal
        visible={proposeSignup}
        transparent
        animationType="fade"
        onRequestClose={() => setProposeSignup(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalIcon}>
              <Ionicons name="person-add-outline" size={28} color={colors.textOnAccent} />
            </View>
            <Text style={styles.modalTitle}>Aucun compte trouvé</Text>
            <Text style={styles.modalText}>
              Aucun compte n’existe avec {email.trim()}. Veux-tu plutôt créer un compte avec cet
              e-mail ?
            </Text>
            <Button title="Oui, créer un compte" onPress={createInstead} />
            <Button title="Non" variant="ghost" onPress={() => setProposeSignup(false)} />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
