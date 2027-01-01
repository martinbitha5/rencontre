import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import RNMaskedView from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View, type ViewProps } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { FullPhoto, Photo } from '@/components/Photo';
import { VerifiedBadgeButton } from '@/components/ui';
import {
  EDUCATION_OPTIONS,
  FREQUENCY_OPTIONS,
  GOAL_OPTIONS,
  HAS_CHILDREN_OPTIONS,
  goalIcon,
  interestIcon,
  labelFor,
} from '@/profileOptions';
import { colors, noPhotoBg, radius } from '@/theme';
import { ageFromBirthDate, isNewMember, presenceOf, type FeedProfile } from '@/types';
import { COUNTRIES, useMyCountry } from '@/utils/countries';

// Les types du paquet décrivent un composant de classe que les types de
// React 19 refusent en JSX : même composant, type réécrit.
const MaskedView = RNMaskedView as unknown as React.ComponentType<
  ViewProps & { maskElement: React.ReactElement }
>;

// Carte du fil Rencontres, plein écran (20/12/2026).
//
// La photo nette commence sous l'en-tête (21/12/2026) : les têtes sont
// souvent tout en haut des photos, l'en-tête et son flou les cachaient. Son
// reflet flouté remplit le haut de l'écran.
// Le bas de la photo est flouté et assombri en dégradé (verre dépoli) : le
// texte et les boutons s'y lisent sur n'importe quelle photo, sans bandeau
// opaque. Le flou est une copie floutée de la même photo, révélée par un
// masque en dégradé : rien n'est calculé en direct, la copie glisse avec la
// photo pendant le feuilletage.
//
// Chaque photo montre une facette du profil, dans cet ordre, en sautant ce
// qui n'est pas renseigné : l'essentiel (prénom, âge, ville, statut), la
// bio, les passions, les infos (intention, religion, enfants, tabac…),
// puis taille, métier et études. Le prénom et l'âge restent sur toutes.
// Les étiquettes remplissent chaque ligne avant d'en ouvrir une autre : moins
// de lignes, un prénom plus bas, une photo mieux visible (01/01/2027).
// Au-delà, les photos suivantes reviennent à l'essentiel.

