import { useCallback, useEffect, useState } from "react"
import { useAuth } from "../auth/AuthContext"
import { AppLink } from "../components/AppLink"
import { Icon } from "../components/Icon"
import { Page } from "../components/Page"
import { requireSupabase } from "../lib/supabase"
import {
  ADMIN_WHATSAPP,
  approvalMessage,
  siteLoginUrl,
  whatsappHref,
} from "../lib/phone"

type RequestRow = {
  id: string
  full_name: string
  email: string
  phone: string
  status: string
  created_at: string
  company?: string
  gstin?: string
  state?: string
  city?: string
  zipcode?: string
  login_password?: string
}

const GST_TAXPAYER_SEARCH = "https://services.gst.gov.in/services/searchtp"

function requestMeta(row: RequestRow) {
  const place = [row.city, row.state, row.zipcode].filter(Boolean).join(", ")
  return [row.company, row.email, row.phone, place].filter(Boolean).join(" · ")
}

async function verifyGstin(gstin: string) {
  const value = gstin.trim().toUpperCase()
  if (value) {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      /* paste from the GSTIN shown on the card */
    }
  }
  window.open(GST_TAXPAYER_SEARCH, "_blank", "noopener,noreferrer")
}

function GstinLine({ gstin }: { gstin?: string }) {
  const value = gstin?.trim()
  if (!value) return <small>No GSTIN</small>
  return (
    <p className="desk-gstin">
      <span>{value}</span>
      <button type="button" className="chip-button" onClick={() => void verifyGstin(value)}>
        <Icon name="shield" />
        Verify GSTIN
      </button>
    </p>
  )
}

function openWhatsApp(row: RequestRow) {
  const href = whatsappHref(
    row.phone || ADMIN_WHATSAPP,
    approvalMessage(row.full_name, row.email, row.login_password ?? ""),
  )
  window.open(href, "_blank", "noopener,noreferrer")
}

