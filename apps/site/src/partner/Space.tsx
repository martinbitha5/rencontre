// Espace partenaire validé : ses soirées (chiffres, affiche, QR), ses
// demandes de soirée, son dossier. Le partenaire ne voit que des chiffres
// agrégés, jamais qui est venu (RPC partner_*, migration 103).
import { useCallback, useEffect, useRef, useState } from 'react';
import { drawEventPoster, drawQrOnly, posterFileName } from '../lib/event-poster.js';
import { FormMsg, Summary, fmtDate, num, rpc, rpcError, useFormState, val, type Partner } from './shared';

type Tab = 'events' | 'request' | 'profile';

type EventNumbers = {
  entries?: number; matches?: number; likes?: number; verified?: number; revenue?: number;
  by_hour?: { hour: string; n: number }[];
};
type PartnerEvent = {
  id: string; name: string; price: number; currency: string; ends_at?: string | null;
  open: boolean; qr_token: string; numbers?: EventNumbers;
};
type EventRequest = {
  id: string; name: string; starts_at: string; price: number; currency: string;
  expected_guests?: number | null; status: string; admin_note?: string | null;
};

function saveCanvas(canvas: HTMLCanvasElement, filename: string) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }, 'image/png');
}

function HourBars({ byHour }: { byHour?: EventNumbers['by_hour'] }) {
  if (!byHour?.length) return null;
  const max = Math.max(...byHour.map((x) => x.n));
  const label = (iso: string) => `${new Date(`${iso}Z`).getUTCHours()} h`;
  return (
    <>
      <div className="bars" title="Entrées par heure">
        {byHour.map((x) => (
          <i key={x.hour} style={{ height: `${Math.max(4, Math.round((x.n / max) * 100))}%` }} title={`${label(x.hour)} : ${x.n} entrée(s)`} />
        ))}
      </div>
      <div className="bars-legend"><span>{label(byHour[0].hour)}</span><span>Entrées par heure</span><span>{label(byHour[byHour.length - 1].hour)}</span></div>
    </>
  );
}

