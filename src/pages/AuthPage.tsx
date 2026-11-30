import { useEffect, useState, type FormEvent } from "react"
import { isAdminEmail, useAuth } from "../auth/AuthContext"
import { AppLink } from "../components/AppLink"
import { Icon } from "../components/Icon"
import { Page } from "../components/Page"
import { intendedSetKey } from "../data/catalog"
import {
  INDIAN_STATES,
  isGstin,
  isIndianMobile,
  isIndianPin,
} from "../data/india"

export function AuthPage({ tab = "login" }: { tab?: string }) {
  const { signIn, signUp } = useAuth()
  const [mode, setMode] = useState<"login" | "request">(
    tab === "request" ? "request" : "login",
  )
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [loginEmail, setLoginEmail] = useState("")
  const [missing, setMissing] = useState<string[]>([])
  const [gstin, setGstin] = useState("")
  const [mobile, setMobile] = useState("")

  useEffect(() => {
    setMode(tab === "request" ? "request" : "login")
  }, [tab])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setError("")
    setNotice("")
    setMissing([])
    const email = String(data.get("email") ?? "").trim()
    const password = String(data.get("password") ?? "")
    if (mode === "request") {
      const name = String(data.get("name") ?? "").trim()
      const company = String(data.get("company") ?? "").trim()
      const gstinValue = gstin.trim().toUpperCase()
      const state = String(data.get("state") ?? "").trim()
      const city = String(data.get("city") ?? "").trim()
      const zipcode = String(data.get("zipcode") ?? "").trim()
      const empty: string[] = []
      if (!name) empty.push("name")
      if (!company) empty.push("company")
      if (!isGstin(gstinValue)) empty.push("gstin")
      if (!email) empty.push("email")
      if (!isIndianMobile(mobile)) empty.push("phone")
      if (!state) empty.push("state")
      if (!city) empty.push("city")
      if (!isIndianPin(zipcode)) empty.push("zipcode")
      if (!password) empty.push("password")
      if (empty.length) {
        setMissing(empty)
        if (!isGstin(gstinValue) && gstinValue) {
          setError("GSTIN must be 15 characters in the official format.")
        } else if (!isIndianMobile(mobile) && mobile) {
          setError("Enter a 10-digit mobile number.")
        } else if (!isIndianPin(zipcode) && zipcode) {
          setError("Enter a 6-digit PIN code.")
        } else {
          setError("Fill every field to request access.")
        }
        return
      }
      if (password.length < 6) {
        setMissing(["password"])
        setError("Password must be at least 6 characters.")
        return
      }
    } else if (!email || !password) {
      setMissing([!email ? "email" : "", !password ? "password" : ""].filter(Boolean))
      setError("Enter email and password to log in.")
      return
    }
    setBusy(true)
    try {
      if (mode === "login") {
        await signIn(email, password)
        if (isAdminEmail(email)) {
          window.location.hash = "desk"
          return
        }
        const intended = sessionStorage.getItem(intendedSetKey())
        sessionStorage.removeItem(intendedSetKey())
        window.location.hash = intended ? `collections/${intended}` : "home"
      } else {
        const message = await signUp({
          name: String(data.get("name") ?? "").trim(),
          email,
          password,
          company: String(data.get("company") ?? "").trim(),
          phone: `+91${mobile.replace(/\D/g, "")}`,
          gstin: gstin.trim().toUpperCase(),
          state: String(data.get("state") ?? "").trim(),
          city: String(data.get("city") ?? "").trim(),
          zipcode: String(data.get("zipcode") ?? "").trim(),
        })
        setLoginEmail(email)
        setMode("login")
        setNotice(
          message ||
            "Request received. We will email and WhatsApp you when access is approved.",
        )
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not continue.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Page className="page-main">
      <section className="wrap auth-page access-page">
        <p className="eyebrow">Private catalogue</p>
        <h1>{mode === "login" ? "Log in" : "Request access"}</h1>
        <p className="auth-lead">
          Sets are public. Full designs unlock after we approve your desk.
        </p>
        <div className="auth-tabs">
          <button
            type="button"
            className={mode === "login" ? "selected" : ""}
            onClick={() => setMode("login")}
          >
            Log in
          </button>
          <button
            type="button"
            className={mode === "request" ? "selected" : ""}
            onClick={() => setMode("request")}
          >
            Request access
          </button>
        </div>
        <form className="cart-form auth-form" onSubmit={submit} noValidate>
          {mode === "request" && (
            <>
              <label className={missing.includes("name") ? "field-invalid" : ""}>
                Full name
                <input name="name" autoComplete="name" placeholder="As on GST certificate" />
              </label>
              <label className={missing.includes("company") ? "field-invalid" : ""}>
                Company
                <input name="company" autoComplete="organization" placeholder="Business name" />
              </label>
              <label className={missing.includes("gstin") ? "field-invalid" : ""}>
                GSTIN
                <input
                  name="gstin"
                  value={gstin}
                  maxLength={15}
                  autoCapitalize="characters"
                  autoComplete="off"
                  placeholder="15-character GSTIN"
                  onChange={(event) =>
                    setGstin(event.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ""))
                  }
                />
              </label>
            </>
          )}
          <label className={missing.includes("email") ? "field-invalid" : ""}>
            Email
            <input
              type="email"
              name="email"
              placeholder="name@company.com"
              defaultValue={loginEmail}
              key={loginEmail || "email"}
            />
          </label>
          {mode === "request" && (
            <>
              <label className={missing.includes("phone") ? "field-invalid" : ""}>
                Number
                <span className="phone-prefix">
                  <span className="phone-prefix-code">+91</span>
                  <input
                    name="phone"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    maxLength={10}
                    placeholder="10-digit mobile"
                    value={mobile}
                    onChange={(event) =>
                      setMobile(event.target.value.replace(/\D/g, "").slice(0, 10))
                    }
                  />
                </span>
              </label>
              <label className={missing.includes("state") ? "field-invalid" : ""}>
                State
                <select name="state" defaultValue="">
                  <option value="" disabled>
                    Select state
                  </option>
                  {INDIAN_STATES.map((state) => (
                    <option key={state} value={state}>
                      {state}
                    </option>
                  ))}
                </select>
              </label>
              <div>
                <label className={missing.includes("city") ? "field-invalid" : ""}>
                  City
                  <input name="city" autoComplete="address-level2" placeholder="City" />
                </label>
                <label className={missing.includes("zipcode") ? "field-invalid" : ""}>
                  Zipcode
                  <input
                    name="zipcode"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    maxLength={6}
                    placeholder="6-digit PIN"
                  />
                </label>
              </div>
            </>
          )}
          <label className={missing.includes("password") ? "field-invalid" : ""}>
            Password
            {mode === "request" ? (
              <span className="field-hint">You choose this. We send it back when you are approved.</span>
            ) : null}
            <span className="password-field">
              <input
                type={showPassword ? "text" : "password"}
                name="password"
                minLength={6}
                placeholder="At least 6 characters"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
              />
              <button
                type="button"
                className="password-toggle"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((open) => !open)}
              >
                <Icon name={showPassword ? "eyeOff" : "eye"} />
              </button>
            </span>
          </label>
          {error && (
            <p className="qty-error" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="auth-success" role="status">
              {notice}
            </p>
          )}
          <button className="button dark-button" type="submit" disabled={busy}>
            {busy
              ? "Please wait…"
              : mode === "login"
                ? "Log in"
                : "Request access"}
          </button>
        </form>
        <AppLink page="collections" className="chip-button">
          Back to sets <Icon name="arrow" />
        </AppLink>
      </section>
    </Page>
  )
}