export function ProfileCard({
  profile,
  onOpenDetail,
  favorite,
  onToggleFavorite,
  photoIndex = 0,
  photoPos,
  pageWidth = 0,
  topInset = 0,
  bottomInset = 0,
  full = true,
  onPhotoReady,
}: {
  profile: FeedProfile;
  // Ouvre la vue profil complète (photos, bio, infos) avant de liker.
  onOpenDetail?: () => void;
  favorite?: boolean;
  onToggleFavorite?: () => void;
  // Photo affichée (repères et facette), mise à jour au calage.
  photoIndex?: number;
  // Carte du dessus : position continue du carrousel, pilotée par le doigt
  // dans le paquet, et largeur d'une page. Les cartes en attente n'en ont pas
  // et montrent simplement leur première photo.
  photoPos?: SharedValue<number>;
  pageWidth?: number;
  // Hauteur occupée en haut par la barre d'état et l'en-tête posé sur la
  // photo, et en bas par les boutons (et la barre d'onglets sur iOS).
  topInset?: number;
  bottomInset?: number;
  // Cartes en attente : l'aperçu seul tant que la carte regardée n'a pas
  // fini de charger sa grande photo.
  full?: boolean;
  onPhotoReady?: () => void;
}) {
  const [cardH, setCardH] = useState(0);
  // Hauteur du bloc d'infos (badges, prénom, facette) : le flou et le voile
  // du bas se calent dessus pour commencer juste sous la dernière ligne.
  const [infoH, setInfoH] = useState(0);
  const photoGap = Math.round(bottomInset * PHOTO_GAP_SHARE);
  const frameTop = topInset;
  const frameH = Math.max(cardH - photoGap - frameTop, 0);
  const photos = profile.photos ?? [];
  const carousel = !!photoPos && photos.length > 1 && pageWidth > 0;
  const index = Math.min(photoIndex, Math.max(photos.length - 1, 0));
  const current = photos[index];

  const myCountry = useMyCountry();
  const otherCountry = profile.country && myCountry && profile.country !== myCountry;
  const place = profile.city_name
    ? otherCountry
      ? `${profile.city_name}, ${COUNTRIES[profile.country!].short}`
      : profile.city_name
    : '';

  const facets = buildFacets(profile, place);
  const facet = facets[index] ?? facets[0];

  // Voile du bas : il monte jusqu'au texte, reste sombre derrière lui, puis
  // s'éclaircit sous la dernière ligne pour laisser voir le reflet flouté.
  const scrimH = bottomInset + 14 + infoH + SCRIM_ABOVE_TEXT;
  const scrimLocs: [number, number, number, number] =
    infoH > 0
      ? [0, SCRIM_ABOVE_TEXT / scrimH, (SCRIM_ABOVE_TEXT + infoH) / scrimH, 1]
      : [0, 0.4, 0.6, 1];

  // Le fondu de la photo nette commence juste sous le texte.
  const textBottom = cardH - (bottomInset + FROST_BELOW_TEXT) - frameTop;
  const fadeFrom = frameH > 0 ? Math.min(Math.max(textBottom / frameH, 0.1), 0.98) : 0.9;
  // Fondu très court en haut : il efface la jointure sans toucher aux têtes.
  const fadeTop = frameH > 0 ? Math.min(TOP_FADE / frameH, 0.05) : 0;

  const sharpPhoto = carousel ? (
    <PhotoStrip
      photos={photos}
      pos={photoPos!}
      width={pageWidth}
      index={photoIndex}
      onPhotoReady={onPhotoReady}
    />
  ) : current ? (
    <FullPhoto
      path={current.path}
      style={styles.photo}
      contentPosition="top"
      full={full}
      onReady={onPhotoReady}
    />
  ) : (
    <View style={[styles.photo, styles.noPhoto]}>
      <Text style={styles.noPhotoText}>{profile.display_name?.[0]?.toUpperCase() ?? '?'}</Text>
    </View>
  );

  return (
    <View style={styles.card} onLayout={(e) => setCardH(e.nativeEvent.layout.height)}>
      {/* Fond façon Tinder (21/12/2026) : sous le cadre, la photo se
          prolonge par son propre reflet, retourné comme dans un miroir et
          flouté. Sous le prénom, on voit ainsi la suite floue de ce qui est
          juste au-dessus (le haut du corps, le décor), pas une autre partie
          de la photo. Trois copies floutées : l'une derrière le cadre (le
          fondu de la photo nette passe dessus), les deux autres retournées,
          collées au haut du cadre (sous l'en-tête) et à son bas. Chacune déborde de BLUR_PAD dans une boîte qui la
          coupe : les bords de l'image floutée, plus sombres, restent hors
          champ et la jointure du miroir est nette. */}
      {current && frameH > 0 && (
        <>
          <View style={[styles.blurClip, { top: 0, height: frameTop }]} pointerEvents="none">
            <View
              style={[
                styles.blurCopy,
                { bottom: -BLUR_PAD, height: frameH + 2 * BLUR_PAD, transform: [{ scaleY: -1 }] },
              ]}
            >
              {blurredPhoto(carousel, photos, photoPos, pageWidth, photoIndex, current.path)}
            </View>
          </View>
          <View style={[styles.blurClip, { top: frameTop, height: frameH }]} pointerEvents="none">
            <View style={[styles.blurCopy, { top: -BLUR_PAD, height: frameH + 2 * BLUR_PAD }]}>
              {blurredPhoto(carousel, photos, photoPos, pageWidth, photoIndex, current.path)}
            </View>
          </View>
          <View style={[styles.blurClip, { top: frameTop + frameH, bottom: 0 }]} pointerEvents="none">
            <View
              style={[
                styles.blurCopy,
                { top: -BLUR_PAD, height: frameH + 2 * BLUR_PAD, transform: [{ scaleY: -1 }] },
              ]}
            >
              {blurredPhoto(carousel, photos, photoPos, pageWidth, photoIndex, current.path)}
            </View>
          </View>
        </>
      )}

      {/* Cadre de la photo nette (21/12/2026). Il s'arrête à mi-hauteur
          des boutons : une photo de téléphone (3:4) est montrée sur toute sa
          hauteur, un cadre moins haut la remonte d'autant et le visage n'est
          plus au niveau du prénom. Sous la dernière ligne d'infos, la photo
          nette s'efface en fondu et laisse voir le fond flouté. */}
      {current && cardH > 0 ? (
        <MaskedView
          pointerEvents="none"
          style={[styles.photoFrame, { top: frameTop, bottom: photoGap }]}
          maskElement={
            <LinearGradient
              colors={['rgba(0,0,0,0)', '#000', '#000', 'rgba(0,0,0,0)']}
              locations={[0, fadeTop, fadeFrom, 1]}
              style={StyleSheet.absoluteFill}
            />
          }
        >
          {sharpPhoto}
        </MaskedView>
      ) : (
        <View style={[styles.photoFrame, { bottom: 0 }]}>{sharpPhoto}</View>
      )}
      <LinearGradient colors={TOP_SCRIM} style={[styles.topScrim, { height: topInset + 60 }]} pointerEvents="none" />
      {/* Voile léger du bas, façon Tinder : la photo reste claire jusqu'au
          prénom et s'assombrit juste assez derrière le texte pour le lire ;
          sous la dernière ligne, c'est le flou de la photo qui prend le
          relais, pas du noir. */}
      <LinearGradient
        colors={BOTTOM_SCRIM}
        locations={scrimLocs}
        style={[
          styles.bottomScrim,
          { height: infoH > 0 ? scrimH : '45%' },
        ]}
        pointerEvents="none"
      />

      {/* Repères de photos : petits traits arrondis, centrés sous l'en-tête,
          le trait de la photo affichée en blanc plein. */}
      {photos.length > 1 && (
        <View style={[styles.dashes, { top: topInset + 4 }]} pointerEvents="none">
          {photos.map((p, i) => (
            <View key={p.id} style={[styles.dash, i === index && styles.dashActive]} />
          ))}
        </View>
      )}

      {/* Favori, en haut à droite sous les repères. */}
      {onToggleFavorite && (
        <Pressable
          style={[styles.favoriteBtn, { top: topInset + 18 }]}
          onPress={onToggleFavorite}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
        >
          <Ionicons
            name={favorite ? 'star' : 'star-outline'}
            size={20}
            color={favorite ? colors.gold : '#ffffff'}
          />
        </Pressable>
      )}

      {/* Bas : le prénom avec le bouton du profil à sa droite, puis la
          facette de la photo affichée sur toute la largeur. */}
      <View
        style={[styles.info, { bottom: bottomInset + 14 }]}
        pointerEvents="box-none"
        onLayout={(e) => setInfoH(e.nativeEvent.layout.height)}
      >
        {facet.kind === 'main' && facet.badges.length > 0 && (
          <View style={styles.badges} pointerEvents="none">
            {facet.badges.map((b) => (
              <View key={b.label} style={styles.badge}>
                {b.dot && <View style={[styles.dot, { backgroundColor: b.dot }]} />}
                <Text style={styles.badgeText}>{b.label}</Text>
              </View>
            ))}
          </View>
        )}
        {/* Seule la flèche ouvre le profil (20/12/2026) : toucher la photo
            ne fait plus rien, un appui involontaire n'ouvre plus la fiche. */}
        <View style={styles.headRow} pointerEvents="box-none">
          <View style={styles.nameRow} pointerEvents="none">
            <Text style={styles.name} numberOfLines={1}>
              {profile.display_name}
            </Text>
            <Text style={styles.age}>{ageFromBirthDate(profile.birth_date)}</Text>
            {profile.is_verified && <VerifiedBadgeButton size={20} />}
          </View>
          {onOpenDetail && (
            <Pressable
              style={styles.openBtn}
              onPress={onOpenDetail}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Voir tout le profil de ${profile.display_name}`}
            >
              <Ionicons name="arrow-up" size={19} color="#101113" />
            </Pressable>
          )}
        </View>
        {/* La facette change avec la photo : un fondu court, pas de saut. */}
        <Animated.View
          key={`${profile.user_id}-${index}`}
          entering={FadeIn.duration(180)}
          pointerEvents="none"
        >
          <FacetBody facet={facet} />
        </Animated.View>
      </View>
    </View>
  );
}

// ---------- Facettes ----------

type Chip = {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  // Les passions ont leurs pictogrammes dans un autre jeu d'icônes.
  mci?: keyof typeof MaterialCommunityIcons.glyphMap;
};
type Facet =
  | { kind: 'main'; badges: { label: string; dot?: string }[]; lines: Chip[] }
  | { kind: 'bio'; text: string }
  | { kind: 'chips'; title: string; icon: keyof typeof Ionicons.glyphMap; chips: Chip[] };

// Libellés raccourcis sur la carte, pour tenir à plusieurs par ligne. La fiche
// complète garde le libellé entier.
const SHORT_RELIGION: Record<string, string> = {
  'Évangélique / Église de réveil': 'Évangélique',
};
const WANTS_CHILDREN_CHIP: Record<string, string> = {
  oui: 'Veut des enfants',
  non: 'Ne veut pas d’enfant',
  peut_etre: 'Enfants : peut-être',
};

// Largeur approchée d'une étiquette : texte de 12,5, icône, marges. Une
// estimation fausse ne casse rien, la ligne passe seulement plus tôt.
const chipWidth = (c: Chip) => Math.ceil(c.label.length * 7.2 + (c.icon || c.mci ? 18 : 0) + 20);

// Remplit chaque ligne jusqu'au bout avant d'en ouvrir une autre : moins de
// lignes, donc un prénom plus bas et un visage mieux visible. Les plus longues
// sont placées d'abord, les courtes comblent les vides.
function packChips(chips: Chip[], width: number): Chip[] {
  const order = new Map(chips.map((c, i) => [c, i]));
  const rows: { used: number; items: Chip[] }[] = [];
  for (const c of [...chips].sort((a, b) => chipWidth(b) - chipWidth(a))) {
    const w = chipWidth(c) + CHIP_GAP;
    const row = rows.find((x) => x.used + w <= width + CHIP_GAP);
    if (row) {
      row.items.push(c);
      row.used += w;
    } else rows.push({ used: w, items: [c] });
  }
  for (const x of rows) x.items.sort((a, b) => order.get(a)! - order.get(b)!);
  return rows.sort((a, b) => b.items.length - a.items.length).flatMap((x) => x.items);
}

function buildFacets(profile: FeedProfile, place: string): Facet[] {
  const presence = presenceOf(profile.last_active_at);
  const badges: { label: string; dot?: string }[] = [];
  if (presence) badges.push({ label: presence, dot: presence === 'En ligne' ? '#3DD67C' : '#ffb020' });
  if (isNewMember(profile.created_at)) badges.push({ label: 'Vient de s’inscrire' });

  const goal = labelFor(GOAL_OPTIONS, profile.relationship_goal);
  const mainLines: Chip[] = [];
  if (place) mainLines.push({ label: place, icon: 'location-outline' });
  if (goal) mainLines.push({ label: goal, icon: goalIcon(profile.relationship_goal) });

  const facets: Facet[] = [{ kind: 'main', badges, lines: mainLines }];

  const bio = profile.bio?.trim();
  if (bio) facets.push({ kind: 'bio', text: bio });

  const interests = profile.interests ?? [];
  if (interests.length) {
    facets.push({
      kind: 'chips',
      title: 'Passions',
      icon: 'sparkles-outline',
      chips: interests.slice(0, 8).map((i) => ({ label: i, mci: interestIcon(i) })),
    });
  }

  const lifestyle: Chip[] = [];
  if (goal) lifestyle.push({ label: goal, icon: goalIcon(profile.relationship_goal) });
  if (profile.religion) {
    lifestyle.push({ label: SHORT_RELIGION[profile.religion] ?? profile.religion, icon: 'book-outline' });
  }
  const hasKids = labelFor(HAS_CHILDREN_OPTIONS, profile.has_children);
  if (hasKids) lifestyle.push({ label: hasKids === 'Oui' ? 'A des enfants' : 'Pas d’enfant', icon: 'people-outline' });
  const wantsKids = profile.wants_children ? WANTS_CHILDREN_CHIP[profile.wants_children] : undefined;
  if (wantsKids) lifestyle.push({ label: wantsKids, icon: 'heart-outline' });
  const smoking = labelFor(FREQUENCY_OPTIONS, profile.smoking);
  if (smoking) lifestyle.push({ label: `Tabac : ${smoking.toLowerCase()}`, icon: 'flame-outline' });
  const drinking = labelFor(FREQUENCY_OPTIONS, profile.drinking);
  if (drinking) lifestyle.push({ label: `Alcool : ${drinking.toLowerCase()}`, icon: 'wine-outline' });
  if (lifestyle.length) {
    facets.push({ kind: 'chips', title: 'Habitudes et infos', icon: 'pricetag-outline', chips: lifestyle });
  }

  const basics: Chip[] = [];
  if (profile.height_cm) basics.push({ label: `${profile.height_cm} cm`, icon: 'resize-outline' });
  if (profile.job_title) basics.push({ label: profile.job_title, icon: 'briefcase-outline' });
  const education = labelFor(EDUCATION_OPTIONS, profile.education);
  if (education) basics.push({ label: education, icon: 'school-outline' });
  const languages = profile.languages ?? [];
  if (languages.length) basics.push({ label: languages.slice(0, 3).join(', '), icon: 'chatbubbles-outline' });
  if (basics.length) {
    facets.push({ kind: 'chips', title: 'En bref', icon: 'person-outline', chips: basics });
  }

  return facets;
}

function FacetBody({ facet }: { facet: Facet }) {
  const { width: screenW } = useWindowDimensions();
  const width = screenW - 2 * INFO_SIDE;
  if (facet.kind === 'main') {
    return (
      <View style={styles.lines}>
        {facet.lines.map((l) => (
          <View key={l.label} style={styles.line}>
            {l.icon && <Ionicons name={l.icon} size={15} color="#ffffff" />}
            <Text style={styles.lineText} numberOfLines={1}>
              {l.label}
            </Text>
          </View>
        ))}
      </View>
    );
  }
  if (facet.kind === 'bio') {
    return (
      <Text style={styles.bio} numberOfLines={3}>
        {facet.text}
      </Text>
    );
  }
  return (
    <View style={styles.lines}>
      <View style={styles.line}>
        <Ionicons name={facet.icon} size={14} color="#ffffff" />
        <Text style={styles.facetTitle}>{facet.title}</Text>
      </View>
      <View style={styles.chips}>
        {packChips(facet.chips, width).map((c) => (
          <View key={c.label} style={styles.chip}>
            {c.icon && <Ionicons name={c.icon} size={13} color="#ffffff" />}
            {c.mci && <MaterialCommunityIcons name={c.mci} size={13} color="#ffffff" />}
            <Text style={styles.chipText} numberOfLines={1}>
              {c.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// Copie floutée de la photo affichée (ou de la bande en carrousel), qui
// remplit la boîte où on la pose.
function blurredPhoto(
  carousel: boolean,
  photos: { id: string; path: string }[],
  pos: SharedValue<number> | undefined,
  width: number,
  index: number,
  path: string,
) {
  return carousel && pos ? (
    <PhotoStrip photos={photos} pos={pos} width={width} index={index} blur />
  ) : (
    <Photo
      path={path}
      style={styles.photo}
      contentFit="cover"
      contentPosition="top"
      blurRadius={FROST_BLUR}
    />
  );
}

// Bande de photos côte à côte, décalée selon la position du carrousel : la
// photo glisse sous le doigt et la suivante arrive déjà visible. La variante
// floutée sert au verre dépoli du bas, elle suit exactement la nette.
function PhotoStrip({
  photos,
  pos,
  width,
  index,
  blur,
  onPhotoReady,
}: {
  photos: { id: string; path: string }[];
  pos: SharedValue<number>;
  width: number;
  index: number;
  blur?: boolean;
  onPhotoReady?: () => void;
}) {
  const stripStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -pos.value * width }],
  }));
  // Économie de données : on ne télécharge que la photo affichée, puis la
  // suivante, prête pour le glissement. Les précédentes restent montées :
  // elles sont déjà en cache. La grande version de la suivante attend que
  // celle qu'on regarde soit arrivée : elle a tout le réseau pour elle.
  const [ready, setReady] = useState<Record<string, true>>({});
  const currentReady = !!ready[photos[index]?.id ?? ''];
  const reach = index + 1;
  return (
    <Animated.View style={[styles.strip, { width: width * photos.length }, stripStyle]}>
      {photos.map((p, i) =>
        i <= reach ? (
          blur ? (
            <Photo
              key={p.id}
              path={p.path}
              style={{ width, height: '100%' }}
              contentFit="cover"
              contentPosition="top"
              blurRadius={FROST_BLUR}
            />
          ) : (
            <FullPhoto
              key={p.id}
              path={p.path}
              style={{ width, height: '100%' }}
              contentPosition="top"
              full={i <= index || currentReady}
              priority={i === index ? 'high' : 'normal'}
              onReady={() => {
                setReady((m) => (m[p.id] ? m : { ...m, [p.id]: true }));
                if (i === index) onPhotoReady?.();
              }}
            />
          )
        ) : (
          <View key={p.id} style={{ width, height: '100%' }} />
        ),
      )}
    </Animated.View>
  );
}

// Verre dépoli (21/12/2026, calé sur Tinder) : en bas, le flou ne commence
// qu'à la dernière ligne d'infos (la distance, la ville) et ne couvre que
// la zone des boutons et de la barre d'onglets ; avant, il montait sur 60 %
// de la carte et noyait le visage.
const FROST_BELOW_TEXT = 14;
// Part de la zone du bas (boutons, barre d'onglets) laissée sous la photo.
const PHOTO_GAP_SHARE = 0.55;
// Fondu du haut de la photo nette vers son reflet, sous l'en-tête.
const TOP_FADE = 10;
// Le voile sombre démarre un peu au-dessus du bloc d'infos.
const SCRIM_ABOVE_TEXT = 70;
// Le flou part de la miniature (31/12/2026) : bien plus légère, elle ne
// retarde pas la photo nette. Rayon réduit d'autant, 400 pixels au lieu de
// 1440, pour garder le même rendu.
const FROST_BLUR = 8;
// Débord des copies floutées du fond, coupé par leur boîte.
const BLUR_PAD = 24;
// Écart entre les étiquettes, et marge de chaque côté du bloc de texte.
const CHIP_GAP = 6;
const INFO_SIDE = 18;

const TOP_SCRIM = ['rgba(0, 0, 0, 0.45)', 'rgba(0, 0, 0, 0)'] as const;
const BOTTOM_SCRIM = [
  'rgba(0, 0, 0, 0)',
  'rgba(0, 0, 0, 0.32)',
  'rgba(0, 0, 0, 0.3)',
  'rgba(0, 0, 0, 0.12)',
] as const;

const TEXT_SHADOW = {
  textShadowColor: 'rgba(0,0,0,.35)',
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 4,
};

const styles = StyleSheet.create({
  card: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#101113',
  },
  photo: { ...StyleSheet.absoluteFill },
  noPhoto: {
    backgroundColor: noPhotoBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noPhotoText: { fontSize: 96, color: 'rgba(255,255,255,.6)', fontWeight: '700' },
  photoFrame: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  blurClip: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  blurCopy: { position: 'absolute', left: 0, right: 0 },
  topScrim: { position: 'absolute', top: 0, left: 0, right: 0 },
  bottomScrim: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  strip: { position: 'absolute', top: 0, bottom: 0, left: 0, flexDirection: 'row' },
  dashes: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  dash: { width: 22, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,.4)' },
  dashActive: { backgroundColor: '#ffffff' },
  favoriteBtn: {
    position: 'absolute',
    right: 14,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    position: 'absolute',
    left: INFO_SIDE,
    right: INFO_SIDE,
    gap: 6,
  },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 2 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ffffff',
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  badgeText: { color: '#101113', fontSize: 12, fontWeight: '800' },
  nameRow: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  name: { color: '#ffffff', fontSize: 27, fontWeight: '700', flexShrink: 1, ...TEXT_SHADOW },
  age: { color: '#ffffff', fontSize: 25, fontWeight: '400', ...TEXT_SHADOW },
  lines: { gap: 6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  lineText: { color: '#ffffff', fontSize: 14, fontWeight: '500', flexShrink: 1, ...TEXT_SHADOW },
  bio: { color: '#ffffff', fontSize: 14, lineHeight: 19, fontWeight: '500', ...TEXT_SHADOW },
  facetTitle: { color: '#ffffff', fontSize: 13, fontWeight: '600', ...TEXT_SHADOW },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: CHIP_GAP },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(16,17,19,.72)',
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: '100%',
  },
  chipText: { color: '#ffffff', fontSize: 12.5, fontWeight: '600', flexShrink: 1 },
  openBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