function EventCard({ ev }: { ev: PartnerEvent }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const n = ev.numbers || {};
  const entry = ev.price > 0 ? `Entrée ${num(ev.price)} ${ev.currency}` : 'Entrée libre';
  const info = ev.ends_at ? `${entry} · Jusqu'au ${fmtDate(ev.ends_at)}` : entry;

  useEffect(() => {
    if (canvas.current) drawEventPoster(canvas.current, { title: ev.name, info, token: ev.qr_token });
  }, [ev.name, info, ev.qr_token]);

  const downloadPoster = async () => {
    await drawEventPoster(canvas.current, { title: ev.name, info, token: ev.qr_token });
    saveCanvas(canvas.current, `affiche-${posterFileName(ev.name)}.png`);
  };
  const downloadQr = async () => {
    const qr = document.createElement('canvas');
    await drawQrOnly(qr, ev.qr_token);
    saveCanvas(qr, `qr-${posterFileName(ev.name)}.png`);
  };

  return (
    <div className="ev">
      <div className="ev-top">
        <div className="t"><b>{ev.name}</b><small>{info}</small></div>
        <span className={`status ${ev.open ? 'open' : 'closed'}`}>{ev.open ? 'Accès ouvert' : 'Terminée'}</span>
      </div>
      <div className="kpis">
        <div className="kpi"><b>{num(n.entries)}</b><span>Entrées</span></div>
        <div className="kpi"><b>{num(n.matches)}</b><span>Matchs sur place</span></div>
        <div className="kpi"><b>{num(n.likes)}</b><span>Likes échangés</span></div>
        <div className="kpi"><b>{num(n.verified)}</b><span>Profils vérifiés</span></div>
      </div>
      {n.revenue > 0 && <p className="sub">{`Entrées réglées en ligne : ${num(n.revenue)} ${ev.currency}.`}</p>}
      <HourBars byHour={n.by_hour} />
      <div className="poster-wrap">
        <canvas ref={canvas} aria-label="Aperçu de l'affiche" />
        <div>
          <h3>Affiche et code QR</h3>
          <p className="sub">À poser à l'entrée. Vos invités scannent le code avec l'app Zola pour entrer dans la soirée.</p>
          <div className="btn-row">
            <button className="btn sm" type="button" onClick={downloadPoster}>Télécharger l'affiche</button>
            <button className="btn ghost sm" type="button" onClick={downloadQr}>QR seul</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Events({ onRequest }: { onRequest: () => void }) {
  const [state, setState] = useState<{ events?: PartnerEvent[]; error?: string }>({});
  useEffect(() => {
    rpc<PartnerEvent[]>('partner_events').then((events) => setState({ events }), (err) => setState({ error: rpcError(err) }));
  }, []);
  if (state.error) return <p className="msg err">{state.error}</p>;
  if (!state.events) return <p className="empty">Chargement…</p>;
  if (!state.events.length) {
    return (
      <div className="box">
        <h2>Aucune soirée pour le moment</h2>
        <p className="sub">Demandez votre première soirée : l'équipe la crée et elle apparaît ici avec son affiche.</p>
        <button className="btn" type="button" onClick={onRequest}>Demander une soirée</button>
      </div>
    );
  }
  return <div className="box">{state.events.map((ev) => <EventCard key={ev.id} ev={ev} />)}</div>;
}

const REQ_STATUS: Record<string, string> = {
  pending: 'En attente', created: 'Soirée créée', declined: 'Refusée', cancelled: 'Annulée',
};

function Requests({ partner }: { partner: Partner }) {
  const { msg, say, busy, setBusy } = useFormState();
  const [list, setList] = useState<{ items?: EventRequest[]; error?: string }>({});
  const currency = partner?.country === 'CG' ? 'XAF' : 'CDF';

  const load = useCallback(() => {
    rpc<EventRequest[]>('partner_requests').then((items) => setList({ items }), (err) => setList({ error: rpcError(err) }));
  }, []);
  useEffect(load, [load]);

  async function cancel(id: string) {
    if (!confirm('Annuler cette demande ?')) return;
    try { await rpc('partner_cancel_request', { p_id: id }); } catch { /* déjà traitée */ }
    load();
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const name = val(form, 'name');
    const starts = val(form, 'starts_at');
    const ends = val(form, 'ends_at');
    const price = parseInt(val(form, 'price') || '0', 10);
    const guests = parseInt(val(form, 'expected_guests'), 10);
    if (name.length < 2) return say('Donnez un nom à la soirée.', 'err');
    if (!starts) return say('Indiquez la date et l’heure de début.', 'err');
    const startsAt = new Date(starts);
    if (startsAt < new Date()) return say('La date de début est déjà passée.', 'err');
    const endsAt = ends ? new Date(ends) : null;
    if (endsAt && endsAt <= startsAt) return say('La fin doit être après le début.', 'err');
    if (!Number.isFinite(price) || price < 0) return say('Prix invalide (0 = entrée libre).', 'err');

    setBusy(true);
    try {
      await rpc('partner_request_event', {
        p_name: name, p_starts_at: startsAt.toISOString(), p_ends_at: endsAt ? endsAt.toISOString() : null,
        p_expected_guests: Number.isFinite(guests) && guests > 0 ? guests : null,
        p_price: price, p_currency: currency,
        p_notes: val(form, 'notes') || null,
      });
      form.reset();
      say('Demande envoyée. L’équipe Zola revient vers vous sous 48 h ouvrées.', 'ok');
      load();
    } catch (err) {
      say(rpcError(err), 'err');
    }
    setBusy(false);
  }

  return (
    <>
      <form className="box" id="f-request" noValidate onSubmit={onSubmit}>
        <h2>Demander une nouvelle soirée</h2>
        <p className="sub">L'équipe Zola crée la soirée et vous la retrouvez dans « Mes soirées » avec son affiche et son code QR. Réponse sous 48 h ouvrées.</p>
        <label className="field">Nom de la soirée <input type="text" name="name" required minLength={2} maxLength={80} placeholder="Afterwork Zola au Bar Matonge" /></label>
        <div className="grid2">
          <label className="field">Début <input type="datetime-local" name="starts_at" required /></label>
          {' '}
          <label className="field">Fin <span className="opt">facultatif</span> <input type="datetime-local" name="ends_at" /></label>
          {' '}
          <label className="field">Personnes attendues <span className="opt">facultatif</span> <input type="number" name="expected_guests" min={1} max={100000} inputMode="numeric" /></label>
          {' '}
          <label className="field"><span id="price-label">{`Prix d'entrée en ${currency}`}</span> <span className="opt">0 = entrée libre</span> <input type="number" name="price" min={0} step={100} defaultValue="0" inputMode="numeric" /></label>
        </div>
        <label className="field">
          Précisions <span className="opt">facultatif</span>{' '}
          <textarea name="notes" maxLength={1000} placeholder="Thème, DJ, consommation offerte, dress code…" />
        </label>
        <div className="foot"><button className="btn lg" type="submit" disabled={busy}>Envoyer la demande</button></div>
        <FormMsg msg={msg} />
      </form>
      <div className="box">
        <h3>Mes demandes</h3>
        <div id="requests-list">
          {list.error && <p className="msg err">{list.error}</p>}
          {!list.error && !list.items && <p className="empty">Chargement…</p>}
          {list.items && !list.items.length && <p className="empty">Aucune demande pour le moment.</p>}
          {list.items?.map((r) => (
            <div className="req" key={r.id}>
              <div className="t">
                <b>{r.name}</b>
                <small>{`${fmtDate(r.starts_at)}${r.price > 0 ? ` · ${num(r.price)} ${r.currency}` : ' · entrée libre'}${r.expected_guests ? ` · ${num(r.expected_guests)} personnes` : ''}`}</small>
                {r.admin_note && <div className="admin-note">{`Réponse de l'équipe : ${r.admin_note}`}</div>}
              </div>
              <span className={`status ${r.status}`}>{REQ_STATUS[r.status] || r.status}</span>
              {r.status === 'pending' && <button className="link" type="button" onClick={() => cancel(r.id)}>Annuler</button>}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

export default function Space({ partner, onEditProfile }: { partner: Partner; onEditProfile: () => void }) {
  const [tab, setTab] = useState<Tab>('events');
  const TABS: [Tab, string][] = [['events', 'Mes soirées'], ['request', 'Demander une soirée'], ['profile', 'Mon dossier']];
  return (
    <section id="view-space">
      <div className="tabs" role="tablist">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" data-tab={key} className={tab === key ? 'on' : ''} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>
      {tab === 'events' && <div data-panel="events"><div id="events-list"><Events onRequest={() => setTab('request')} /></div></div>}
      {tab === 'request' && <div data-panel="request"><Requests partner={partner} /></div>}
      {tab === 'profile' && (
        <div data-panel="profile">
          <div className="box">
            <h2>Mon dossier</h2>
            <p className="sub">Le nom, le type, le pays et la ville du lieu sont validés par l'équipe : pour les changer, écrivez à <a href="mailto:partenaires@zola-rdc.com">partenaires@zola-rdc.com</a>. Vos coordonnées se modifient ici.</p>
            <div id="profile-summary"><Summary p={partner} /></div>
            <div className="foot"><button className="btn ghost" type="button" id="btn-edit-profile" onClick={onEditProfile}>Modifier mes coordonnées</button></div>
          </div>
        </div>
      )}
    </section>
  );
}
