import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useRouter } from '@/hooks/useRouter';
import { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { KeyboardAvoidingView } from '@/components/keyboard';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, ErrorText, Input, StepIntro } from '@/components/ui';
import { useAuth } from '@/providers/auth';
import { colors } from '@/theme';
import { styles } from './PasswordSignIn.styles';
import { safeBack } from '@/utils/safeBack';
import { type InputHandle, useFocusWhenShown } from '@/utils/useFocusWhenShown';

// Connexion par mot de passe. Deux arrivées :
//  - depuis « Entre ton e-mail », quand le compte a un mot de passe : l'e-mail
//    est déjà connu, seul le mot de passe est demandé ;
//  - depuis le bouton « Connexion avec mot de passe » : les deux champs.
// « Recevoir un code » reste proposé : un mot de passe s'oublie, et quelques
// comptes anciens en ont un que Supabase a créé sans que la personne le sache.
export default function PasswordSignIn() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const known = params.email?.trim() ?? '';
  const { signInWithEmail, sendEmailCode } = useAuth();
  const passwordRef = useRef<InputHandle>(null);
  useFocusWhenShown(passwordRef, !!known);
  const [email, setEmail] = useState(known);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);

  const submit = async () => {
    if (loading || sending) return;
    if (!email.trim() || !password) {
      setError('Renseigne ton e-mail et ton mot de passe.');
      return;
    }
    setLoading(true);
    setError(null);
    const err = await signInWithEmail(email.trim(), password);
    if (err) setError('E-mail ou mot de passe incorrect.');
    setLoading(false);
  };

  const sendCode = async () => {
    if (loading || sending) return;
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Renseigne d’abord ton e-mail.');
      return;
    }
    setSending(true);
    setError(null);
    const res = await sendEmailCode(email.trim(), false);
    setSending(false);
    if (res === 'sent') {
      router.push({ pathname: '/(auth)/verify', params: { email: email.trim(), create: '0' } });
      return;
    }
    setError(res === 'not_found' ? 'Aucun compte n’existe avec cet e-mail.' : res);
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
          icon="lock-closed-outline"
          title={known ? 'Entre ton mot de passe' : 'Connexion'}
          subtitle={known ? `Pour le compte ${known}` : 'Entre ton e-mail et ton mot de passe.'}
        />
        <View style={styles.form}>
          {!known && (
            <>
              <Text style={styles.label}>E-mail</Text>
              <Input
                placeholder="E-mail"
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
                value={email}
                onChangeText={setEmail}
              />
              <Text style={styles.label}>Mot de passe</Text>
            </>
          )}
          <View>
            <Input
              ref={passwordRef}
              placeholder="Mot de passe"
              autoCapitalize="none"
              autoComplete="current-password"
              returnKeyType="go"
              onSubmitEditing={submit}
              secureTextEntry={!showPassword}
              value={password}
              onChangeText={setPassword}
            />
            <Pressable
              style={styles.eyeBtn}
              onPress={() => setShowPassword((v) => !v)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={
                showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
              }
            >
              <Ionicons
                name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                size={20}
                color={colors.textMuted}
              />
            </Pressable>
          </View>
          <ErrorText>{error}</ErrorText>
          <Button title="Continuer" onPress={submit} loading={loading} disabled={sending} />
          <Pressable
            onPress={sendCode}
            disabled={loading || sending}
            hitSlop={8}
            accessibilityRole="button"
            style={styles.codeBtn}
          >
            <Text style={styles.codeText}>
              {sending ? 'Envoi du code…' : 'Mot de passe oublié ? Recevoir un code'}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
