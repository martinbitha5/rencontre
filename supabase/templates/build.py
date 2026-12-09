# Modèles d'e-mails de Supabase Auth pour Zola (01/12/2026).
#
# Un seul gabarit, sobre, pensé pour les messageries (tableaux, styles en
# ligne, largeur fluide) : il s'affiche aussi bien sur téléphone que sur
# ordinateur, en clair comme dans les boîtes en mode sombre. Les fichiers .html
# produits ici sont collés tels quels dans le tableau de bord Supabase
# (Authentication > Emails). Les {{ .Variable }} sont remplacées par Supabase.
#
#   python supabase/templates/build.py
import html
import os

HERE = os.path.dirname(os.path.abspath(__file__))
LOGO = 'https://sbsxgwdpdjxsrxcccwno.supabase.co/functions/v1/brand-logo'
SITE = 'https://zola-rdc.com'
ROSE = '#e8175d'  # rose de marque, un ton plus profond pour bien porter le blanc

HEAD = """<!DOCTYPE html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>Zola</title>
<style>
  body { margin:0; padding:0; background:#f3f4f6; }
  a { color:%(rose)s; }
  @media only screen and (max-width:600px) {
    .wrap { padding:16px 10px !important; }
    .card { border-radius:16px !important; }
    .pad { padding-left:22px !important; padding-right:22px !important; }
    .h1 { font-size:22px !important; }
    .code { font-size:30px !important; letter-spacing:8px !important; }
    .btn a { display:block !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;-webkit-text-size-adjust:100%%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">%(preheader)s</div>
<table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0" style="background:#f3f4f6;">
<tr><td class="wrap" align="center" style="padding:32px 16px;">
<table role="presentation" class="card" width="100%%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;background:#ffffff;border-radius:20px;border:1px solid #e7e9ee;">
<tr><td class="pad" align="left" style="padding:32px 36px 8px 36px;">
  <a href="%(site)s" style="text-decoration:none;"><img src="%(logo)s" width="48" height="48" alt="Zola" style="display:block;width:48px;height:48px;border:0;border-radius:12px;"></a>
</td></tr>
"""

FOOT = """<tr><td class="pad" style="padding:8px 36px 32px 36px;">
  <p style="margin:0;font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:24px;color:#24262a;">L'équipe Zola</p>
</td></tr>
</table>
<table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;">
<tr><td align="center" style="padding:20px 12px 0 12px;font-family:Helvetica,Arial,sans-serif;font-size:12px;line-height:18px;color:#8a8f9c;">
  Zola, un service de GOBLAIRE GROUP SAS<br>11ᵉ niveau, immeuble Equity BCDC, 15 boulevard du 30 Juin, Kinshasa, RDC<br>
  <a href="%(site)s" style="color:#8a8f9c;text-decoration:underline;">zola-rdc.com</a>
  &nbsp;&middot;&nbsp;
  <a href="%(site)s/confidentialite" style="color:#8a8f9c;text-decoration:underline;">Confidentialité</a>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
"""


def h1(text):
    return ('<tr><td class="pad" style="padding:20px 36px 0 36px;">'
            f'<h1 class="h1" style="margin:0;font-family:Helvetica,Arial,sans-serif;font-size:24px;line-height:32px;font-weight:700;color:#101113;">{text}</h1>'
            '</td></tr>\n')


def p(text, color='#24262a', size=16, top=14):
    return (f'<tr><td class="pad" style="padding:{top}px 36px 0 36px;">'
            f'<p style="margin:0;font-family:Helvetica,Arial,sans-serif;font-size:{size}px;line-height:{int(size * 1.55)}px;color:{color};">{text}</p>'
            '</td></tr>\n')


def button(label, url):
    return ('<tr><td class="pad btn" style="padding:24px 36px 4px 36px;">'
            '<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>'
            f'<td align="center" style="border-radius:12px;background:{ROSE};">'
            f'<a href="{url}" style="display:inline-block;padding:14px 26px;font-family:Helvetica,Arial,sans-serif;font-size:16px;font-weight:700;line-height:20px;color:#ffffff;text-decoration:none;border-radius:12px;">{label}</a>'
            '</td></tr></table></td></tr>\n')


