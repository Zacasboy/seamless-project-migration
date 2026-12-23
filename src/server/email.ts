import nodemailer from "nodemailer";
import { SITE } from "@/lib/site";

// Envio de emails por SMTP. Por omissão usa o Gmail da loja com uma palavra-passe de aplicação;
// SMTP_HOST e companhia permitem mudar de serviço sem alterar código. Só servidor.

const env = (k: string) => process.env[k]?.trim() ?? "";

export const emailConfigured = () => !!env("SMTP_PASSWORD");

export function smtpOptions() {
  const host = env("SMTP_HOST") || "smtp.gmail.com";
  const port = Number(env("SMTP_PORT")) || 465;
  const pass = env("SMTP_PASSWORD");
  return {
    host,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: {
      user: env("SMTP_USER") || SITE.company.email,
      // O Google mostra a palavra-passe de aplicação com espaços, que não fazem parte dela.
      pass: host === "smtp.gmail.com" ? pass.replace(/\s+/g, "") : pass,
    },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  };
}

export type Email = { to: string; subject: string; text: string; html: string };

export async function sendEmail(mail: Email): Promise<void> {
  if (!emailConfigured()) throw new Error("SMTP_PASSWORD não está definida.");
  await nodemailer.createTransport(smtpOptions()).sendMail({
    // Em objetos, o nodemailer trata dos carateres especiais e impede cabeçalhos injetados.
    from: { name: SITE.name, address: env("EMAIL_FROM") || SITE.company.email },
    to: { name: "", address: mail.to },
    replyTo: SITE.company.email,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
  });
}
