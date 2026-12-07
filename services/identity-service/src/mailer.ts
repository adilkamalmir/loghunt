import nodemailer from 'nodemailer';

export interface OutboundEmail {
  to: string;
  subject: string;
  text: string;
  actionUrl?: string;
}

export interface Mailer {
  readonly configured: boolean;
  send(message: OutboundEmail): Promise<void>;
}

export class MailNotConfiguredError extends Error {
  constructor() {
    super('Email delivery is not configured on this server.');
    this.name = 'MailNotConfiguredError';
  }
}

export function createSmtpMailer(config: {
  host: string;
  port: number;
  from: string;
  user?: string;
  pass?: string;
  secure?: boolean;
}): Mailer {
  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure ?? config.port === 465,
    ...(config.user && config.pass
      ? { auth: { user: config.user, pass: config.pass } }
      : {}),
  });

  return {
    configured: true,
    async send(message) {
      await transporter.sendMail({
        from: config.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
      });
    },
  };
}

export function createDisabledMailer(): Mailer {
  return {
    configured: false,
    async send() {
      throw new MailNotConfiguredError();
    },
  };
}

export class InMemoryMailer implements Mailer {
  readonly configured = true;
  readonly sent: OutboundEmail[] = [];

  async send(message: OutboundEmail): Promise<void> {
    this.sent.push(message);
  }
}
