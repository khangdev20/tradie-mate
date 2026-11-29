import twilio from 'twilio'

// Send SMS via Twilio for sign-in OTPs, replacing Supabase SMS.
// In development, log to the console if Twilio is unconfigured.

let client: twilio.Twilio | null = null

function getClient(): twilio.Twilio | null {
  if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN) {
    return null
  }
  if (!client) {
    client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN)
  }
  return client
}

export async function sendSms(to: string, body: string): Promise<void> {
  const c = getClient()
  const from = process.env.TWILIO_FROM_NUMBER

  if (!c || !from) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Twilio is not configured — cannot send SMS in production.')
    }
    // In development, log the SMS to test the flow without Twilio.
    console.log(`[DEV SMS] -> ${to}: ${body}`)
    return
  }

  await c.messages.create({ to, from, body })
}

export async function sendOtpSms(to: string, code: string): Promise<void> {
  await sendSms(to, `TradieMate: mã xác thực của bạn là ${code}. Mã hết hạn sau 5 phút.`)
}
