// Inscription et connexion : carte plein écran, photo et avantages à gauche,
// formulaires à droite (créer un compte, code de confirmation, se connecter,
// mot de passe oublié).
import { useState } from 'react';
import {
  FormMsg, HOME, PasswordInput, authError, emailOk, supabase, useFormState, val,
} from './shared';

type AuthView = 'signup' | 'code' | 'login' | 'forgot';

const ALREADY = 'Cette adresse a déjà un compte Zola. Connectez-vous, ou choisissez « Mot de passe oublié » si vous vous connectez à l’app par code.';

const TICK = (
  <i>
    <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12l5 5 9-10" />
    </svg>
  </i>
);

// Jauge de solidité du mot de passe à l'inscription (indicative).
const LEVELS: [string, string, string][] = [
  ['0%', 'var(--danger)', '8 caractères au moins, mêlez lettres et chiffres.'],
  ['25%', 'var(--danger)', 'Trop faible.'],
  ['50%', 'var(--warn)', 'Correct.'],
  ['75%', 'var(--ok)', 'Solide.'],
  ['100%', 'var(--ok)', 'Très solide.'],
];
function strength(p: string) {
  let score = 0;
  if (p.length >= 8) score++;
  if (p.length >= 12) score++;
  if (/[a-z]/i.test(p) && /\d/.test(p)) score++;
  if (/[^a-z0-9]/i.test(p) || (/[a-z]/.test(p) && /[A-Z]/.test(p))) score++;
  const [width, background, text] = p ? LEVELS[p.length < 8 ? 1 : Math.max(score, 1)] : LEVELS[0];
  const left = 8 - p.length;
  return { width, background, hint: p && p.length < 8 ? `Encore ${left} caractère${left > 1 ? 's' : ''}.` : text };
}

