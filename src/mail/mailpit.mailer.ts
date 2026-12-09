import { Mailer, type MailMessage } from './mailer.js';

export function parseAddress(from: string): { Email: string; Name?: string } {
	const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from);
	return match ? { Name: match[1] || undefined, Email: match[2] } : { Email: from.trim() };
}

/** Local development only: Mailpit keeps the mail (UI at http://localhost:8025); nothing is delivered. */
export class MailpitMailer extends Mailer {
	constructor(
		private readonly baseUrl: string,
		private readonly from: string,
	) {
		super();
	}

	async send(message: MailMessage): Promise<void> {
		const res = await fetch(new URL('/api/v1/send', this.baseUrl), {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				From: parseAddress(this.from),
				To: [{ Email: message.to }],
				Subject: message.subject,
				Text: message.text,
				HTML: message.html,
			}),
		});
		if (!res.ok) {
			throw new Error(`Mailpit refused the message: HTTP ${res.status}`);
		}
	}
}
