// Dossier partenaire : dépôt, correction après refus, coordonnées une fois
// validé ; écrans d'attente, de suspension et de nouveau mot de passe.
import { useEffect, useRef } from 'react';
import {
  FormMsg, Summary, authError, rpc, rpcError, supabase, useFormState, val, type Partner,
} from './shared';

// Champs validés par l'équipe : figés une fois le dossier accepté.
const LOCKED = ['venue_name', 'venue_type', 'country', 'city', 'expected_guests'];

export type ApplyMode = 'new' | 'pending' | 'rejected' | 'approved';

export function ApplyForm({ partner, mode, onSaved, onCancel }: {
  partner: Partner | null; mode: ApplyMode; onSaved: (p: Partner) => void; onCancel: () => void;
}) {
  const form = useRef<HTMLFormElement>(null);
  const { msg, say, busy, setBusy } = useFormState();
  const approved = mode === 'approved';

  // Pré-remplit le formulaire avec le dossier existant.
  useEffect(() => {
    const f = form.current;
    if (!f) return;
    f.reset();
    for (const [k, v] of Object.entries(partner || {})) {
      const el = f.elements.namedItem(k) as HTMLInputElement | null;
      if (el && 'value' in el && v !== null && v !== undefined) el.value = String(v);
    }
    say('');
  }, [partner, mode]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    const g = (k: string) => val(f, k);
    if (!approved) {
      if (g('venue_name').length < 2) return say('Indiquez le nom du lieu ou de la marque.', 'err');
      if (!g('venue_type')) return say('Choisissez le type de lieu.', 'err');
      if (g('city').length < 2) return say('Indiquez la ville.', 'err');
    }
    if (g('contact_name').length < 2) return say('Indiquez le nom du responsable.', 'err');
    if (g('phone').replace(/\D/g, '').length < 6) return say('Indiquez un numéro de téléphone joignable.', 'err');
    const guests = parseInt(g('expected_guests'), 10);

    setBusy(true);
    try {
      const saved = await rpc<Partner>('partner_apply', {
        p_venue_name: g('venue_name'), p_venue_type: g('venue_type'), p_country: g('country'),
        p_city: g('city'), p_contact_name: g('contact_name'), p_phone: g('phone'),
        p_address: g('address') || null, p_website: g('website') || null,
        p_description: g('description') || null,
        p_expected_guests: Number.isFinite(guests) && guests > 0 ? guests : null,
      });
      setBusy(false);
      onSaved(saved);
    } catch (err) {
      setBusy(false);
      say(rpcError(err), 'err');
    }
  }

  const lock = (k: string) => approved && LOCKED.includes(k);

  return (
    <section id="view-apply">
      <form className="box" id="f-apply" noValidate ref={form} onSubmit={onSubmit}>
        <h2 id="apply-title">{approved ? 'Mes coordonnées' : 'Votre dossier partenaire'}</h2>
        <p className="sub" id="apply-sub">{approved
          ? 'Le lieu reste tel que validé par l’équipe. Vous pouvez mettre à jour vos coordonnées.'
          : "Parlez-nous de votre lieu ou de votre marque. L'équipe Zola vérifie chaque dossier et vous répond sous 48 h ouvrées."}</p>
        {mode === 'rejected' && (
          <div className="note err" id="apply-note">{`Votre dossier n'a pas été retenu${partner?.review_note ? ` : ${partner.review_note}` : '.'} Vous pouvez le corriger et le renvoyer.`}</div>
        )}
        <div className="grid2">
          <label className="field">Nom du lieu ou de la marque <input type="text" name="venue_name" required minLength={2} maxLength={100} placeholder="Le Bar Matonge" disabled={lock('venue_name')} /></label>
          {' '}
          <label className="field">
            Type{' '}
            <select name="venue_type" required disabled={lock('venue_type')}>
              <option value="">Choisir</option>
              <option value="bar">Bar, lounge</option>
              <option value="restaurant">Restaurant</option>
              <option value="club">Boîte de nuit</option>
              <option value="hotel">Hôtel</option>
              <option value="salle">Salle de fêtes</option>
              <option value="marque">Marque, entreprise</option>
              <option value="organisateur">Organisateur d'événements</option>
              <option value="autre">Autre</option>
            </select>
          </label>
          {' '}
          <label className="field">
            Pays{' '}
            <select name="country" required disabled={lock('country')}>
              <option value="CD">RDC</option>
              <option value="CG">Congo-Brazzaville</option>
            </select>
          </label>
          {' '}
          <label className="field">Ville <input type="text" name="city" required minLength={2} maxLength={60} placeholder="Kinshasa" disabled={lock('city')} /></label>
          {' '}
          <label className="field">Adresse <span className="opt">facultatif</span> <input type="text" name="address" maxLength={200} placeholder="Avenue, commune" /></label>
          {' '}
          <label className="field">Public habituel par soirée <span className="opt">facultatif</span> <input type="number" name="expected_guests" min={1} max={100000} inputMode="numeric" placeholder="150" disabled={lock('expected_guests')} /></label>
          {' '}
          <label className="field">Nom du responsable <input type="text" name="contact_name" required minLength={2} maxLength={80} autoComplete="name" /></label>
          {' '}
          <label className="field">Téléphone ou WhatsApp <input type="tel" name="phone" required minLength={6} maxLength={30} autoComplete="tel" placeholder="+243 ou +242" /></label>
        </div>
        <label className="field">Site web ou réseau social <span className="opt">facultatif</span> <input type="text" name="website" maxLength={200} placeholder="instagram.com/votrelieu" /></label>
        {' '}
        <label className="field">
          Présentation <span className="opt">facultatif</span>{' '}
          <textarea name="description" maxLength={1000} placeholder="Votre lieu, votre public, le genre de soirées que vous imaginez avec Zola." />
        </label>
        <div className="foot">
          <button className="btn lg" type="submit" id="apply-btn" disabled={busy}>{approved ? 'Enregistrer' : (partner ? 'Renvoyer mon dossier' : 'Envoyer mon dossier')}</button>
          {' '}
          {partner && mode !== 'rejected' && <button className="link" type="button" id="apply-cancel" disabled={busy} onClick={onCancel}>Annuler</button>}
        </div>
        <FormMsg msg={msg} />
      </form>
    </section>
  );
}

