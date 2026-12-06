import nodemailer from 'nodemailer';

export interface OutboundEmail {
  to: string;
  subject: string;
  text: string;
  actionUrl?: string;
}

export interface Mailer {
  send(message: OutboundEmail): Promise<void>;
}

export function createSmtpMailer(config: {
  host: string;
  port: number;
  from: string;
}): Mailer {
  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
  });

  return {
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

export class InMemoryMailer implements Mailer {
  readonly sent: OutboundEmail[] = [];

  async send(message: OutboundEmail): Promise<void> {
    this.sent.push(message);
  }
}
