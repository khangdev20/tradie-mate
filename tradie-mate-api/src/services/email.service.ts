import { SendEmailCommand, SESClient } from '@aws-sdk/client-ses'
import nodemailer from 'nodemailer'
import { env } from '../config/env'

export type EmailMessage = {
  to: string
  subject: string
  text: string
  html?: string
}

function requireFrom() {
  if (!env.EMAIL_FROM) throw new Error('EMAIL_FROM is required for this email driver')
  return env.EMAIL_FROM
}

async function sendViaSes(message: EmailMessage) {
  const client = new SESClient({ region: env.AWS_REGION })
  await client.send(new SendEmailCommand({
    Source: requireFrom(),
    Destination: { ToAddresses: [message.to] },
    Message: {
      Subject: { Data: message.subject, Charset: 'UTF-8' },
      Body: {
        Text: { Data: message.text, Charset: 'UTF-8' },
        ...(message.html ? { Html: { Data: message.html, Charset: 'UTF-8' } } : {}),
      },
    },
  }))
}

async function sendViaSmtp(message: EmailMessage) {
  const transporter = env.EMAIL_SMTP_URL
    ? nodemailer.createTransport(env.EMAIL_SMTP_URL)
    : nodemailer.createTransport({
      host: env.EMAIL_SMTP_HOST,
      port: env.EMAIL_SMTP_PORT,
      secure: env.EMAIL_SMTP_PORT === 465,
      auth: env.EMAIL_SMTP_USER
        ? { user: env.EMAIL_SMTP_USER, pass: env.EMAIL_SMTP_PASS ?? '' }
        : undefined,
    })
  await transporter.sendMail({
    from: requireFrom(),
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  })
}

async function sendViaResend(message: EmailMessage) {
  if (!env.EMAIL_RESEND_API_KEY) throw new Error('EMAIL_RESEND_API_KEY is required for the resend driver')
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.EMAIL_RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: requireFrom(),
      to: [message.to],
      subject: message.subject,
      text: message.text,
      html: message.html,
    }),
  })
  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(`Resend rejected the message (${response.status})${detail ? `: ${detail}` : ''}`)
  }
}

function sendViaConsole(message: EmailMessage) {
  console.info('[email:console]', {
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  })
}

export async function sendEmail(message: EmailMessage) {
  switch (env.EMAIL_DRIVER) {
    case 'ses':
      return sendViaSes(message)
    case 'smtp':
      return sendViaSmtp(message)
    case 'resend':
      return sendViaResend(message)
    case 'console':
      return sendViaConsole(message)
    default:
      throw new Error(`Unsupported EMAIL_DRIVER: ${env.EMAIL_DRIVER}`)
  }
}

export function buildPasswordResetEmail(opts: { to: string; resetUrl: string }) {
  const subject = 'Reset your TradieMate password'
  const text = [
    'Reset your TradieMate password',
    '',
    'Use this link to choose a new password. It lasts 30 minutes and works once:',
    opts.resetUrl,
    '',
    "If you didn't ask for this, you can ignore this email.",
  ].join('\n')
  const html = `
    <p>Reset your TradieMate password</p>
    <p><a href="${opts.resetUrl}">Choose a new password</a></p>
    <p>Reset links last 30 minutes and work once.</p>
    <p>If you didn't ask for this, you can ignore this email.</p>
  `.trim()
  return { to: opts.to, subject, text, html }
}