export function AdminDesk() {
  const { ready, user, isAdmin, refreshProfile, signOut } = useAuth()
  const [tab, setTab] = useState<"pending" | "approved">("pending")
  const [rows, setRows] = useState<RequestRow[]>([])
  const [error, setError] = useState("")
  const [busyId, setBusyId] = useState("")
  const [whatsAppHref, setWhatsAppHref] = useState("")

  const load = useCallback(async () => {
    const client = requireSupabase()
    const { data, error: rpcError } = await client.rpc("admin_list_requests")
    if (rpcError) throw new Error(rpcError.message)
    setRows((data as RequestRow[]) ?? [])
  }, [])

  useEffect(() => {
    if (!ready || !user || !isAdmin) return
    void (async () => {
      try {
        await requireSupabase().rpc("ensure_tester_admin")
        await refreshProfile()
        await load()
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load requests.")
      }
    })()
  }, [isAdmin, load, ready, refreshProfile, user])

  async function approve(row: RequestRow) {
    const href = whatsappHref(
      row.phone || ADMIN_WHATSAPP,
      approvalMessage(row.full_name, row.email, row.login_password ?? ""),
    )
    setWhatsAppHref(href)
    window.open(href, "_blank", "noopener,noreferrer")
    setBusyId(row.id)
    setError("")
    try {
      const client = requireSupabase()
      await client.rpc("ensure_tester_admin")
      const { error: rpcError } = await client.rpc("approve_access", {
        target: row.id,
        login_url: `${siteLoginUrl()}#account`,
      })
      if (rpcError) throw new Error(rpcError.message)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not approve.")
    } finally {
      setBusyId("")
    }
  }

  async function reject(row: RequestRow) {
    setBusyId(row.id)
    setError("")
    try {
      const client = requireSupabase()
      await client.rpc("ensure_tester_admin")
      const { error: rpcError } = await client.rpc("reject_access", {
        target: row.id,
      })
      if (rpcError) throw new Error(rpcError.message)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reject.")
    } finally {
      setBusyId("")
    }
  }

  if (!ready) {
    return (
      <Page className="page-main">
        <section className="account-page wrap">
          <p className="eyebrow">Desk</p>
          <h1>Loading…</h1>
        </section>
      </Page>
    )
  }

  if (!user || !isAdmin) {
    return (
      <Page className="page-main">
        <section className="account-page wrap">
          <p className="eyebrow">Desk</p>
          <h1>Admin log in</h1>
          <p className="small-note">
            Sign in with an admin email to open access requests.
          </p>
          <div className="desk-head-links">
            <AppLink page="account" className="chip-button">
              <Icon name="user" />
              <span>Log in</span>
            </AppLink>
            {user && (
              <button type="button" className="chip-button" onClick={() => void signOut()}>
                <Icon name="logOut" />
                Log out
              </button>
            )}
          </div>
        </section>
      </Page>
    )
  }

  const pending = rows.filter((row) => row.status === "pending")
  const approvedAccounts = rows.filter((row) => row.status === "approved")

  return (
    <Page className="page-main">
      <section className="account-page wrap">
        <div className="account-head">
          <div>
            <p className="eyebrow">Wholesale desk</p>
            <h1>Wholesale desk</h1>
          </div>
          <div className="desk-head-links">
            <button type="button" className="chip-button" onClick={() => void load()}>
              <Icon name="refresh" />
              Refresh
            </button>
            <AppLink page="account" className="chip-button">
              <Icon name="user" />
              Your account
            </AppLink>
            <button type="button" className="chip-button" onClick={() => void signOut()}>
              <Icon name="logOut" />
              Log out
            </button>
          </div>
        </div>
        {error && (
          <p className="qty-error" role="alert">
            {error}
          </p>
        )}
        {whatsAppHref && (
          <p className="small-note">
            WhatsApp blocked?{" "}
            <a href={whatsAppHref} target="_blank" rel="noreferrer">
              Open the last approval message
            </a>
          </p>
        )}
        <p className="small-note">
          Verify GSTIN copies the number and opens the GST Search Taxpayer page —
          paste, solve the captcha, then Approve or Reject. Approve emails the
          buyer and opens WhatsApp.
        </p>
        <div className="auth-tabs desk-tabs">
          <button
            type="button"
            className={tab === "pending" ? "selected" : ""}
            onClick={() => setTab("pending")}
          >
            Pending{pending.length ? ` (${pending.length})` : ""}
          </button>
          <button
            type="button"
            className={tab === "approved" ? "selected" : ""}
            onClick={() => setTab("approved")}
          >
            Approved{approvedAccounts.length ? ` (${approvedAccounts.length})` : ""}
          </button>
        </div>
        {tab === "pending" ? (
          <div className="desk-list">
            {!pending.length && (
              <p className="small-note">No pending requests.</p>
            )}
            {pending.map((row) => (
              <article key={row.id} className="order-card desk-card">
                <div>
                  <p className="eyebrow">{row.status}</p>
                  <strong>{row.full_name || "—"}</strong>
                  <GstinLine gstin={row.gstin} />
                  <small>{requestMeta(row)}</small>
                </div>
                <div className="desk-actions">
                  <button
                    type="button"
                    className="chip-button reject"
                    disabled={busyId === row.id}
                    onClick={() => void reject(row)}
                  >
                    <Icon name="close" />
                    Reject
                  </button>
                  <button
                    type="button"
                    className="button dark-button"
                    disabled={busyId === row.id}
                    onClick={() => void approve(row)}
                  >
                    {busyId === row.id ? "Please wait…" : "Approve"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="desk-list">
            {!approvedAccounts.length && (
              <p className="small-note">No approved requests yet.</p>
            )}
            {approvedAccounts.map((row) => (
              <article key={row.id} className="order-card desk-card">
                <div>
                  <p className="eyebrow">{row.status}</p>
                  <strong>{row.full_name || "—"}</strong>
                  <GstinLine gstin={row.gstin} />
                  <small>{requestMeta(row)}</small>
                </div>
                <div className="desk-actions">
                  <button
                    type="button"
                    className="chip-button"
                    onClick={() => openWhatsApp(row)}
                  >
                    <Icon name="chat" />
                    WhatsApp
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </Page>
  )
}
