<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/bavrik-wordmark-en-alpha.png">
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/bavrik-wordmark-dark.png">
  <img alt="Bavrik" src=".github/assets/bavrik-wordmark-dark.png" height="36">
</picture>

# Bavrik CLI

Manage projects, deployments, logs, and environment variables in a Bavrik workspace. Bavrik is a Cloud PaaS. Requires Node.js 24 or newer.

<a href="https://app.bavrik.ir/projects/new"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/Bavrik-ir/.github/main/assets/deploy-on-bavrik-light.svg"><source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/Bavrik-ir/.github/main/assets/deploy-on-bavrik.svg"><img src="https://raw.githubusercontent.com/Bavrik-ir/.github/main/assets/deploy-on-bavrik.svg" alt="Deploy on Bavrik" height="32"></picture></a>

```sh
npx --yes --package=github:Bavrik-ir/bavrik-cli#v0.1.0 bavrik --help
npm install --global github:Bavrik-ir/bavrik-cli#v0.1.0
bavrik login
bavrik projects
```

Create a workspace API token in Bavrik. The interactive login prompt hides the token as you type. For automation, inject `BAVRIK_TOKEN` from your secret store. To save a token supplied on standard input, use `bavrik login --token-stdin`.

The default API origin is `https://app.bavrik.ir`. Set `BAVRIK_API_URL` to use another HTTPS origin. Saved tokens in `~/.config/bavrik/credentials.json` are bound to the origin. The file uses mode `0600` on Unix and inherits the profile directory permissions on Windows. `BAVRIK_TOKEN` takes precedence over saved credentials. `bavrik logout` removes the saved token. Revoke tokens in Bavrik.

| Command | Purpose |
| --- | --- |
| `bavrik whoami` | Show the authenticated account. |
| `bavrik projects [--json]` | List projects in the token's workspace. |
| `bavrik deploy <project> [--yes]` | Queue a deployment. Use `--yes` for an explicit confirmation in CI. |
| `bavrik deployments <project>` | List recent deployments. |
| `bavrik logs <deployment-id> [--runtime]` | Read build logs, or runtime logs for the current deployment. |
| `bavrik env list <project>` | List variable names, targets and build flags. |
| `bavrik env set <project> <key> --value-stdin` | Read the entire value from stdin, including any trailing newline. |
| `bavrik env unset <project> <key> [--confirm <key>]` | Remove a variable after confirming its exact name. |
| `bavrik status` | Check API health without credentials. |

Use a project ID or exact slug. Add `--json` to script successful command output. Environment changes take effect on redeploy.

```sh
printf '%s' "$DATABASE_URL" | bavrik env set my-app DATABASE_URL --value-stdin
bavrik deploy my-app --yes
bavrik deployments my-app --json
```

From a checkout, run `node bin/bavrik.mjs --help`, `npm run lint`, or `npm test`.

<div dir="rtl">

## CLI باوریک

با CLI باوریک می‌تونید پروژه‌های ورک‌اسپیس‌تون رو ببینید، دیپلوی کنید، لاگ‌ها رو بخونید و envها رو مدیریت کنید. برای اجرا به Node.js ۲۴ یا جدیدتر نیاز دارید.

اول توی باوریک برای ورک‌اسپیس‌تون یه توکن API بسازید و با <code dir="ltr">bavrik login</code> وارد بشید. برای اجرای خودکار، توکن رو از secret store توی <code dir="ltr">BAVRIK_TOKEN</code> بذارید. برای پاک کردن توکن ذخیره‌شده، <code dir="ltr">bavrik logout</code> رو اجرا کنید.

با <code dir="ltr">bavrik projects</code> لیست پروژه‌ها رو ببینید و با <code dir="ltr">bavrik deploy &lt;project&gt;</code> دیپلوی کنید. به‌جای <code dir="ltr">&lt;project&gt;</code> شناسه یا slug دقیق پروژه رو بذارید. اگه خروجی رو توی اسکریپت لازم دارید، گزینهٔ <code dir="ltr">--json</code> رو اضافه کنید.

مقدار env رو از stdin بدید. برای حذف یه env باید اسم دقیقش رو تأیید کنید. تغییرات env با دیپلوی بعدی اعمال می‌شن.

</div>
