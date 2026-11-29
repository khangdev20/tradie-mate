import twilio from 'twilio'

// Gửi SMS qua Twilio. Dùng cho OTP đăng nhập (thay Supabase SMS).
// Trong dev, nếu thiếu cấu hình Twilio thì chỉ log ra console.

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
    // Dev: không có Twilio thật thì chỉ in ra để test luồng.
    console.log(`[DEV SMS] -> ${to}: ${body}`)
    return
  }

  await c.messages.create({ to, from, body })
}

export async function sendOtpSms(to: string, code: string): Promise<void> {
  await sendSms(to, `TradieMate: mã xác thực của bạn là ${code}. Mã hết hạn sau 5 phút.`)
}
