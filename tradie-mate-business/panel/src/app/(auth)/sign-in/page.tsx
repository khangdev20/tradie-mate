import { redirect } from 'next/navigation'
import { env } from '../../../config/env'

/**
 * Panel không có form signin riêng (ADR-0009 / spec): chuyển sang Better Auth của core,
 * core signin xong gửi người dùng về panel /sites. Panel không bao giờ giữ token;
 * trình duyệt gửi cookie Better Auth sang business API.
 */
export default function SignInPage() {
  const panelCallback = `${env.PANEL_URL ?? ''}/sites`
  const target = `${env.CORE_AUTH_URL}/sign-in?redirect=${encodeURIComponent(panelCallback)}`
  redirect(target)
}
