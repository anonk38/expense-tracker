# E-mail setup (codes for "Forgot password" and e-mail verification)

বাংলা সারাংশ আগে, English steps নিচে। / Bengali summary first, English steps below.

> **Never** put your API key or password into GitHub, a chat or a screenshot. They belong only in the
> PythonAnywhere **WSGI file** (Web tab), which is not part of the repository.

## বাংলায় সংক্ষেপে

| উপায় | খরচ | স্প্যামে যাওয়ার ঝুঁকি | কখন |
|---|---|---|---|
| **A. Gmail + App Password** | ফ্রি | বেশি (নতুন Gmail থেকে কোড গেলে অনেক সময় Spam-এ যায়) | দ্রুত শুরুর জন্য |
| **B. Brevo + নিজের ডোমেইন** | ডোমেইনের বার্ষিক খরচ, Brevo ফ্রি (দিনে ৩০০) | কম (SPF, DKIM, DMARC পাস করে) | স্থায়ী সমাধান |

প্রথমে A দিয়ে চালু করা যায়। স্প্যামের সমস্যা দূর করতে B করুন। ফ্রি PythonAnywhere অ্যাকাউন্টেও `api.brevo.com` অনুমোদিত।

## A. Gmail (quick start)

1. Google account: turn on **2-Step Verification**, then open <https://myaccount.google.com/apppasswords> and create an **App password**.
2. PythonAnywhere → **Web** tab → open the **WSGI configuration file** and add (use your own values):
   ```python
   os.environ["MAIL_USER"] = "yourname@gmail.com"
   os.environ["MAIL_PASSWORD"] = "the-16-letter-app-password"
   ```
3. Press **Reload**. Gmail allows about 500 mails per day.

New senders often land in **Spam**. Use B for a permanent fix.

## B. Brevo with your own domain (recommended)

Brevo's free plan allows 300 mails per day. Menu names can change slightly; follow the idea if a label differs.

1. **Create a Brevo account** at brevo.com and confirm your e-mail. New accounts may be checked before sending is allowed.
2. **Make an API key:** profile menu (top right) → **SMTP & API** → **API Keys** → **Generate a new API key**. Copy it once.
3. **Own domain:** buy a domain (a plain `.com` is the safest; very cheap exotic endings are sometimes treated with more suspicion by
   spam filters). Cloudflare's free DNS makes adding records easy. Check the price before you buy.
4. **Authenticate the domain in Brevo:** **Senders, Domains & Dedicated IPs** → **Domains** → **Add a domain**. Brevo shows DNS records
   (a Brevo code, DKIM and DMARC). Copy them **exactly** into your DNS provider (record type, name and value), then press
   **Authenticate** in Brevo. It often takes minutes, sometimes up to 24 to 48 hours.
5. **Sender address:** use something like `no-reply@yourdomain.com`. If Brevo asks you to confirm it by e-mail, set up free
   *Email Routing* at Cloudflare so mail to that address is forwarded to your Gmail.
6. **WSGI file** (Web tab), then **Reload**. Remove or comment out the Gmail lines so only one method is set:
   ```python
   os.environ["BREVO_API_KEY"] = "your-brevo-api-key"
   os.environ["MAIL_FROM"] = "no-reply@yourdomain.com"
   # optional: where people can reply
   # os.environ["MAIL_REPLY_TO"] = "you@yourdomain.com"
   ```
   If both are set, **Brevo is used** and Gmail is ignored.

## Check that it works

1. Sign in as the admin → **Admin Panel** → **E-mail delivery** card. It shows the provider and sender (never the key).
   Type an address and press **Send test e-mail**. If it fails, the card explains why (for example "Brevo refused the request (401)").
2. Open the mail in Gmail → three dots → **Show original**. For a domain set up as in B you should see **SPF: PASS**, **DKIM: PASS**,
   **DMARC: PASS**.
3. Try *Forgot password* with a real account that has a verified e-mail.

## If mail still lands in Spam

- Open it and press **Not spam** a few times, and make a Gmail filter "Never send to Spam" for your own address.
- Make sure the sender in `MAIL_FROM` is on the authenticated domain, and do not mix several senders.
- A `@gmail.com` address as `MAIL_FROM` with Brevo is weak: the mail does not come from Google's servers, so Gmail often distrusts it. Use an address on your own authenticated domain.
- New domains build trust slowly; keep the volume low at first.

## Common errors

| Message in the test card | Meaning |
|---|---|
| Brevo refused the request (401) | Wrong or missing `BREVO_API_KEY` |
| Brevo refused the request (403) / sender not valid | The sender address or domain is not verified in Brevo yet |
| The mail server rejected the login | Wrong `MAIL_USER` or App Password (Gmail) |
| Could not reach the mail server | Free PythonAnywhere accounts can only use Gmail SMTP or allowed API services such as Brevo |
