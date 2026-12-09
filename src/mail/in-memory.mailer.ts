import { Mailer, type MailMessage } from './mailer.js';

export class InMemoryMailer extends Mailer {
	readonly sent: MailMessage[] = [];

	async send(message: MailMessage): Promise<void> {
		this.sent.push(message);
	}

	lastTo(to: string): MailMessage | undefined {
		return this.sent.findLast((m) => m.to === to);
	}
}