export function Pending({ partner, onEdit }: { partner: Partner; onEdit: () => void }) {
  return (
    <section id="view-pending">
      <div className="box">
        <span className="status pending">En cours d'examen</span>
        <h2 style={{ marginTop: '12px' }}>Merci, votre dossier est bien arrivé</h2>
        <p className="sub">L'équipe Zola l'examine et vous répond sous 48 h ouvrées, en général par téléphone ou WhatsApp. Dès qu'il est validé, cette page devient votre espace partenaire : vos soirées, leurs affiches et leurs chiffres.</p>
        <div id="pending-summary"><Summary p={partner} /></div>
        <div className="foot"><button className="btn ghost" type="button" id="btn-edit-pending" onClick={onEdit}>Modifier mon dossier</button></div>
      </div>
    </section>
  );
}

export function Suspended({ partner }: { partner: Partner }) {
  return (
    <section id="view-suspended">
      <div className="box">
        <span className="status suspended">Partenariat suspendu</span>
        <h2 style={{ marginTop: '12px' }}>Votre espace partenaire est suspendu</h2>
        <p className="sub" id="suspended-note">{partner.review_note || ''}</p>
        <p className="sub">Pour en parler, écrivez à <a href="mailto:partenaires@zola-rdc.com">partenaires@zola-rdc.com</a>.</p>
      </div>
    </section>
  );
}

/** Nouveau mot de passe, après le lien reçu par e-mail. */
export function Recovery({ onDone }: { onDone: () => void }) {
  const { msg, say, busy, setBusy } = useFormState();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    const password = (f.elements.namedItem('password') as HTMLInputElement).value;
    if (password.length < 8) return say('Mot de passe trop court : 8 caractères au moins.', 'err');
    if (password !== (f.elements.namedItem('password2') as HTMLInputElement).value) return say('Les deux mots de passe ne correspondent pas.', 'err');
    setBusy(true);
    const { error } = await supabase().auth.updateUser({ password });
    setBusy(false);
    if (error) return say(/same/i.test(error.message) ? 'Choisissez un mot de passe différent de l’ancien.' : authError(error), 'err');
    history.replaceState(null, '', '/partenaires');
    onDone();
  }

  return (
    <section id="view-recovery">
      <form className="box" id="f-recovery" noValidate onSubmit={onSubmit}>
        <h2>Nouveau mot de passe</h2>
        <p className="sub">Choisissez le mot de passe de votre espace partenaire.</p>
        <div className="grid2">
          <label className="field">Nouveau mot de passe <input type="password" name="password" autoComplete="new-password" required minLength={8} maxLength={72} /></label>
          {' '}
          <label className="field">Confirmer <input type="password" name="password2" autoComplete="new-password" required minLength={8} maxLength={72} /></label>
        </div>
        <div className="foot"><button className="btn lg" type="submit" disabled={busy}>Enregistrer</button></div>
        <FormMsg msg={msg} />
      </form>
    </section>
  );
}
