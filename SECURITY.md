# Security

## Reporting a vulnerability

Please report it privately through GitHub: **Security → Report a vulnerability** on this repository. Don't open a public issue.

## Secrets

The code is public, so the repository never holds a real secret: no passwords, API keys, tokens, private keys or production `.env` files. `.env.example` lists variable names with local development values only.

Checks:

| Where              | What                                                                                                  |
| ------------------ | ----------------------------------------------------------------------------------------------------- |
| Before each commit | `.githooks/pre-commit` runs [gitleaks](https://github.com/gitleaks/gitleaks) on staged changes        |
| On push and PR     | `.github/workflows/secrets.yml` runs gitleaks over the whole history (the local hook can be bypassed) |
| On GitHub          | Secret scanning and push protection are on in the repository settings                                 |
| `.gitignore`       | `.env*` (except `.env.example`), key and certificate files, `secrets/`                                |

The hook needs gitleaks installed (`brew install gitleaks`); `pnpm install` turns it on (`git config core.hooksPath .githooks`). A known false positive goes in `.gitleaksignore` by fingerprint, with a comment saying why.

Production secrets live only on the app VPS, in a root-owned env file (mode 600) passed to `docker compose --env-file` ([decisions/0014](docs/decisions/0014-hosting.md)). They are never put in the repo, images, CI logs or chat.

If a secret is committed or shared by mistake:

1. Revoke or rotate it first; removing it from git doesn't make it safe again.
2. Then remove it from history (`git filter-repo`) and force-push.
3. Scan again: `gitleaks git -v --log-opts="--all"`.
