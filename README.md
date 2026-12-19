# Sales Desk

A simple app for selling websites to local businesses. No install, no account, no server.

- **Leads & calls**: who you've called, outcome of each call, notes, next follow-up date, full history per business.
- **Find businesses**: search a city + business type on OpenStreetMap and list businesses with **no website**, with phone, email and address when listed. One click adds them to your leads.
- **Email**: ready-made templates (first contact, after a call, preview ready, follow-up) filled with the business name. Opens in Gmail or your mail app; you press Send.
- **Invoices**: numbered invoices with line items, tax/VAT, your payment details. Save as PDF, email to the client, mark as paid.
- **Dashboard**: follow-ups due today, calls this week, unpaid and paid money.

## Run it on Windows

1. Download the repo: green **Code** button > **Download ZIP**, then right-click the ZIP > **Extract All**.
2. Double-click `index.html`. It opens in your browser.
3. Go to **Settings**, fill in your name, company, currency, tax % and payment details, click **Save**.

Or use it online (works from any computer, data still stays in that browser):

1. On GitHub: **Settings > Pages > Build and deployment > Source: GitHub Actions**.
2. After the next push to `main`, open `https://freddy271.github.io/AI-Money-Maker/`.

## Your data

Everything is saved in the browser you use (localStorage). Clearing browser data deletes it.
Use **Settings > Download backup** regularly, and **Restore backup** to move to another computer or browser.

## Save an invoice as PDF

Invoices > **PDF / print** > in the print window choose **Destination: Save as PDF** (or "Microsoft Print to PDF") > **Save**.
