// Appels entrants (migration 110) : ouvre l'écran d'appel dès que quelqu'un
// m'appelle, sans qu'il faille toucher la notification.
//
// - app ouverte : abonnement temps réel aux nouvelles lignes de calls dont je
//   suis l'appelé ;
// - app rouverte pendant la sonnerie (retour au premier plan, démarrage) :
//   on relit l'appel entrant encore en train de sonner.
// App fermée, c'est la notification « Appel vidéo de … » qui ouvre l'écran
// (send-push, url /call/<id>).
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/providers/auth';
import { getRingingIncoming, type Call } from '@/services/calls';
import { realtimeChannel } from '@/services/supabase';
import { IS_EXPO_GO } from '@/utils/expoGo';

// Appels déjà ouverts sur ce téléphone : chacun ne s'ouvre qu'une fois, même
// si le temps réel, le retour au premier plan et la notification arrivent
// ensemble.
const opened = new Set<string>();

export function markCallOpened(callId: string) {
  opened.add(callId);
}

function openCall(call: Pick<Call, 'id' | 'status'>) {
  if (call.status !== 'ringing' || opened.has(call.id)) return;
  opened.add(call.id);
  router.push(`/call/${call.id}` as Href);
}

export function IncomingCallListener() {
  const { session, profile } = useAuth();
  const myId = session?.user.id;
  const ready = !!myId && !!profile?.is_onboarded && !IS_EXPO_GO;

  useEffect(() => {
    if (!ready || !myId) return;
    const check = () => {
      getRingingIncoming(myId)
        .then((c) => c && openCall(c))
        .catch(() => {});
    };
    check();
    const channel = realtimeChannel(`calls-in:${myId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'calls', filter: `callee_id=eq.${myId}` },
        (payload) => openCall(payload.new as Call),
      )
      .subscribe();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      channel.unsubscribe();
      sub.remove();
    };
  }, [ready, myId]);

  return null;
}
