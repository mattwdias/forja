// Envio de e-mail (confirmar conta, esqueci a senha, trocar e-mail).
// FORJA_MAIL_FROM:
//   vazio    -> desligado: o app funciona como antes, sem confirmar e-mail (uso local).
//   console  -> só imprime a mensagem no terminal (para testar o fluxo).
//   "Sigo <voce@dominio.com>" -> envia pelo Amazon SES (o remetente precisa estar verificado no SES).
// FORJA_PUBLIC_URL: endereço público do app, usado nos links dos e-mails.
// o nome antigo do app no remetente ("Forja <...>", ainda no SSM da AWS) sai como Sigo, sem precisar mexer lá
const FROM = (process.env.FORJA_MAIL_FROM || '').trim().replace(/^"?Forja"?\s*</i, 'Sigo <');
const mode = !FROM ? 'off' : FROM === 'console' ? 'console' : 'ses';
const publicUrl = () => (process.env.FORJA_PUBLIC_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/+$/, '');

let ses;
async function sendSes(to, subject, text, html) {
  const { SESv2Client, SendEmailCommand } = require('@aws-sdk/client-sesv2');
  ses = ses || new SESv2Client({});
  await ses.send(new SendEmailCommand({
    FromEmailAddress: FROM, Destination: { ToAddresses: [to] },
    Content: { Simple: { Subject: { Data: subject, Charset: 'UTF-8' }, Body: { Text: { Data: text, Charset: 'UTF-8' }, Html: { Data: html, Charset: 'UTF-8' } } } },
  }));
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function layout(title, intro, button, link, outro) {
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#0b0b0d;padding:32px 16px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" style="max-width:480px;margin:0 auto;background:#16161a;border-radius:16px;padding:32px;color:#e8e8ea"><tr><td>
<div style="font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#9a9aa2;margin-bottom:14px">Sigo</div>
<h1 style="font-size:22px;margin:0 0 14px;color:#fff">${esc(title)}</h1>
<p style="font-size:15px;line-height:1.6;margin:0 0 24px;color:#c9c9cf">${esc(intro)}</p>
${link ? `<p style="margin:0 0 24px"><a href="${esc(link)}" style="display:inline-block;background:#fff;color:#111;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:12px">${esc(button)}</a></p>
<p style="font-size:12px;line-height:1.5;color:#8a8a92;margin:0 0 18px;word-break:break-all">Se o botão não abrir, copie este endereço:<br>${esc(link)}</p>` : ''}
<p style="font-size:13px;line-height:1.6;margin:0;color:#8a8a92">${esc(outro)}</p>
</td></tr></table></body></html>`;
  const text = `${title}\n\n${intro}\n\n${link ? `${button}: ${link}\n\n` : ''}${outro}\n`;
  return { html, text };
}

const TEMPLATES = {
  verify: l => ({ subject: 'Confirme seu e-mail no Sigo', ...layout('Confirme seu e-mail', 'Falta só um passo para ativar sua conta. O link vale por 24 horas.', 'Confirmar e-mail', l, 'Se não foi você que criou a conta, ignore esta mensagem.') }),
  reset: l => ({ subject: 'Redefinir sua senha do Sigo', ...layout('Redefinir senha', 'Recebemos um pedido para trocar a senha da sua conta. O link vale por 1 hora e só funciona uma vez.', 'Escolher nova senha', l, 'Se não foi você, ignore esta mensagem: sua senha continua a mesma.') }),
  email: l => ({ subject: 'Confirme seu novo e-mail no Sigo', ...layout('Confirme o novo e-mail', 'Você pediu para usar este endereço na sua conta do Sigo. O link vale por 1 hora.', 'Confirmar novo e-mail', l, 'Se não foi você, ignore esta mensagem: o e-mail da conta não muda sem esta confirmação.') }),
  changed: (_l, novo) => ({ subject: 'O e-mail da sua conta no Sigo mudou', ...layout('E-mail da conta alterado', `O e-mail da sua conta passou a ser ${novo}.`, '', '', 'Se não foi você, redefina sua senha agora pela tela de entrada.') }),
};

// kind: verify | reset | email | changed. Em modo "off" não faz nada.
async function send(kind, to, link, extra) {
  if (mode === 'off') return false;
  const m = TEMPLATES[kind](link, extra);
  if (mode === 'console') { console.log(`\n  [e-mail] para ${to} · ${m.subject}${link ? `\n  ${link}` : ''}\n`); return true; }
  await sendSes(to, m.subject, m.text, m.html);
  return true;
}

module.exports = { mode, enabled: mode !== 'off', publicUrl, send };
