import { MailpitMailer, parseAddress } from './mailpit.mailer.js';

describe('MailpitMailer', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('parses "Name <address>" and bare addresses', () => {
		expect(parseAddress('gniazdo <no-reply@gniazdo.local>')).toEqual({
			Name: 'gniazdo',
			Email: 'no-reply@gniazdo.local',
		});
		expect(parseAddress('a@b.pl')).toEqual({ Email: 'a@b.pl' });
	});

	it('posts the message to the send API', async () => {
		const fetch = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
		vi.stubGlobal('fetch', fetch);

		await new MailpitMailer('http://mailpit:8025', 'x <from@x.pl>').send({
			to: 'to@x.pl',
			subject: 'Hi',
			text: 'Body',
		});

		const [url, init] = fetch.mock.calls[0];
		expect(String(url)).toBe('http://mailpit:8025/api/v1/send');
		expect(JSON.parse(init.body)).toMatchObject({
			From: { Email: 'from@x.pl', Name: 'x' },
			To: [{ Email: 'to@x.pl' }],
			Subject: 'Hi',
			Text: 'Body',
		});
	});

	it('throws when Mailpit refuses', async () => {
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 500 })));
		await expect(
			new MailpitMailer('http://mailpit:8025', 'a@b.pl').send({ to: 'x', subject: 's', text: 't' }),
		).rejects.toThrow('HTTP 500');
	});
});