def code(var='{{ .Token }}'):
    return ('<tr><td class="pad" style="padding:22px 36px 4px 36px;">'
            '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f6f7f9;border:1px solid #e7e9ee;border-radius:14px;">'
            '<tr><td align="center" style="padding:18px 12px;">'
            f'<span class="code" style="font-family:Menlo,Consolas,\'Courier New\',monospace;font-size:34px;line-height:40px;font-weight:700;letter-spacing:10px;color:#101113;">{var}</span>'
            '</td></tr></table></td></tr>\n')


def link_fallback(url):
    return p('Le bouton ne marche pas ? Copie ce lien dans ton navigateur.<br>'
             f'<a href="{url}" style="color:#656a78;word-break:break-all;">{url}</a>',
             color='#656a78', size=13, top=18)


def divider():
    return ('<tr><td class="pad" style="padding:24px 36px 0 36px;">'
            '<div style="height:1px;line-height:1px;background:#e7e9ee;">&nbsp;</div></td></tr>\n')


def note(text):
    return p(text, color='#656a78', size=14, top=18)


def page(preheader, body):
    ctx = {'preheader': html.escape(preheader), 'logo': LOGO, 'site': SITE, 'rose': ROSE}
    return HEAD % ctx + body + FOOT % ctx


NOT_YOU = ("Ce n'est pas toi ? Ignore ce message, rien ne changera sur ton compte. "
           'Si tu reçois ces e-mails sans les demander, écris-nous à '
           '<a href="mailto:securite@zola-rdc.com">securite@zola-rdc.com</a>.')

ALERT = ("Si ce n'est pas toi, sécurise ton compte tout de suite et écris-nous à "
         '<a href="mailto:securite@zola-rdc.com">securite@zola-rdc.com</a>. '
         "Nous ne te demanderons jamais ton mot de passe ni tes codes.")

