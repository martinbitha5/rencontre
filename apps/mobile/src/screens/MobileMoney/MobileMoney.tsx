import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useRouter } from '@/hooks/useRouter';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from '@/components/keyboard';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CongoFlag, DrcFlag, OperatorLogo, type OperatorBrandId } from '@/components/brand';
import { Button, ErrorText, ScreenHeader } from '@/components/ui';
import { MOBILE_MONEY_COUNTRIES, mobileMoneyCountry, operatorsFor } from '@/config/economy';
import { colors } from '@/theme';
import { styles } from './MobileMoney.styles';

// Paiement Mobile Money (RDC ou Congo-Brazzaville), étape 1 : saisie du
// numéro. Le débit lui-même est déclenché depuis le résumé de l'achat
// (/checkout), qui récapitule tout une dernière fois avant de contacter pawaPay.
export default function MobileMoney() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    kind?: string;
    id?: string;
    operator?: string;
    country?: string;
  }>();
  const country = mobileMoneyCountry(params.country);
  const cfg = MOBILE_MONEY_COUNTRIES[country];
  const operators = operatorsFor(cfg.currency);
  const operator = operators.find((o) => o.id === params.operator) ?? operators[0];

  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);

  // 9 chiffres après l'indicatif : 8 ou 9 en tête en RDC (+243), 04 / 05 / 06
  // au Congo-Brazzaville (+242, le 0 fait partie du numéro).
  const digits = phone.replace(/\D/g, '');
  const valid = cfg.phone.test(digits);

  const next = () => {
    setError(null);
    router.push({
      pathname: '/checkout',
      params: { kind: params.kind, id: params.id, operator: operator.id, phone: digits, country },
    });
  };

  return (
    // Bord bas inclus : le bouton Continuer ne doit pas vivre sous la barre
    // de gestes.
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScreenHeader
        title="Mobile Money"
        right={country === 'CG' ? <CongoFlag width={28} /> : <DrcFlag width={28} />}
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
      >
        <View style={styles.intro}>
          <OperatorLogo id={operator.id as OperatorBrandId} size={64} />
          <Text style={styles.introTitle}>{operator.name}</Text>
          <Text style={styles.introText}>
            Entre le numéro de téléphone pour le paiement par {operator.name}.
          </Text>
        </View>

        <View style={styles.form}>
          <View style={[styles.phoneRow, !valid && digits.length === 9 && styles.phoneRowError]}>
            <Text style={styles.prefix}>+{cfg.dial}</Text>
            <TextInput
              style={styles.phoneInput}
              placeholder={cfg.placeholder}
              placeholderTextColor={colors.textMuted}
              keyboardType="phone-pad"
              maxLength={11}
              value={phone}
              onChangeText={(v) => {
                setPhone(v);
                setError(null);
              }}
              autoFocus
            />
            {valid && <Ionicons name="checkmark-circle" size={22} color={colors.success} />}
          </View>
          <ErrorText>{error}</ErrorText>
        </View>

        <View style={styles.footer}>
          <Button title="Continuer" onPress={next} disabled={!valid} />
          <Text style={styles.secure}>Tous les paiements sont sécurisés et cryptés.</Text>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
