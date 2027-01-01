import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown, FadeInUp, ReduceMotion } from 'react-native-reanimated';
import { FullPhoto } from '@/components/Photo';
import { FingerprintDraw, LOGO_FORMED_MS } from '@/components/ZolaLogo';
import { flame, photoScrim } from '@/theme';
import { haptic } from '@/utils/haptics';

// Page de bienvenue, à la fin de l'inscription : l'empreinte se dessine, puis
// la personne découvre sa propre carte, comme les autres la verront.
//
// La navigation vers l'app ne part QUE du bouton : c'est `onEnter` (le
// rafraîchissement du profil) qui fait basculer la garde de navigation vers
// les onglets. Rien ici ne connaît les routes.
export function OnboardingWelcome({
  name,
  age,
  city,
  goal,
  photoPath,
  onEnter,
}: {
  name: string;
  age: number | null;
  city?: string;
  goal?: string;
  photoPath?: string;
  onEnter: () => Promise<void> | void;
}) {
  const [entering, setEntering] = useState(false);
  // La carte suit la hauteur de l'écran : entière même sur un petit téléphone.
  const { width, height } = useWindowDimensions();
  const cardH = Math.min(height * 0.47, 420, (width - 96) * 1.5);

  useEffect(() => {
    haptic.success();
  }, []);

  const enter = async () => {
    if (entering) return;
    setEntering(true);
    haptic.impact();
    try {
      await onEnter();
    } finally {
      // Si le réseau a empêché la bascule, le bouton redevient utilisable ;
      // sinon la garde de navigation a déjà changé d'écran.
      setEntering(false);
    }
  };

  return (
    <LinearGradient colors={flame} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={pc.fill}>
      <StatusBar style="light" />
      <SafeAreaView style={pc.safe} edges={['top', 'bottom']}>
        <View style={pc.center}>
          <FingerprintDraw size={56} color="#ffffff" strokeWidth={2} />

          <Animated.Text
            entering={FadeInDown.duration(420)
              .delay(LOGO_FORMED_MS - 400)
              .reduceMotion(ReduceMotion.System)}
            style={pc.title}
            numberOfLines={2}
          >
            Bienvenue, {name}
          </Animated.Text>
          <Animated.Text
            entering={FadeInDown.duration(420)
              .delay(LOGO_FORMED_MS - 250)
              .reduceMotion(ReduceMotion.System)}
            style={pc.subtitle}
          >
            Ton profil est prêt. Voilà ce que les autres verront.
          </Animated.Text>

          {!!photoPath && (
            <Animated.View
              entering={FadeInUp.duration(480)
                .delay(LOGO_FORMED_MS)
                .reduceMotion(ReduceMotion.System)}
            >
              <View style={[pc.card, { height: cardH, width: cardH / 1.5 }]}>
                <FullPhoto path={photoPath} style={StyleSheet.absoluteFill} />
                <LinearGradient colors={photoScrim} style={pc.scrim}>
                  <Text style={pc.cardName} numberOfLines={1}>
                    {name}
                    {age !== null ? `, ${age}` : ''}
                  </Text>
                  {!!city && (
                    <View style={pc.cardRow}>
                      <Ionicons name="location" size={14} color="#ffffff" />
                      <Text style={pc.cardText} numberOfLines={1}>
                        {city}
                      </Text>
                    </View>
                  )}
                  {!!goal && (
                    <View style={pc.cardRow}>
                      <Ionicons name="heart" size={14} color="#ffffff" />
                      <Text style={pc.cardText} numberOfLines={1}>
                        {goal}
                      </Text>
                    </View>
                  )}
                </LinearGradient>
              </View>
            </Animated.View>
          )}
        </View>

        <Animated.View
          entering={FadeInUp.duration(420)
            .delay(LOGO_FORMED_MS + 300)
            .reduceMotion(ReduceMotion.System)}
        >
          <Pressable
            disabled={entering}
            onPress={enter}
            accessibilityRole="button"
            style={({ pressed }) => [pc.btn, (entering || pressed) && { opacity: 0.8 }]}
          >
            <Text style={pc.btnText}>{entering ? 'Un instant…' : 'Découvrir'}</Text>
            {!entering && <Ionicons name="arrow-forward" size={18} color="#101113" />}
          </Pressable>
        </Animated.View>
      </SafeAreaView>
    </LinearGradient>
  );
}

const pc = StyleSheet.create({
  fill: { flex: 1 },
  safe: { flex: 1, paddingHorizontal: 24, paddingBottom: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: {
    marginTop: 10,
    color: '#ffffff',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  subtitle: {
    color: '#ffffff',
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '500',
    textAlign: 'center',
    maxWidth: 290,
    marginTop: 4,
    marginBottom: 22,
  },
  card: {
    borderRadius: 24,
    borderWidth: 4,
    borderColor: '#ffffff',
    backgroundColor: '#ffffff',
    overflow: 'hidden',
    transform: [{ rotate: '-2.5deg' }],
  },
  scrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
    paddingTop: 56,
    paddingBottom: 14,
    gap: 4,
  },
  cardName: { color: '#ffffff', fontSize: 22, fontWeight: '800' },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  cardText: { color: '#ffffff', fontSize: 14, fontWeight: '500', flexShrink: 1 },
  btn: {
    height: 54,
    borderRadius: 27,
    backgroundColor: '#ffffff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnText: { fontSize: 16, fontWeight: '700', color: '#101113' },
});