export default function Auth({ initial, onSignedIn }: { initial: 'signup' | 'login'; onSignedIn: () => void }) {
  const [view, setView] = useState<AuthView>(initial);
  const [pendingEmail, setPendingEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const signup = useFormState();
  const code = useFormState();
  const login = useFormState();
  const forgot = useFormState();
  const meter = strength(password);

  function go(next: AuthView) {
    for (const f of [signup, code, login, forgot]) f.say('');
    setView(next);
  }

  async function onSignup(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const email = val(form, 'email').toLowerCase();
    const pw = (form.elements.namedItem('password') as HTMLInputElement).value;
    const pw2 = (form.elements.namedItem('password2') as HTMLInputElement).value;
    if (!emailOk(email)) return signup.say('Adresse e-mail invalide.', 'err');
    if (pw.length < 8) return signup.say('Mot de passe trop court : 8 caractères au moins.', 'err');
    if (pw !== pw2) return signup.say('Les deux mots de passe ne correspondent pas.', 'err');

    signup.setBusy(true);
    signup.say('Création du compte…');
    const { data, error } = await supabase().auth.signUp({ email, password: pw, options: { emailRedirectTo: HOME() } });
    signup.setBusy(false);
    if (error) return signup.say(/already registered|already exists/i.test(error.message) ? ALREADY : authError(error), 'err');
    // Adresse déjà inscrite : Supabase ne le dit pas, mais renvoie un compte
    // sans identité (protection contre l'énumération des adresses).
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) return signup.say(ALREADY, 'err');
    if (data.session) return onSignedIn();
    setPendingEmail(email);
    go('code');
  }

  async function onCode(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const token = val(e.currentTarget, 'code').replace(/\s/g, '');
    if (!/^\d{6,10}$/.test(token)) return code.say('Saisissez le code à 6 chiffres reçu par e-mail.', 'err');
    code.setBusy(true);
    const { error } = await supabase().auth.verifyOtp({ email: pendingEmail, token, type: 'signup' });
    code.setBusy(false);
    if (error) return code.say(authError(error), 'err');
    onSignedIn();
  }

  async function resend() {
    if (!pendingEmail) return;
    const { error } = await supabase().auth.resend({ type: 'signup', email: pendingEmail, options: { emailRedirectTo: HOME() } });
    code.say(error ? authError(error) : 'Un nouveau code est parti.', error ? 'err' : 'ok');
  }

  async function onLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const email = val(form, 'email').toLowerCase();
    const pw = (form.elements.namedItem('password') as HTMLInputElement).value;
    if (!emailOk(email) || !pw) return login.say('Indiquez votre adresse et votre mot de passe.', 'err');
    login.setBusy(true);
    const { error } = await supabase().auth.signInWithPassword({ email, password: pw });
    login.setBusy(false);
    if (error) {
      if (/email not confirmed/i.test(error.message)) {
        setPendingEmail(email);
        await supabase().auth.resend({ type: 'signup', email, options: { emailRedirectTo: HOME() } });
        go('code');
        return code.say("Votre adresse n'était pas confirmée : un nouveau code vient de partir.", 'ok');
      }
      return login.say(authError(error), 'err');
    }
    onSignedIn();
  }

  async function onForgot(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = val(e.currentTarget, 'email').toLowerCase();
    if (!emailOk(email)) return forgot.say('Adresse e-mail invalide.', 'err');
    forgot.setBusy(true);
    const { error } = await supabase().auth.resetPasswordForEmail(email, { redirectTo: HOME() });
    forgot.setBusy(false);
    // Même réponse que l'adresse existe ou non.
    if (error && /rate limit|too many/i.test(error.message)) return forgot.say(authError(error), 'err');
    forgot.say('Si un compte existe pour cette adresse, un lien vient de partir. Pensez à regarder dans les indésirables.', 'ok');
  }

  const signupTab = view === 'signup' || view === 'code';

  return (
    <section id="view-auth">
      <div className="auth">
        <aside className="auth-side">
          <img src="/img/scene-soiree-928.webp" srcSet="/img/scene-soiree-560.webp 560w, /img/scene-soiree-928.webp 928w" sizes="(max-width: 900px) 100vw, 460px" width="928" height="1160" decoding="async" alt="" />
          <div className="auth-side-in">
            <span className="kicker light">Espace partenaire</span>
            <h1 id="auth-side-title">Vos soirées, pleines de rencontres.</h1>
            <p>Bars, restaurants, salles et marques de Kinshasa à Brazzaville organisent leurs soirées avec Zola.</p>
            <ul className="auth-perks">
              <li>{TICK}<span><b>Une affiche, un QR code.</b> Posée à l'entrée, vos invités la scannent avec l'app.</span></li>
              <li>{TICK}<span><b>Des gens qui se parlent.</b> Sur place, Zola montre qui est dans la salle.</span></li>
              <li>{TICK}<span><b>Vos chiffres en direct.</b> Entrées, likes et matchs, heure par heure.</span></li>
            </ul>
          </div>
        </aside>
        <div className="auth-card">
          <div className="tabs" role="tablist">
            <button type="button" role="tab" id="tab-signup" className={signupTab ? 'on' : ''} onClick={() => go('signup')}>Créer un compte</button>
            {' '}
            <button type="button" role="tab" id="tab-login" className={signupTab ? '' : 'on'} onClick={() => go('login')}>Se connecter</button>
          </div>

          {view === 'signup' && (
            <form id="f-signup" noValidate onSubmit={onSignup}>
              <h2 className="auth-title">Créez votre compte partenaire</h2>
              <p className="sub">Gratuit. Votre dossier est ensuite validé par l'équipe Zola sous 48 h ouvrées.</p>
              <label className="field">Adresse e-mail professionnelle <input type="email" name="email" autoComplete="email" required maxLength={254} placeholder="contact@votrelieu.com" autoFocus /></label>
              {' '}
              <label className="field">
                Mot de passe{' '}
                <PasswordInput name="password" autoComplete="new-password" required minLength={8} maxLength={72} placeholder="8 caractères au moins"
                  value={password} onChange={(e) => setPassword(e.target.value)} />
                {' '}
                <span className="meter" aria-hidden="true"><i style={{ width: meter.width, background: meter.background }} /></span>
                {' '}
                <small className="help" id="pw-hint">{meter.hint}</small>
              </label>
              {' '}
              <label className="field">
                Confirmer le mot de passe{' '}
                <PasswordInput name="password2" autoComplete="new-password" required minLength={8} maxLength={72} />
              </label>
              {' '}
              <button className="btn lg full" type="submit" disabled={signup.busy}>Créer mon compte</button>
              <FormMsg msg={signup.msg} />
              <p className="switch">Déjà partenaire ? <button className="link" type="button" onClick={() => go('login')}>Se connecter</button></p>
              <p className="legal-note">En créant un compte, vous acceptez les <a href="/conditions">conditions d'utilisation</a>. Vos données servent à gérer votre partenariat, voir la <a href="/confidentialite">politique de confidentialité</a>.</p>
            </form>
          )}

          {view === 'code' && (
            <form id="f-code" noValidate onSubmit={onCode}>
              <div className="mail-ico" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="4" width="20" height="16" rx="3" />
                  <path d="M2 7l10 7 10-7" />
                </svg>
              </div>
              <h2 className="auth-title">Confirmez votre adresse</h2>
              <p className="sub">Un e-mail vient de partir vers <b id="code-email">{pendingEmail}</b>. Saisissez le code à 6 chiffres qu'il contient, ou touchez son bouton « Confirmer mon adresse ».</p>
              <label className="field">Code reçu par e-mail <input className="code-input" type="text" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={10} required placeholder="000000" autoFocus /></label>
              {' '}
              <button className="btn lg full" type="submit" disabled={code.busy}>Valider</button>
              <FormMsg msg={code.msg} />
              <p className="switch">Rien reçu ? Regardez dans les indésirables, ou <button className="link" type="button" id="btn-resend" disabled={code.busy} onClick={resend}>renvoyez le code</button>.</p>
            </form>
          )}

          {view === 'login' && (
            <form id="f-login" noValidate onSubmit={onLogin}>
              <h2 className="auth-title">Bon retour parmi nous</h2>
              <p className="sub">Connectez-vous pour suivre vos soirées et leurs chiffres.</p>
              <label className="field">Adresse e-mail <input type="email" name="email" autoComplete="username" required maxLength={254} placeholder="contact@votrelieu.com" autoFocus
                value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} /></label>
              {' '}
              <label className="field">
                <span className="row-label">Mot de passe <button className="link small" type="button" id="btn-forgot" onClick={() => go('forgot')}>Mot de passe oublié ?</button></span>
                {' '}
                <PasswordInput name="password" autoComplete="current-password" required maxLength={72} />
              </label>
              {' '}
              <button className="btn lg full" type="submit" disabled={login.busy}>Se connecter</button>
              <FormMsg msg={login.msg} />
              <p className="switch">Pas encore partenaire ? <button className="link" type="button" onClick={() => go('signup')}>Créer un compte</button></p>
            </form>
          )}

          {view === 'forgot' && (
            <form id="f-forgot" noValidate onSubmit={onForgot}>
              <h2 className="auth-title">Mot de passe oublié</h2>
              <p className="sub">Indiquez l'adresse de votre compte. Vous recevrez un lien pour choisir un nouveau mot de passe, valable 10 minutes.</p>
              <label className="field">Adresse e-mail <input type="email" name="email" autoComplete="username" required maxLength={254} defaultValue={loginEmail} autoFocus /></label>
              {' '}
              <button className="btn lg full" type="submit" disabled={forgot.busy}>Recevoir le lien</button>
              <FormMsg msg={forgot.msg} />
              <p className="switch"><button className="link" type="button" id="btn-back-login" onClick={() => go('login')}>Retour à la connexion</button></p>
            </form>
          )}

          <p className="help-line">Une question ? <a href="mailto:partenaires@zola-rdc.com">partenaires@zola-rdc.com</a></p>
        </div>
      </div>
    </section>
  );
}
