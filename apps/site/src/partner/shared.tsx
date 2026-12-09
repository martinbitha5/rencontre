// Outils communs de l'espace partenaire : client Supabase, messages
// d'erreur, petits composants de formulaire.
import { useState, type ReactNode } from 'react';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from '../lib/supabase-public.js';

// Créé dans le navigateur seulement (la page est pré-rendue sans session).
let client: ReturnType<typeof createClient> | null = null;
export const supabase = () => (client ??= createClient(SUPABASE_URL, SUPABASE_KEY));

export const HOME = () => `${location.origin}/partenaires`;

export const num = (n: unknown) => Number(n || 0).toLocaleString('fr-FR');
export const fmtDate = (iso: string) => new Date(iso).toLocaleString('fr-FR', {
  weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
});
export const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

/** Valeur d'un champ de formulaire, sans espaces autour. */
export const val = (form: HTMLFormElement, name: string) =>
  String((form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? '').trim();

export function authError(error: { message?: string } | null) {
  const m = String(error?.message || '');
  if (/invalid login credentials/i.test(m)) return 'Adresse ou mot de passe incorrect.';
  if (/email not confirmed/i.test(m)) return "Votre adresse n'est pas encore confirmée : saisissez le code reçu par e-mail.";
  if (/rate limit|too many/i.test(m)) return 'Trop de tentatives. Réessayez dans quelques minutes.';
  if (/password.*(short|at least|weak)/i.test(m)) return 'Mot de passe trop faible : 8 caractères au moins.';
  if (/expired|invalid/i.test(m)) return 'Code invalide ou expiré. Vérifiez le code ou demandez-en un autre.';
  return 'Une erreur est survenue. Réessayez dans un instant.';
}

export function rpcError(error: { message?: string } | null) {
  const m = String(error?.message || '');
  if (m.includes('too_many_pending')) return 'Vous avez déjà 5 demandes en attente. Attendez la réponse de l’équipe.';
  if (m.includes('invalid_date')) return 'La date de début est déjà passée.';
  if (m.includes('partner_not_approved')) return 'Votre dossier doit être validé avant cette action.';
  if (m.includes('partner_suspended')) return 'Votre partenariat est suspendu.';
  if (m.includes('check constraint')) return 'Un champ est trop court ou trop long. Vérifiez le formulaire.';
  return 'Enregistrement impossible. Réessayez dans un instant.';
}

export async function rpc<T = any>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().rpc(name, args);
  if (error) throw error;
  return data as T;
}

export type Msg = { text: string; tone?: '' | 'ok' | 'err' };

/** Message sous un formulaire (« msg », « msg ok », « msg err »). */
export function FormMsg({ msg }: { msg: Msg }) {
  return <p className={msg.tone ? `msg ${msg.tone}` : 'msg'} role="status" aria-live="polite">{msg.text}</p>;
}

/** État d'un formulaire : message affiché et boutons bloqués pendant l'envoi. */
export function useFormState() {
  const [msg, setMsg] = useState<Msg>({ text: '' });
  const [busy, setBusy] = useState(false);
  const say = (text: string, tone: Msg['tone'] = '') => setMsg({ text, tone });
  return { msg, say, busy, setBusy };
}

const EYE = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

/** Champ mot de passe avec l'œil pour l'afficher ou le masquer. */
export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="pw">
      <input {...props} type={visible ? 'text' : 'password'} />
      <button className={visible ? 'eye on' : 'eye'} type="button" aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
        onClick={() => setVisible(!visible)}>{EYE}</button>
    </span>
  );
}

export const TYPES: Record<string, string> = {
  bar: 'Bar, lounge', restaurant: 'Restaurant', club: 'Boîte de nuit', hotel: 'Hôtel',
  salle: 'Salle de fêtes', marque: 'Marque, entreprise', organisateur: "Organisateur d'événements", autre: 'Autre',
};
export const COUNTRIES: Record<string, string> = { CD: 'RDC', CG: 'Congo-Brazzaville' };

export type Partner = {
  venue_name: string; venue_type: string; country: string; city: string; address?: string | null;
  contact_name: string; phone: string; website?: string | null; description?: string | null;
  expected_guests?: number | null; status: 'pending' | 'approved' | 'rejected' | 'suspended'; review_note?: string | null;
};

/** Récapitulatif du dossier (attente et « Mon dossier »). */
export function Summary({ p }: { p: Partner }) {
  const rows: [string, ReactNode][] = ([
    ['Lieu', `${p.venue_name} (${TYPES[p.venue_type] || p.venue_type})`],
    ['Ville', `${p.city}, ${COUNTRIES[p.country] || p.country}`],
    ['Adresse', p.address],
    ['Responsable', p.contact_name],
    ['Téléphone', p.phone],
    ['Site', p.website],
    ['Public habituel', p.expected_guests ? `${num(p.expected_guests)} personnes` : null],
    ['Présentation', p.description],
  ] as [string, ReactNode][]).filter(([, v]) => v);
  return (
    <div className="note info" style={{ color: 'var(--text)' }}>
      {rows.map(([k, v]) => <div key={k}><b>{`${k} : `}</b>{v}</div>)}
    </div>
  );
}
