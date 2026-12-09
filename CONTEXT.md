# gniazdo — context for AI agents

Docs: `docs/` (product, architecture, data model, compliance, decisions, open questions). Frontend repo: `../gniazdo-fe`.

## Domain: buildings and who runs them (Poland first)

- **Developer (deweloper)** — built the building. Fixed for the building's lifetime.
- **Managing company (zarządca)** — runs the building day to day. Can change: owners may vote to replace it. Developers often have a sister company managing the building in its first years.
- **Homeowners' association (wspólnota mieszkaniowa)** — owners of flats in a building form one by law; it often hires a managing company.
- **Housing cooperative (spółdzielnia mieszkaniowa)** — owns or manages buildings itself. Treated as a managing company in our model.
- Who managed a building is recorded per review (the reviewer's lived period), not as a building history.

## Content rules

- Companies (developers, managing companies) may be rated; private individuals (landlords, neighbours) may not.
- No personal data in reviews.

## Security:

- do not store anywhere security keys, secrets, etc. If any was popped into the chat, note, do not proceed and ask to revoke.
- all secrets and security keys should be hidden in keys management, related files should be in .gitignore
