export function digitsOnly(value: string) {
  return value.replace(/\D/g, "")
}

export function sanitizeWhatsAppPhone(value: string) {
  let digits = digitsOnly(value)
  if (digits.startsWith("0")) digits = digits.slice(1)
  if (digits.length === 10) digits = `91${digits}`
  return digits
}

export const ADMIN_WHATSAPP = "9427724882"

export function whatsappHref(phone: string, text: string) {
  const to = sanitizeWhatsAppPhone(phone || ADMIN_WHATSAPP)
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`
}

export function siteLoginUrl() {
  const fromEnv = import.meta.env.VITE_SITE_URL as string | undefined
  if (fromEnv) return fromEnv.replace(/\/$/, "")
  const origin = window.location.origin
  const path = window.location.pathname.replace(/\/$/, "")
  return `${origin}${path}`
}

export function approvalMessage(
  name: string,
  email = "",
  password = "",
) {
  const login = `${siteLoginUrl()}#account`
  return [
    `Hi ${name || "there"}, your access to our jewellery catalogue is approved.`,
    `Log in here: ${login}`,
    email ? `Email: ${email}` : "",
    password ? `Password: ${password}` : "",
  ]
    .filter(Boolean)
    .join("\n")
}
