# TradieMate — Privacy Policy

**Version:** 2026-11-29
**Effective date:** 29 November 2026

> **Draft — pending Australian legal review.** This document is a working draft written to match how TradieMate actually works. It is not final legal advice and must be reviewed by an Australian lawyer before launch. Some data-location details are marked "to be confirmed" and must be verified before this policy is published.

---

## 1. About this policy

This Privacy Policy explains how TradieMate ("we", "us", "our") collects, uses, stores and discloses personal information. We handle personal information in line with the **Privacy Act 1988 (Cth)** and the **Australian Privacy Principles (APPs)**.

It covers the TradieMate mobile app, API, and the web pages we provide for tradies and their customers.

## 2. Whose information we handle

- **Tradies** — the people who sign up and use TradieMate to run their business.
- **Customers** — people a tradie does work for, whose details the tradie adds, and who may open a tracking page, customer home page, or pay page by link.

Tradies are responsible for having the right to add their customers' details and for giving customers any notice those customers need.

## 3. What we collect

**From tradies:**
- Account and business details: name, mobile number, email, ABN, business name, logo, address.
- Verification documents you upload: trade licence, public liability insurance, White Card, optional police check (photos or PDFs and their expiry dates).
- Job data: jobs, notes, photos, parts, quotes, invoices, signatures, expenses and receipts.
- Payment-related data: payout setup status and payment records. **Card numbers and bank account numbers are handled by Stripe, not stored by us.**
- Location data: your live location **only while live tracking is on** for a job.
- Device and technical data: sign-in sessions, push-notification tokens, app and sync logs.

**From customers:**
- Contact details the tradie enters (name, phone, email, address, suburb).
- Job, quote and invoice history with that tradie.
- Information shown when a customer opens a tracking page, pay page or customer home page by link.

## 4. How we collect it

We collect most information directly from you when you use the app. Some comes from third parties we use to run the Service, for example Stripe (payment and payout status) and Xero (if you connect it). Document scanning uses AWS Textract to read text from a docket or receipt photo you upload.

## 5. Why we use it (purposes)

We use personal information to:
- create and run your account and verify your mobile number and ABN;
- run jobs, quotes, invoices, payments, payouts and the tax report;
- send SMS (arrival alerts, sign-in codes, payment links) and push notifications;
- show a customer the live tracking and pay pages for their own job;
- keep the Service secure, prevent fraud and misuse, and fix problems;
- meet our legal, tax and record-keeping obligations.

We do not sell your personal information. We do not take a cut of your payments, and we do not use your customer lists for our own marketing.

## 6. Direct marketing and SMS consent

Any promotional messages we send follow the **Spam Act 2003 (Cth)**: we record consent and every promotional message has an opt-out. SMS recipients can reply **STOP** to opt out of promotional messages. Transactional messages you ask us to send (such as a payment link or arrival alert to your customer) are sent on your behalf as part of the Service.

## 7. Who we share it with

We share personal information only as needed to run the Service, with:
- **Stripe** — card payments and payouts; Stripe holds card and bank details.
- **Cloudflare R2** — storage of documents, receipts, job photos and signatures.
- **AWS Textract** — scanning text from docket/receipt photos you upload.
- **Twilio** — sending SMS.
- **Firebase Cloud Messaging** — sending push notifications.
- **Google Maps** — navigation, live tracking and service-area features.
- **Xero** — only if you connect it, to sync invoices, payments and expenses.
- The **customer** on a job — their own tracking, pay and customer-home pages.

We may also disclose information if required by law, to protect our rights or safety, or as part of a business sale (with your rights preserved). We do not otherwise sell or rent personal information.

## 8. Where your data is stored (overseas disclosure)

We use a managed Postgres database for data and Cloudflare R2 for files. We aim to keep data in an **Australian region**, but the final database and file region is **to be confirmed** before launch; Cloudflare R2 location hints are not a guarantee, and AWS Textract has its own region. Some third parties above (for example Stripe, Firebase, Textract) may process or store data **overseas**. Where that happens, we take reasonable steps to require appropriate protection, consistent with APP 8. This section must be finalised with legal advice and the confirmed regions before the policy is published.

## 9. Location data

Your live location is collected **only while tracking is on** for a job, is shared **only with the customer on that job**, and the tracking link expires after the job closes. Location data is **deleted 30 days after the job closes**, automatically. (Retention period to be confirmed with privacy advice.)

## 10. How long we keep it

We keep personal information while your account is active and for as long as we need it for the purposes above or to meet legal and tax record-keeping obligations (for example, invoice and payment records).

When you delete a **customer** who is referenced by an invoice, we **anonymise** that customer's details rather than delete them, so the invoice record stays complete.

Tracking and pay links use random tokens that expire after the job closes.

## 11. Deleting your account

You can delete your account in the app (Settings). When you do, we delete or anonymise your personal information within a reasonable period, except where we must keep certain records by law (such as tax and payment records) or where data is already anonymised. You can export your data for a reasonable period around deletion.

## 12. Security

We take reasonable steps to protect personal information: access is scoped so every record belongs to one tradie account and the API filters every query by the signed-in tradie; sessions are checked on every request; sign-in codes are rate limited and expire; payment card and bank details are held by Stripe, not us. No system is perfectly secure, so we cannot guarantee absolute security.

## 13. Your privacy rights

Under the Privacy Act and APPs you can:
- ask what personal information we hold about you and get access to it;
- ask us to correct information that is wrong or out of date;
- opt out of promotional messages;
- make a privacy complaint.

To make a request, contact us (clause 15). If you are not satisfied with our response, you can complain to the **Office of the Australian Information Commissioner (OAIC)** at [oaic.gov.au](https://www.oaic.gov.au).

## 14. Children

The Service is for tradies running a business and is not intended for children.

## 15. Contact

Privacy questions, access or correction requests, and complaints: _[privacy contact email / company name and address and Privacy Officer to be added before launch]_.

## 16. Changes to this policy

We may update this policy. When we do, we change the version and effective date above. Material changes will be notified in the app where required.
