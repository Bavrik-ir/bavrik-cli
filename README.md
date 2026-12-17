<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/bavrik-wordmark-en-alpha.png">
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/bavrik-wordmark-dark.png">
  <img alt="Bavrik" src=".github/assets/bavrik-wordmark-dark.png" height="36">
</picture>

# Bavrik CLI

Manage projects, deployments, logs, and environment variables in a Bavrik workspace. Bavrik is a Cloud PaaS. Requires Node.js 24 or newer.

<a href="https://app.bavrik.ir/projects/new"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/Bavrik-ir/.github/main/assets/deploy-on-bavrik-light.svg"><source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/Bavrik-ir/.github/main/assets/deploy-on-bavrik.svg"><img src="https://raw.githubusercontent.com/Bavrik-ir/.github/main/assets/deploy-on-bavrik.svg" alt="Deploy on Bavrik" height="32"></picture></a>

```sh
npx --yes --package=github:Bavrik-ir/bavrik-cli#v0.2.0 bavrik --help
npm install --global github:Bavrik-ir/bavrik-cli#v0.2.0
bavrik login
bavrik projects
```

Create a workspace API token in Bavrik. The interactive login prompt hides the token as you type. For automation, inject `BAVRIK_TOKEN` from your secret store. To save a token supplied on standard input, use `bavrik login --token-stdin`.

The default API origin is `https://app.bavrik.ir`. Set `BAVRIK_API_URL` to use another HTTPS origin. Saved tokens in `~/.config/bavrik/credentials.json` are bound to the origin. The file uses mode `0600` on Unix and inherits the profile directory permissions on Windows. `BAVRIK_TOKEN` takes precedence over saved credentials. `bavrik logout` removes the saved token. Revoke tokens in Bavrik.

| Command | Purpose |
| --- | --- |
| `bavrik whoami` | Show the authenticated account. |
| `bavrik projects [--json]` | List projects in the token's workspace. |
| `bavrik deploy <project> [--yes] [--wait]` | Queue a deployment. Use `--yes` for an explicit confirmation in CI and `--wait` to exit non-zero unless it goes live. |
| `bavrik deployments <project>` | List recent deployments. |
| `bavrik logs <deployment-id> [--runtime]` | Read build logs, or runtime logs for the current deployment. |
| `bavrik env list <project>` | List variable names, targets and build flags. |
| `bavrik env set <project> <key> --value-stdin` | Read the entire value from stdin, including any trailing newline. |
| `bavrik env unset <project> <key> [--confirm <key>]` | Remove a variable after confirming its exact name. |
| `bavrik sqlite status\|schema\|backups <project>` | Inspect the project's managed SQLite database and its backups. |
| `bavrik sqlite enable <project>` | Attach a managed SQLite file. It appears with the next deployment. |
| `bavrik sqlite query <project> --sql-stdin` | Run one read-only statement. |
| `bavrik sqlite execute <project> --sql-stdin [--commit]` | Run statements in one transaction. Rolled back unless `--commit` is given. |
| `bavrik sqlite backup <project>` | Take a consistent backup while the app keeps running. |
| `bavrik sqlite download <project> <backup-id> --output <file>` | Save a backup locally. Never overwrites a file. |
| `bavrik sqlite restore <project> <backup-id> [--confirm <slug>]` | Replace the live database. Bavrik takes a safety backup first. |
| `bavrik status` | Check API health without credentials. |

Use a project ID or exact slug. Add `--json` to script successful command output. Environment changes take effect on redeploy.

```sh
printf '%s' "$DATABASE_URL" | bavrik env set my-app DATABASE_URL --value-stdin
bavrik deploy my-app --yes
bavrik deployments my-app --json
```

## SQLite

A project can have one managed SQLite file on a durable volume. Bavrik sets `SQLITE_PATH` and `DATABASE_URL`, keeps the file across deployments, and backs it up every six hours when the data changed.

```sh
bavrik sqlite enable my-app && bavrik deploy my-app --yes --wait
echo "select name from sqlite_schema" | bavrik sqlite query my-app --sql-stdin
bavrik sqlite backup my-app
bavrik sqlite execute my-app --sql-stdin < migration.sql            # dry run
bavrik sqlite execute my-app --sql-stdin --commit < migration.sql
```

From a checkout, run `node bin/bavrik.mjs --help`, `npm run lint`, or `npm test`.

<div dir="rtl">

## CLI باوریک

با CLI باوریک می‌تونید پروژه‌های ورک‌اسپیس‌تون رو ببینید، دیپلوی کنید، لاگ‌ها رو بخونید و envها رو مدیریت کنید. برای اجرا به Node.js ۲۴ یا جدیدتر نیاز دارید.

اول توی باوریک برای ورک‌اسپیس‌تون یه توکن API بسازید و با <code dir="ltr">bavrik login</code> وارد بشید. برای اجرای خودکار، توکن رو از secret store توی <code dir="ltr">BAVRIK_TOKEN</code> بذارید. برای پاک کردن توکن ذخیره‌شده، <code dir="ltr">bavrik logout</code> رو اجرا کنید.

با <code dir="ltr">bavrik projects</code> لیست پروژه‌ها رو ببینید و با <code dir="ltr">bavrik deploy &lt;project&gt;</code> دیپلوی کنید. به‌جای <code dir="ltr">&lt;project&gt;</code> شناسه یا slug دقیق پروژه رو بذارید. اگه خروجی رو توی اسکریپت لازم دارید، گزینهٔ <code dir="ltr">--json</code> رو اضافه کنید.

برای SQLite مدیریت‌شده، <code dir="ltr">bavrik sqlite enable</code> رو بزنید و یه بار دیپلوی کنید. بعدش می‌تونید کوئری بزنید، نسخهٔ پشتیبان بگیرید، دانلود کنید و برگردونید. دستور <code dir="ltr">execute</code> بدون <code dir="ltr">--commit</code> فقط آزمایشی اجرا می‌شه.

مقدار env رو از stdin بدید. برای حذف یه env باید اسم دقیقش رو تأیید کنید. تغییرات env با دیپلوی بعدی اعمال می‌شن.

</div>
