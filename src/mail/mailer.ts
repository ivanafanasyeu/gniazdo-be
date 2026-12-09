export interface MailMessage {
	to: string;
	subject: string;
	text: string;
	html?: string;
}

/** The implementation comes from `MAIL_TRANSPORT` (mail.module.ts). */
export abstract class Mailer {
	abstract send(message: MailMessage): Promise<void>;
}
