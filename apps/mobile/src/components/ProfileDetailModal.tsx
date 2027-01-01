import { Ionicons } from '@expo/vector-icons';
import { useRouter } from '@/hooks/useRouter';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import { runOnJS, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  blockUser,
  getActiveMatchWith,
  photoUrl,
  recordProfileView,
  reportUser,
} from '@/services/api';
import { COIN_COLOR, COIN_ON_GOLD } from '@/config/economy';
import { CoinIcon } from '@/components/coins';
import { PressableScale } from '@/components/motion';
import { FullPhoto } from '@/components/Photo';
import { prefetchPhotos } from '@/utils/preload';
import { shareProfile } from '@/utils/profileLink';
import { PAYMENTS_ENABLED } from '@/config/features';
import { COUNTRIES, useCountryOfCity } from '@/utils/countries';
import { VerifiedBadge } from '@/components/ui';
import { InterestLabel } from '@/components/InterestIcon';
import { PhotoViewer } from '@/components/PhotoViewer';
import { ReportModal } from '@/components/ReportModal';
import {
  EDUCATION_OPTIONS,
  FREQUENCY_OPTIONS,
  GOAL_OPTIONS,
  goalIcon,
  HAS_CHILDREN_OPTIONS,
  WANTS_CHILDREN_OPTIONS,
  labelFor,
} from '@/profileOptions';
import { colors, noPhotoBg, radius, shadows, spacing } from '@/theme';
import { activeLabel, ageFromBirthDate, type ViewableProfile } from '@/types';

interface Props {
  profile: ViewableProfile | null;
  onClose: () => void;
  // Appelé après un blocage ou un signalement : l'écran appelant retire le
  // profil de sa liste sans attendre le prochain rafraîchissement.
  onBlocked?: (userId: string) => void;
  // Chaque action est optionnelle : la barre ne montre que ce qui est fourni.
  onLike?: () => void;
  onDislike?: () => void;
  onMessage?: () => void;
  // Favori (étoile du milieu, 20/12/2026). Sans onToggleFavorite, le
  // bouton du milieu reste celui du message direct.
  favorite?: boolean;
  onToggleFavorite?: () => void;
  // Coût affiché sur le bouton like (like retour payant depuis "J'aime").
  likeCost?: number;
  // Aperçu de MON propre profil : exactement la fiche publique que voient les
  // autres, sans compter de vue et sans les actions signaler / bloquer.
  isSelf?: boolean;
  // Fiche ouverte depuis la conversation elle-même : le bouton du bandeau
  // ferme simplement la fiche, on est déjà dans le chat.
  inConversation?: boolean;
  /** Fiche affichée par un écran de navigation (lien partagé). */
  asScreen?: boolean;
  // Match déjà connu de l'écran appelant (onglet Discussions) : le bandeau
  // s'affiche tout de suite, sans requête.
  knownMatchId?: string;
  // Avec knownMatchId : la conversation a-t-elle déjà au moins un message ?
  knownHasMessages?: boolean;
}

// Couleurs des boutons, les mêmes que sur Rencontres.
const ACTION_BLUE = '#5b8def';
const ACTION_RED = '#ee3a2f';

type IconName = keyof typeof Ionicons.glyphMap;

// Carte de section (modèle Tinder) : petite icône et titre gris en tête,
// le contenu dessous, et un bouton « Répondre » en bas à droite pour
// écrire à la personne à partir de ce qu'on vient de lire.
function Card({
  icon,
  title,
  children,
  onReply,
}: {
  icon: IconName;
  title: string;
  children: React.ReactNode;
  onReply?: () => void;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Ionicons name={icon} size={18} color={colors.textMuted} />
        <Text style={styles.cardTitle}>{title}</Text>
      </View>
      {children}
      {onReply && (
        <Pressable
          style={({ pressed }) => [styles.replyBtn, pressed && { opacity: 0.6 }]}
          onPress={onReply}
          accessibilityRole="button"
          accessibilityLabel={`Répondre à « ${title} »`}
        >
          <Ionicons name="paper-plane" size={18} color={ACTION_BLUE} />
          <Text style={styles.replyText}>Répondre</Text>
        </Pressable>
      )}
    </View>
  );
}

