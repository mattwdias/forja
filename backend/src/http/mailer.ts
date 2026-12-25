// E-mails da conta: confirmar cadastro, esqueci a senha, trocar e-mail. Quem envia é o Amazon SES (FORJA_MAIL_FROM em config.ts).
import type { SESv2Client } from '@aws-sdk/client-sesv2';
import { config } from '../config.ts';
import { tr } from '../lib/lang.ts';
import { messageOf } from '../lib/util.ts';

export type MailKind = 'verify' | 'reset' | 'email' | 'changed';

export const mailEnabled = config.mailFrom !== '';
/** O nome antigo do app no remetente ("Forja <…>", ainda no SSM da AWS) sai como Sigo. */
const FROM = config.mailFrom.replace(/^"?Forja"?\s*</i, 'Sigo <');

interface Message { subject: string; title: string; intro: string; button?: string; outro: string }
/** Na língua de quem pediu. `newEmail` só vem no aviso de troca. */
function message(kind: MailKind, newEmail = ''): Message {
  switch (kind) {
    case 'verify': return tr({
      subject: 'Confirme seu e-mail no Sigo', title: 'Confirme seu e-mail', intro: 'Falta só um passo para ativar sua conta. O link vale por 24 horas.',
      button: 'Confirmar e-mail', outro: 'Se não foi você que criou a conta, ignore esta mensagem.',
    }, {
      subject: 'Confirm your email on Sigo', title: 'Confirm your email', intro: 'Just one more step to activate your account. The link is valid for 24 hours.',
      button: 'Confirm email', outro: "If you didn't create this account, ignore this message.",
    });
    case 'reset': return tr({
      subject: 'Redefinir sua senha do Sigo', title: 'Redefinir senha', intro: 'Recebemos um pedido para trocar a senha da sua conta. O link vale por 1 hora e só funciona uma vez.',
      button: 'Escolher nova senha', outro: 'Se não foi você, ignore esta mensagem: sua senha continua a mesma.',
    }, {
      subject: 'Reset your Sigo password', title: 'Reset password', intro: 'We got a request to change your account password. The link is valid for 1 hour and works only once.',
      button: 'Choose a new password', outro: "If this wasn't you, ignore this message: your password stays the same.",
    });
    case 'email': return tr({
      subject: 'Confirme seu novo e-mail no Sigo', title: 'Confirme o novo e-mail', intro: 'Você pediu para usar este endereço na sua conta do Sigo. O link vale por 1 hora.',
      button: 'Confirmar novo e-mail', outro: 'Se não foi você, ignore esta mensagem: o e-mail da conta não muda sem esta confirmação.',
    }, {
      subject: 'Confirm your new email on Sigo', title: 'Confirm your new email', intro: 'You asked to use this address on your Sigo account. The link is valid for 1 hour.',
      button: 'Confirm new email', outro: "If this wasn't you, ignore this message: your account email won't change without this confirmation.",
    });
    case 'changed': return tr({
      subject: 'O e-mail da sua conta no Sigo mudou', title: 'E-mail da conta alterado', intro: `O e-mail da sua conta passou a ser ${newEmail}.`,
      outro: 'Se não foi você, redefina sua senha agora pela tela de entrada.',
    }, {
      subject: 'Your Sigo account email changed', title: 'Account email changed', intro: `Your account email is now ${newEmail}.`,
      outro: "If this wasn't you, reset your password now from the login screen.",
    });
  }
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeHtml = (text: string): string => text.replace(/[&<>"]/g, char => ESCAPES[char]!);

const asText = ({ title, intro, button, outro }: Message, link: string): string => `${title}\n\n${intro}\n\n${link ? `${button}: ${link}\n\n` : ''}${outro}\n`;
const asHtml = ({ title, intro, button = '', outro }: Message, link: string): string => `<!doctype html><html lang="${tr('pt-BR', 'en')}"><body style="margin:0;background:#0b0b0d;padding:32px 16px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" style="max-width:480px;margin:0 auto;background:#16161a;border-radius:16px;padding:32px;color:#e8e8ea"><tr><td>
<div style="font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#9a9aa2;margin-bottom:14px">Sigo</div>
<h1 style="font-size:22px;margin:0 0 14px;color:#fff">${escapeHtml(title)}</h1>
<p style="font-size:15px;line-height:1.6;margin:0 0 24px;color:#c9c9cf">${escapeHtml(intro)}</p>
${link ? `<p style="margin:0 0 24px"><a href="${escapeHtml(link)}" style="display:inline-block;background:#fff;color:#111;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:12px">${escapeHtml(button)}</a></p>
<p style="font-size:12px;line-height:1.5;color:#8a8a92;margin:0 0 18px;word-break:break-all">${tr('Se o botão não abrir, copie este endereço:', "If the button doesn't open, copy this address:")}<br>${escapeHtml(link)}</p>` : ''}
<p style="font-size:13px;line-height:1.6;margin:0;color:#8a8a92">${escapeHtml(outro)}</p>
</td></tr></table></body></html>`;

/** Envia e diz se conseguiu. Uma falha vai para o log: quem chamou decide o que contar à pessoa. */
export async function sendMail(kind: MailKind, to: string, link = '', newEmail?: string): Promise<boolean> {
  if (!mailEnabled) return false;
  const content = message(kind, newEmail);
  if (config.mailFrom === 'console') {
    console.log(`\n  [e-mail] para ${to} · ${content.subject}${link ? `\n  ${link}` : ''}\n`);
    return true;
  }
  try {
    await sendWithSes(to, content.subject, asText(content, link), asHtml(content, link));
    return true;
  } catch (error) {
    console.error(`  e-mail (${kind}) para ${to} falhou:`, messageOf(error));
    return false;
  }
}

let client: SESv2Client | undefined;
async function sendWithSes(to: string, subject: string, text: string, html: string): Promise<void> {
  const { SESv2Client, SendEmailCommand } = await import('@aws-sdk/client-sesv2'), utf8 = (Data: string) => ({ Data, Charset: 'UTF-8' });
  client ??= new SESv2Client({});
  await client.send(new SendEmailCommand({
    FromEmailAddress: FROM, Destination: { ToAddresses: [to] }, Content: { Simple: { Subject: utf8(subject), Body: { Text: utf8(text), Html: utf8(html) } } },
  }));
}
