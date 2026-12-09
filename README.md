<p align="center">
  <img src="public/brand/guardify-logo.png" alt="Guardify" width="120" />
</p>

<h1 align="center">Guardify Inbox</h1>

<p align="center">Guardify SAL's WhatsApp CRM for <b>Tapmetic</b> and <b>Guardify</b>.<br/>
Live at <a href="https://whatsapp.guardify.cloud">whatsapp.guardify.cloud</a></p>

---

Guardify Inbox runs the company's WhatsApp Business line (+961 81 144 294) on the official
WhatsApp Cloud API: a shared team inbox, contacts, sales pipelines, broadcasts, menu-driven
conversation flows, no-code automations and an AI reply assistant.

## What's configured

| Area | Setup |
| --- | --- |
| Menus | Welcome menu, Main menu (`MENU`), Tapmetic sales, Guardify services, Support request |
| Automations | Lead → pipeline deals, payment details + reminder, paid thank-you, after-hours reply, urgent assignment, STOP opt-out, ads tagging |
| Pipelines | Tapmetic sales · Guardify projects |
| AI knowledge base | Company, Tapmetic product and prices, ordering and payment, Guardify services, policies |
| Message templates | Order, shipping, payment, renewal, proposal, meeting and support updates, plus marketing follow-ups |

## Stack

Next.js 16 · React 19 · TypeScript · Tailwind v4 · Supabase (Postgres, Auth, Storage, RLS) · Meta WhatsApp Cloud API.
Hosted on Hostinger (Node.js), deployed automatically on every push to `main`.

## Running locally

```bash
npm install
cp .env.local.example .env.local   # Supabase + Meta credentials
npm run dev                        # http://localhost:3000
```

Database schema lives in `supabase/migrations`. Public sign-up is disabled: team members are
added in Supabase (Authentication → Users) and invited from Settings → Team members.

## Credits

Built on [wacrm](https://github.com/ArnasDon/wacrm) by Arnas Donauskas, used under the MIT License
(see `LICENSE`). The original project README is kept in [`docs/upstream-readme.md`](docs/upstream-readme.md).

© Guardify SAL, Beirut, Lebanon