// Lignes icône + valeur, séparées par un filet. Une valeur absente
// disparaît.
function ListRows({ rows }: { rows: { icon: IconName; value: string | null }[] }) {
  const shown = rows.filter((r) => !!r.value);
  return (
    <View>
      {shown.map((r, i) => (
        <View key={r.icon} style={[styles.listRow, i > 0 && styles.rowDivider]}>
          <Ionicons name={r.icon} size={20} color={colors.text} />
          <Text style={styles.listValue}>{r.value}</Text>
        </View>
      ))}
    </View>
  );
}

// Lignes à libellé : le libellé gris au-dessus, l'icône et la valeur
// dessous.
function LabeledRows({
  rows,
}: {
  rows: { icon: IconName; label: string; value: string | null }[];
}) {
  const shown = rows.filter((r) => !!r.value);
  return (
    <View>
      {shown.map((r, i) => (
        <View key={r.label} style={[styles.labeledRow, i > 0 && styles.rowDivider]}>
          <Text style={styles.rowLabel}>{r.label}</Text>
          <View style={styles.listRowInner}>
            <Ionicons name={r.icon} size={20} color={colors.text} />
            <Text style={styles.listValue}>{r.value}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

// Vue profil complète (20/12/2026, modèle Tinder) : en-tête fixe avec le
// prénom et la flèche de fermeture, puis la photo en carte, puis une carte
// par section (je recherche, à propos, l'essentiel, les bases, mode de vie,
// passions, pays, sécurité). Trois ronds flottants en bas : X, étoile, cœur.
export function ProfileDetailModal({
  profile,
  onClose,
  onBlocked,
  onLike,
  onDislike,
  onMessage,
  likeCost,
  favorite,
  onToggleFavorite,
  isSelf,
  inConversation,
  asScreen = false,
  knownMatchId,
  knownHasMessages,
}: Props) {
  const router = useRouter();
  // Galerie plein écran ouverte sur cette photo (null = fermée).
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  // Géométrie de la couverture fixe : au format 3/4 de la largeur, bornée
  // aux deux tiers de l'écran pour qu'un bout de feuille reste toujours
  // visible à l'ouverture, même sur un téléphone très étroit.
  const { width: winW, height: winH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // Carte photo pleine largeur au format 3/4, bornée pour laisser voir le
  // début de la fiche sous la photo.
  const photoW = winW;
  const photoH = Math.round(Math.min((winW * 4) / 3, winH * 0.62));
  // Pays de la personne, déduit de sa ville : RDC ou Congo-Brazzaville.
  const country = useCountryOfCity(profile?.city_name);
  const [reporting, setReporting] = useState(false);
  // Toutes les photos vivent sur la grande photo du profil : un balayage
  // horizontal dessus passe à la suivante, sans animation, l'image change
  // d'un coup. Pas de section galerie séparée.
  const [photoIndex, setPhotoIndex] = useState(0);
  // Abscisse de départ du geste : seul un glissement parti du bord gauche
  // ferme la fiche, sinon balayer les photos la fermerait à chaque photo
  // suivante.
  const gestureStartX = useSharedValue(0);

  // Nouvelle fiche ouverte : on repart de la première photo.
  const shownId = profile?.user_id ?? null;
  useEffect(() => {
    setPhotoIndex(0);
  }, [shownId]);

  // Bloquer coupe la visibilité DANS LES DEUX SENS et désactive la
  // conversation s'il y en avait une : c'est block_user() côté serveur qui s'en
  // charge, tous les fils filtrent la table blocks dans les deux directions.
  const blockAndClose = async () => {
    if (!profile) return;
    try {
      await blockUser(profile.user_id);
      onBlocked?.(profile.user_id);
      onClose();
    } catch {
      Alert.alert('Erreur', "Le blocage n'a pas pu être enregistré. Réessaie.");
    }
  };

  const confirmBlock = () => {
    if (!profile) return;
    Alert.alert(
      `Bloquer ${profile.display_name} ?`,
      "Vous ne verrez plus vos profils respectifs et toute conversation en cours sera fermée jusqu'au déblocage. La personne n'est pas prévenue.",
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Bloquer', style: 'destructive', onPress: blockAndClose },
      ],
    );
  };

  // Signaler bloque aussi : on ne garde pas sous les yeux quelqu'un qu'on vient
  // de dénoncer. La personne signalée n'en sait rien, ni par notification ni
  // par un changement visible — l'équipe traite depuis le backoffice.
  const submitReport = async (reason: string, details: string) => {
    if (!profile) return;
    setReporting(false);
    try {
      await reportUser(profile.user_id, reason, details, null);
      await blockUser(profile.user_id);
      onBlocked?.(profile.user_id);
      onClose();
      Alert.alert(
        'Signalement envoyé',
        "Notre équipe examine chaque signalement. Le profil a aussi été bloqué.",
      );
    } catch {
      Alert.alert('Erreur', "Le signalement n'a pas pu être envoyé. Réessaie.");
    }
  };

  // Ouvrir une fiche, c'est la « vue » qui alimente l'onglet Vues. Enregistré
  // ici pour tenir depuis n'importe quel écran, avant le retour anticipé pour
  // que le hook reste inconditionnel. Le serveur ignore l'appel si je suis en
  // incognito : explorer sans laisser de trace fait partie de l'abonnement.
  // Prévisualiser sa propre fiche ne compte évidemment pas comme une vue.
  const viewedId = isSelf ? null : (profile?.user_id ?? null);
  useEffect(() => {
    if (viewedId) recordProfileView(viewedId).catch(() => {});
  }, [viewedId]);

  // Déjà en conversation avec cette personne ? On le lit sur le serveur à
  // chaque fiche ouverte. Le bandeau remplace alors les boutons d'action :
  // liker ou écrire en premier n'a plus de sens, la conversation existe.
  const [matchId, setMatchId] = useState<string | null>(null);
  // Matché sans aucun message : on ne dit pas « tu discutes déjà ».
  const [hasMessages, setHasMessages] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const lookupId = viewedId;
  useEffect(() => {
    setMatchId(knownMatchId ?? null);
    setHasMessages(!!knownHasMessages);
    setBannerDismissed(false);
    if (!lookupId || knownMatchId) return;
    let alive = true;
    getActiveMatchWith(lookupId)
      .then((m) => {
        if (!alive) return;
        setMatchId(m?.matchId ?? null);
        setHasMessages(!!m?.hasMessages);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [lookupId, knownMatchId, knownHasMessages]);

  if (!profile) {
    return null;
  }
  const photos = profile.photos ?? [];
  // Photo affichée : bornée au cas où la liste change sous l'index.
  const shownIndex = Math.min(photoIndex, Math.max(photos.length - 1, 0));
  const cover = photos[shownIndex];
  // La ville seule : la commune a été retirée du produit (déclaratif peu
  // fiable), la ville est vérifiée par la localisation à l'onboarding.
  const place = profile.city_name ?? '';
  const goal = labelFor(GOAL_OPTIONS, profile.relationship_goal);
  const online = activeLabel(profile.last_active_at);
  const showMatchBanner = !!matchId && !bannerDismissed;
  const hasActions = !showMatchBanner && !!(onLike || onDislike || onMessage);

  const openConversation = () => {
    if (!matchId) return;
    if (inConversation) {
      onClose();
      return;
    }
    const chat = {
      pathname: '/chat/[matchId]' as const,
      params: {
        matchId,
        name: profile.display_name,
        otherUserId: profile.user_id,
        photoPath: photos[0]?.path ?? '',
      },
    };
    // Fiche ouverte par un lien : elle est elle-même un écran, la
    // conversation prend sa place.
    if (asScreen) router.replace(chat);
    else router.openFromModal(chat, onClose);
  };
  const age = ageFromBirthDate(profile.birth_date);

  // Valeurs affichables des deux blocs de rangées, humanisées via labelFor :
  // jamais une valeur brute type « peut_etre » à l'écran. Calculées ici pour
  // masquer un bloc entier quand aucune de ses rangées n'a de valeur.
  const jobValue = profile.job_title || null;
  const educationValue = labelFor(EDUCATION_OPTIONS, profile.education);
  const religionValue = profile.religion || null;
  const languagesValue = (profile.languages ?? []).length
    ? profile.languages.join(', ')
    : null;
  const placeValue = place || null;
  const hasEssentials = !!(jobValue || educationValue || placeValue);
  const smokingValue = labelFor(FREQUENCY_OPTIONS, profile.smoking);
  const drinkingValue = labelFor(FREQUENCY_OPTIONS, profile.drinking);
  const hasChildrenValue = labelFor(HAS_CHILDREN_OPTIONS, profile.has_children);
  const wantsChildrenValue = labelFor(WANTS_CHILDREN_OPTIONS, profile.wants_children);
  const genderValue = profile.gender ? (profile.gender === 'homme' ? 'Homme' : 'Femme') : null;
  const heightValue = profile.height_cm
    ? `${(profile.height_cm / 100).toFixed(2).replace('.', ',')} m`
    : null;
  const hasLifestyle = !!(
    smokingValue || drinkingValue || hasChildrenValue || wantsChildrenValue
  );

  // Glissement depuis le bord gauche pour fermer, comme un retour système.
  // Partout ailleurs le geste horizontal appartient aux photos.
  const swipeToClose = Gesture.Pan()
    .activeOffsetX([-24, 24])
    .failOffsetY([-16, 16])
    .onBegin((e) => {
      gestureStartX.set(e.absoluteX);
    })
    .onEnd((e) => {
      if (gestureStartX.value > 40) return;
      if (e.translationX > 70 || e.velocityX > 800) {
        runOnJS(onClose)();
      }
    });

  // Balayage sur la photo : gauche = suivante, droite = précédente. Aucune
  // animation, l'image change d'un coup (demande explicite).
  const stepPhoto = (dir: 1 | -1) => {
    setPhotoIndex((i) => Math.min(Math.max(i + dir, 0), Math.max(photos.length - 1, 0)));
  };
  const photoSwipe = Gesture.Pan()
    .activeOffsetX([-20, 20])
    .failOffsetY([-16, 16])
    .onEnd((e) => {
      if (e.translationX < -40) runOnJS(stepPhoto)(1);
      else if (e.translationX > 40) runOnJS(stepPhoto)(-1);
    });

  // Toucher la photo : moitié gauche = précédente, moitié droite =
  // suivante, comme sur la carte Rencontres. Un appui long ouvre le plein
  // écran.
  const onPhotoPress = (x: number) => {
    if (photos.length < 2) return;
    stepPhoto(x < photoW / 2 ? -1 : 1);
  };

  // Bouton du milieu : le favori (étoile) quand l'écran appelant le gère,
  // sinon le message direct.
  const showStar = !!onToggleFavorite;
  const incognito = !!(profile as { incognito?: boolean }).incognito;
  // « Répondre » sous chaque bloc : écrire en premier depuis Rencontres ou
  // Activité, ou rouvrir la conversation si elle existe déjà. Rien dans
  // l'aperçu de mon propre profil.
  const onReply = isSelf
    ? undefined
    : matchId
      ? openConversation
      : onMessage;

  return (
    <Modal visible transparent={false} animationType="slide" onRequestClose={onClose}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <GestureDetector gesture={swipeToClose}>
          <View style={styles.safe}>
            <View style={styles.page}>
              {/* En-tête fixe (20/12/2026, modèle Tinder) : prénom et âge à
                  gauche, flèche de fermeture à droite. Il reste en place
                  pendant que la fiche défile dessous. */}
              <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
                <View style={styles.headerName}>
                  <Text style={styles.headerTitle} numberOfLines={1}>
                    {profile.display_name}
                    {age ? <Text style={styles.headerAge}>{`  ${age}`}</Text> : null}
                  </Text>
                  {profile.is_verified && <VerifiedBadge size={22} />}
                </View>
                <Pressable
                  style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.8 }]}
                  onPress={onClose}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel="Fermer le profil"
                >
                  <Ionicons name="arrow-down" size={24} color="#ffffff" />
                </Pressable>
              </View>

              <ScrollView
                style={styles.scroller}
                contentContainerStyle={{
                  paddingBottom:
                    (showMatchBanner ? 190 : hasActions ? 120 : spacing.lg) + insets.bottom,
                }}
                showsVerticalScrollIndicator={false}
                scrollEventThrottle={16}
              >
                {/* La photo, carte aux angles bas arrondis. Toucher à gauche
                    ou à droite change de photo, balayer aussi. */}
                <GestureDetector gesture={photoSwipe}>
                  <Pressable
                    style={[styles.photoCard, { height: photoH }]}
                    onPress={(e) => onPhotoPress(e.nativeEvent.locationX)}
                    onLongPress={cover ? () => setViewerIndex(shownIndex) : undefined}
                    accessibilityRole="imagebutton"
                    accessibilityLabel={`Photo ${shownIndex + 1} sur ${Math.max(photos.length, 1)} de ${profile.display_name}`}
                  >
                    {cover ? (
                      <FullPhoto
                        path={cover.path}
                        style={StyleSheet.absoluteFill}
                        // La photo suivante part quand celle-ci est arrivée.
                        onReady={() => prefetchPhotos([photos[shownIndex + 1]?.path], 'full')}
                      />
                    ) : (
                      <View style={[StyleSheet.absoluteFill, styles.noPhoto]}>
                        <Text style={styles.noPhotoText}>
                          {profile.display_name?.[0]?.toUpperCase() ?? '?'}
                        </Text>
                      </View>
                    )}
                    {photos.length > 1 && (
                      <View style={styles.coverDashes} pointerEvents="none">
                        {photos.map((p, i) => (
                          <View
                            key={p.id}
                            style={[styles.coverDash, i === shownIndex && styles.coverDashActive]}
                          />
                        ))}
                      </View>
                    )}
                    {!!onMessage && !showMatchBanner && (
                      <Pressable
                        style={({ pressed }) => [styles.writePill, pressed && { opacity: 0.85 }]}
                        onPress={onMessage}
                        accessibilityRole="button"
                        accessibilityLabel={`Écrire à ${profile.display_name}`}
                      >
                        <Ionicons name="paper-plane" size={18} color={ACTION_BLUE} />
                        <Text style={styles.writePillText}>Écrire</Text>
                        {PAYMENTS_ENABLED && <CoinIcon size={12} />}
                      </Pressable>
                    )}
                  </Pressable>
                </GestureDetector>

                {/* Je recherche : l'intention, en grand. */}
                {!!goal && (
                  <Card icon="search" title="Je recherche" onReply={onReply}>
                    <View style={styles.goalRow}>
                      <Ionicons
                        name={goalIcon(profile.relationship_goal)}
                        size={22}
                        color={colors.text}
                      />
                      <Text style={styles.goalText}>{goal}</Text>
                    </View>
                  </Card>
                )}

                {!!profile.bio && (
                  <Card icon="chatbubble-ellipses" title="À propos de moi" onReply={onReply}>
                    <Text style={styles.bio}>{profile.bio}</Text>
                  </Card>
                )}

                {/* L'essentiel : où, quand, qui. Une ligne par info. */}
                {(hasEssentials || !!online || !!genderValue || !!heightValue) && (
                  <Card icon="person-circle" title="L'essentiel" onReply={onReply}>
                    <ListRows
                      rows={[
                        { icon: 'location-outline', value: placeValue },
                        { icon: 'time-outline', value: online },
                        { icon: 'briefcase-outline', value: jobValue },
                        { icon: 'school-outline', value: educationValue },
                        { icon: 'resize-outline', value: heightValue },
                        { icon: 'person-outline', value: genderValue },
                      ]}
                    />
                  </Card>
                )}

                {/* Les bases : libellé au-dessus, valeur avec son icône. */}
                {(religionValue || languagesValue) && (
                  <Card icon="pricetag" title="Les bases" onReply={onReply}>
                    <LabeledRows
                      rows={[
                        { icon: 'book-outline', label: 'Religion', value: religionValue },
                        { icon: 'globe-outline', label: 'Langues parlées', value: languagesValue },
                      ]}
                    />
                  </Card>
                )}

                {hasLifestyle && (
                  <Card icon="pricetag" title="Mode de vie" onReply={onReply}>
                    <LabeledRows
                      rows={[
                        { icon: 'flame-outline', label: 'Tabac', value: smokingValue },
                        { icon: 'wine-outline', label: 'Alcool', value: drinkingValue },
                        { icon: 'people-outline', label: 'A des enfants', value: hasChildrenValue },
                        {
                          icon: 'heart-circle-outline',
                          label: 'Veut des enfants',
                          value: wantsChildrenValue,
                        },
                      ]}
                    />
                  </Card>
                )}

                {(profile.interests ?? []).length > 0 && (
                  <Card icon="shapes" title="Passions" onReply={onReply}>
                    <View style={styles.chips}>
                      {profile.interests.map((i) => (
                        <View key={i} style={styles.chip}>
                          <InterestLabel interest={i} color={colors.text} textStyle={styles.chipText} />
                        </View>
                      ))}
                    </View>
                  </Card>
                )}

                <Card icon="flag" title="Pays d'origine">
                  <Text style={styles.countryValue}>
                    {`${COUNTRIES[country].name} ${COUNTRIES[country].flag}`}
                  </Text>
                </Card>

                {/* Partager : un lien vers la fiche, que seul un membre de Zola
                    peut ouvrir. Rien en mode Invisible : le lien ne
                    s'ouvrirait que chez les matchs. */}
                {!incognito && (
                  <Pressable
                    style={({ pressed }) => [styles.actionCard, pressed && { opacity: 0.6 }]}
                    onPress={() => shareProfile(profile.user_id, profile.display_name, !!isSelf)}
                    accessibilityRole="button"
                    accessibilityLabel={
                      isSelf ? 'Partager mon profil' : `Partager ${profile.display_name}`
                    }
                  >
                    <Text style={styles.actionCardText}>
                      {isSelf ? 'Partager mon profil' : `Partager ${profile.display_name}`}
                    </Text>
                  </Pressable>
                )}

                {/* Sécurité : deux cartes à texte centré en bas de fiche.
                    Absentes de l'aperçu de mon propre profil. */}
                {!isSelf && (
                  <>
                    <Pressable
                      style={({ pressed }) => [styles.actionCard, pressed && { opacity: 0.6 }]}
                      onPress={() => setReporting(true)}
                      accessibilityRole="button"
                      accessibilityLabel={`Signaler le profil de ${profile.display_name}`}
                    >
                      <Text style={styles.actionCardText}>{`Signaler ${profile.display_name}`}</Text>
                      <Text style={styles.actionCardHint}>
                        {"L'utilisateur ne verra jamais ce signalement."}
                      </Text>
                    </Pressable>
                    <Pressable
                      style={({ pressed }) => [styles.actionCard, pressed && { opacity: 0.6 }]}
                      onPress={confirmBlock}
                      accessibilityRole="button"
                      accessibilityLabel={`Bloquer ${profile.display_name}`}
                    >
                      <Text style={styles.actionCardText}>{`Bloquer ${profile.display_name}`}</Text>
                    </Pressable>
                  </>
                )}
              </ScrollView>
            </View>

            {/* Trois ronds blancs flottants : Passer (X noir), Favori (étoile
                bleue) ou Écrire, Liker (cœur rouge). */}
            {hasActions && (
              <View
                style={[styles.actions, { bottom: spacing.lg + insets.bottom }]}
                pointerEvents="box-none"
              >
                {onDislike && (
                  <PressableScale
                    style={styles.actionBtn}
                    scaleTo={0.9}
                    onPress={onDislike}
                    accessibilityRole="button"
                    accessibilityLabel="Passer ce profil"
                  >
                    <View style={styles.actionInner}>
                      <Ionicons name="close" size={40} color="#111111" />
                    </View>
                  </PressableScale>
                )}
                {showStar ? (
                  <PressableScale
                    style={[styles.actionBtn, styles.midBtn]}
                    scaleTo={0.9}
                    onPress={onToggleFavorite}
                    accessibilityRole="button"
                    accessibilityState={{ selected: !!favorite }}
                    accessibilityLabel={favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                  >
                    <View style={styles.actionInner}>
                      <Ionicons name={favorite ? 'star' : 'star-outline'} size={28} color={ACTION_BLUE} />
                    </View>
                  </PressableScale>
                ) : (
                  onMessage && (
                    <PressableScale
                      style={[styles.actionBtn, styles.midBtn]}
                      scaleTo={0.9}
                      onPress={onMessage}
                      accessibilityRole="button"
                      accessibilityLabel="Envoyer un message direct"
                    >
                      <View style={styles.actionInner}>
                        <Ionicons name="paper-plane" size={24} color={ACTION_BLUE} />
                        {PAYMENTS_ENABLED && (
                          <View style={styles.msgCoin}>
                            <CoinIcon size={12} />
                          </View>
                        )}
                      </View>
                    </PressableScale>
                  )
                )}
                {onLike && (
                  <PressableScale
                    style={styles.actionBtn}
                    scaleTo={0.9}
                    onPress={onLike}
                    accessibilityRole="button"
                    accessibilityLabel="Liker ce profil"
                  >
                    <View style={styles.actionInner}>
                      <Ionicons name="heart" size={38} color={ACTION_RED} />
                      {PAYMENTS_ENABLED && !!likeCost && (
                        <View style={styles.costBadge}>
                          <CoinIcon size={10} color={COIN_ON_GOLD} />
                          <Text style={styles.costText}>{likeCost}</Text>
                        </View>
                      )}
                    </View>
                  </PressableScale>
                )}
              </View>
            )}

            {/* Déjà en conversation : on le dit, et on propose d'y aller. */}
            {showMatchBanner && (
              <View
                style={[styles.matchBar, { paddingBottom: spacing.md + insets.bottom }]}
              >
                <View style={styles.matchHead}>
                  <View style={styles.matchIcon}>
                    <Ionicons name="chatbubbles" size={18} color={colors.textOnAccent} />
                  </View>
                  <Text style={styles.matchText} numberOfLines={2}>
                    {hasMessages ? 'Tu discutes déjà avec ' : 'Vous avez matché avec '}
                    <Text style={styles.matchName}>{profile.display_name}</Text>
                  </Text>
                </View>
                <PressableScale
                  style={styles.matchPrimary}
                  scaleTo={0.97}
                  onPress={openConversation}
                  accessibilityRole="button"
                  accessibilityLabel={
                    hasMessages
                      ? `Ouvrir la conversation avec ${profile.display_name}`
                      : `Envoyer un message à ${profile.display_name}`
                  }
                >
                  <Text style={styles.matchPrimaryText}>
                    {hasMessages ? 'Ouvrir la conversation' : 'Envoyer un message'}
                  </Text>
                </PressableScale>
                <Pressable
                  style={({ pressed }) => [styles.matchSecondary, pressed && { opacity: 0.55 }]}
                  onPress={() => setBannerDismissed(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Ignorer"
                >
                  <Text style={styles.matchSecondaryText}>Ignorer</Text>
                </Pressable>
              </View>
            )}

            <ReportModal
              visible={reporting}
              name={profile.display_name}
              onSubmit={submitReport}
              onCancel={() => setReporting(false)}
            />

            {/* Galerie plein écran : défilement, zoom, glisser pour fermer */}
            <PhotoViewer
              uris={viewerIndex === null ? null : photos.map((p) => photoUrl(p.path))}
              previews={photos.map((p) => photoUrl(p.path, 'thumb'))}
              index={viewerIndex ?? 0}
              // La fiche reprend sur la dernière photo regardée.
              onIndexChange={setPhotoIndex}
              onClose={() => setViewerIndex(null)}
            />
          </View>
        </GestureDetector>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  // Fond gris doux : les cartes blanches s'en détachent.
  page: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md + 4,
    paddingBottom: spacing.sm + 4,
    backgroundColor: colors.background,
  },
  headerName: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headerTitle: { flexShrink: 1, fontSize: 30, fontWeight: '800', color: colors.text },
  headerAge: { fontWeight: '400' },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    // Rose du thème : lisible sur le fond clair comme sur le noir.
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroller: { flex: 1 },
  photoCard: {
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
  },
  noPhoto: {
    backgroundColor: noPhotoBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noPhotoText: { fontSize: 96, color: 'rgba(255,255,255,.6)', fontWeight: '700' },
  coverDashes: {
    position: 'absolute',
    top: spacing.sm + 4,
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    gap: 6,
  },
  coverDash: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,.4)',
  },
  coverDashActive: { backgroundColor: '#ffffff' },
  // Pastille « Écrire » en bas à droite de la photo.
  writePill: {
    position: 'absolute',
    right: spacing.md,
    bottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.95)',
    ...shadows.floating,
  },
  writePillText: { fontSize: 16, fontWeight: '800', color: '#111111' },
  card: {
    marginTop: spacing.sm + 2,
    marginHorizontal: spacing.sm,
    padding: spacing.md + 4,
    borderRadius: 18,
    backgroundColor: colors.cardSolid,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: spacing.md },
  cardTitle: { fontSize: 15, fontWeight: '600', color: colors.textMuted },
  replyBtn: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: spacing.md,
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
  },
  replyText: { fontSize: 16, fontWeight: '800', color: colors.text },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  goalText: { flexShrink: 1, fontSize: 22, fontWeight: '600', color: colors.text },
  bio: { fontSize: 17, color: colors.text, lineHeight: 24 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  listRowInner: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  labeledRow: { paddingVertical: 10, gap: 6 },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowLabel: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
  listValue: { flexShrink: 1, fontSize: 17, color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipText: { fontSize: 15, fontWeight: '500', color: colors.text },
  countryValue: { fontSize: 17, color: colors.text },
  // Cartes d'action de bas de fiche, texte centré.
  actionCard: {
    marginTop: spacing.sm + 2,
    marginHorizontal: spacing.sm,
    minHeight: 64,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: 18,
    backgroundColor: colors.cardSolid,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  actionCardText: { fontSize: 17, fontWeight: '800', color: colors.text, textAlign: 'center' },
  actionCardHint: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },
  // Trois ronds blancs flottants, celui du milieu plus petit.
  actions: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 22,
  },
  actionBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#ffffff',
    ...shadows.floating,
  },
  midBtn: { width: 56, height: 56, borderRadius: 28 },
  actionInner: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  msgCoin: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  costBadge: {
    position: 'absolute',
    top: -6,
    right: -10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: COIN_COLOR,
    borderRadius: radius.full,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  costText: { color: COIN_ON_GOLD, fontSize: 11, fontWeight: '800' },
  // Bandeau « déjà en conversation » : posé en bas, par-dessus la feuille.
  matchBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    gap: spacing.sm,
    ...shadows.floating,
    shadowOffset: { width: 0, height: -6 },
  },
  matchHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: 4 },
  matchIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  matchText: { flex: 1, fontSize: 16, color: colors.text },
  matchName: { fontWeight: '800' },
  matchPrimary: {
    height: 52,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  matchPrimaryText: { fontSize: 16, fontWeight: '800', color: colors.textOnAccent },
  matchSecondary: { height: 44, alignItems: 'center', justifyContent: 'center' },
  matchSecondaryText: { fontSize: 15, fontWeight: '700', color: colors.textMuted },
});