TEMPLATES = {
    'confirm-sign-up': (
        'Confirme ton adresse e-mail pour Zola',
        page('Il reste une étape pour activer ton compte.',
             h1('Bienvenue sur Zola')
             + p("Il reste une étape pour activer ton compte. Confirme ton adresse e-mail et tu pourras commencer à faire des rencontres.")
             + button('Confirmer mon adresse', '{{ .ConfirmationURL }}')
             + p("Tu peux aussi saisir ce code dans l'application.", color='#656a78', size=14, top=22)
             + code()
             + link_fallback('{{ .ConfirmationURL }}')
             + divider()
             + note("Tu n'as pas créé de compte sur Zola ? Ignore ce message, aucun compte ne sera activé.")),
    ),
    'invite-user': (
        'Tu es invité à rejoindre Zola',
        page("L'équipe Zola t'invite à créer ton compte.",
             h1('Tu es invité sur Zola')
             + p("L'équipe Zola t'invite à créer ton compte. Accepte l'invitation pour choisir ton profil et découvrir les personnes près de chez toi.")
             + button("Accepter l'invitation", '{{ .ConfirmationURL }}')
             + link_fallback('{{ .ConfirmationURL }}')
             + divider()
             + note("Tu ne t'attendais pas à cette invitation ? Ignore simplement ce message.")),
    ),
    'magic-link-or-otp': (
        '{{ .Token }} est ton code de connexion Zola',
        page('Ton code de connexion, valable 10 minutes.',
             h1('Ton code de connexion')
             + p("Saisis ce code dans l'application Zola pour te connecter.")
             + code()
             + p("Il est valable 10 minutes et ne sert qu'une fois. Ne le donne à personne, même à quelqu'un qui dit faire partie de l'équipe.", color='#656a78', size=14, top=16)
             + divider()
             + note(NOT_YOU + ' Sans ce code, personne ne peut entrer dans ton compte.')),
    ),
    'change-email-address': (
        'Confirme ta nouvelle adresse e-mail',
        page('Confirme le changement d’adresse de ton compte Zola.',
             h1('Confirme ta nouvelle adresse')
             + p('Tu as demandé à remplacer <strong>{{ .Email }}</strong> par <strong>{{ .NewEmail }}</strong> sur ton compte Zola.')
             + button('Confirmer le changement', '{{ .ConfirmationURL }}')
             + link_fallback('{{ .ConfirmationURL }}')
             + divider()
             + note("Tu n'as rien demandé ? Ne clique pas sur le bouton, ton adresse actuelle reste en place. "
                    'Par prudence, écris-nous à <a href="mailto:securite@zola-rdc.com">securite@zola-rdc.com</a>.')),
    ),
    'reset-password': (
        'Réinitialise ton mot de passe Zola',
        page('Choisis un nouveau mot de passe pour ton compte.',
             h1('Nouveau mot de passe')
             + p('Tu as demandé à réinitialiser le mot de passe de ton compte Zola. Le lien est valable 10 minutes.')
             + button('Choisir un nouveau mot de passe', '{{ .ConfirmationURL }}')
             + link_fallback('{{ .ConfirmationURL }}')
             + divider()
             + note(NOT_YOU + ' Ton mot de passe actuel reste valable.')),
    ),
    'reauthentication': (
        '{{ .Token }} est ton code de confirmation Zola',
        page('Confirme une action sensible sur ton compte.',
             h1('Confirme que c’est bien toi')
             + p("Une action sensible a été demandée sur ton compte Zola. Saisis ce code dans l'application pour la confirmer.")
             + code()
             + p("Il est valable 10 minutes et ne sert qu'une fois.", color='#656a78', size=14, top=16)
             + divider()
             + note(NOT_YOU)),
    ),
    'password-changed': (
        'Le mot de passe de ton compte Zola a changé',
        page('Le mot de passe de ton compte vient d’être modifié.',
             h1('Ton mot de passe a changé')
             + p('Le mot de passe du compte <strong>{{ .Email }}</strong> vient d’être modifié.')
             + p("Si c'est toi, tu n'as rien à faire.", top=10)
             + divider()
             + note(ALERT)),
    ),
    'email-changed': (
        "L'adresse e-mail de ton compte Zola a changé",
        page('L’adresse e-mail de ton compte vient d’être modifiée.',
             h1('Ton adresse e-mail a changé')
             + p('Ton compte Zola utilise désormais l’adresse <strong>{{ .Email }}</strong>. Les prochains codes et messages arriveront à cette adresse.')
             + p("Si c'est toi, tu n'as rien à faire.", top=10)
             + divider()
             + note(ALERT)),
    ),
    'identity-linked': (
        'Une méthode de connexion a été ajoutée à ton compte Zola',
        page('Une nouvelle méthode de connexion est reliée à ton compte.',
             h1('Nouvelle méthode de connexion')
             + p('Une connexion avec <strong>{{ .Provider }}</strong> vient d’être reliée au compte <strong>{{ .Email }}</strong>.')
             + p("Si c'est toi, tu n'as rien à faire.", top=10)
             + divider()
             + note(ALERT)),
    ),
    'identity-unlinked': (
        'Une méthode de connexion a été retirée de ton compte Zola',
        page('Une méthode de connexion a été retirée de ton compte.',
             h1('Méthode de connexion retirée')
             + p('La connexion avec <strong>{{ .Provider }}</strong> n’est plus reliée au compte <strong>{{ .Email }}</strong>.')
             + p("Si c'est toi, tu n'as rien à faire.", top=10)
             + divider()
             + note(ALERT)),
    ),
}

if __name__ == '__main__':
    out = os.path.join(HERE, 'auth')
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, 'SUBJECTS.txt'), 'w', encoding='utf-8') as s:
        for name, (subject, body) in TEMPLATES.items():
            with open(os.path.join(out, f'{name}.html'), 'w', encoding='utf-8', newline='\n') as f:
                f.write(body)
            s.write(f'{name}\t{subject}\n')
    print('ok', len(TEMPLATES))
