import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import type { Session, User } from "@supabase/supabase-js"
import { supabase } from "../lib/supabase"
import { sanitizeWhatsAppPhone } from "../lib/phone"

export type AccessStatus = "pending" | "approved" | "rejected"

export type Profile = {
  id: string
  full_name: string
  company: string
  phone: string
  email: string
  status: AccessStatus
  role: "buyer" | "admin"
}

type AuthContextValue = {
  ready: boolean
  user: User | null
  profile: Profile | null
  approved: boolean
  isAdmin: boolean
  signIn: (email: string, password: string) => Promise<void>
  signUp: (input: {
    name: string
    email: string
    password: string
    company?: string
    phone?: string
    gstin?: string
    state?: string
    city?: string
    zipcode?: string
  }) => Promise<string | void>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
  loginPrompt: string | null
  askLogin: (message?: string) => void
  closeLoginPrompt: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export const ADMIN_EMAILS = [
  "crn7forlife@gmail.com",
  "djr00774@gmail.com",
] as const

export function isAdminEmail(email: string) {
  return ADMIN_EMAILS.some((item) => item === email.trim().toLowerCase())
}

function metaOf(user: User) {
  const meta = user.user_metadata ?? {}
  return {
    full_name: String(meta.full_name ?? meta.name ?? ""),
    company: String(meta.company ?? ""),
    phone: String(meta.phone ?? ""),
  }
}

async function readProfile(user: User): Promise<Profile> {
  const client = supabase
  const email = user.email ?? ""
  const meta = metaOf(user)
  const fallback: Profile = {
    id: user.id,
    email,
    ...meta,
    status: "approved",
    role: "buyer",
  }
  if (!client) return fallback
  const { data, error } = await client
    .from("profiles")
    .select("id, full_name, company, phone, status, role")
    .eq("id", user.id)
    .maybeSingle()
  if (error) return fallback
  const status = data?.status
  const role = data?.role
  const profile: Profile = {
    id: user.id,
    email,
    full_name: data?.full_name || meta.full_name,
    company: data?.company || meta.company,
    phone: data?.phone || meta.phone,
    status:
      status === "pending" || status === "approved" || status === "rejected"
        ? status
        : "approved",
    role: role === "admin" ? "admin" : "buyer",
  }
  const needsWrite =
    !data ||
    data.full_name !== profile.full_name ||
    data.company !== profile.company ||
    data.phone !== profile.phone
  if (needsWrite && (profile.full_name || profile.company || profile.phone)) {
    await client.from("profiles").upsert({
      id: user.id,
      full_name: profile.full_name,
      company: profile.company,
      phone: profile.phone,
    })
  }
  return profile
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [ready, setReady] = useState(false)
  const [loginPrompt, setLoginPrompt] = useState<string | null>(null)

  useEffect(() => {
    const client = supabase
    if (!client) {
      setReady(true)
      return
    }
    client.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setReady(true)
    })
    const { data } = client.auth.onAuthStateChange((_event, next) => {
      setSession(next)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const refreshProfile = useCallback(async () => {
    if (!session?.user) {
      setProfile(null)
      return
    }
    const next = await readProfile(session.user)
    if (supabase) {
      await supabase.rpc("ensure_tester_admin").then(
        () => undefined,
        () => undefined,
      )
      setProfile(await readProfile(session.user))
      return
    }
    setProfile(next)
  }, [session?.user])

  useEffect(() => {
    void refreshProfile()
  }, [refreshProfile])

  useEffect(() => {
    if (!session?.user || profile?.status !== "pending") return
    const timer = window.setInterval(() => {
      void refreshProfile()
    }, 15000)
    return () => window.clearInterval(timer)
  }, [profile?.status, refreshProfile, session?.user])

  const signIn = useCallback(async (email: string, password: string) => {
    const client = supabase
    if (!client) throw new Error("Supabase is not configured.")
    const { data, error } = await client.auth.signInWithPassword({ email, password })
    if (error) {
      if (/email not confirmed/i.test(error.message)) {
        throw new Error(
          "Email is not confirmed yet. Run supabase/auth.sql in the SQL editor, then try again.",
        )
      }
      throw new Error(error.message)
    }
    if (data.user && !isAdminEmail(data.user.email ?? email)) {
      const next = await readProfile(data.user)
      if (next.status === "rejected") {
        await client.auth.signOut()
        throw new Error("This access request was not approved.")
      }
    }
  }, [])

  const signUp = useCallback(
    async (input: {
      name: string
      email: string
      password: string
      company?: string
      phone?: string
      gstin?: string
      state?: string
      city?: string
      zipcode?: string
    }) => {
      const client = supabase
      if (!client) throw new Error("Supabase is not configured.")
      const phone = input.phone ? sanitizeWhatsAppPhone(input.phone) : ""
      const logged = await client.rpc("log_access_request", {
        p_name: input.name,
        p_email: input.email,
        p_phone: phone,
        p_company: input.company ?? "",
        p_gstin: input.gstin ?? "",
        p_state: input.state ?? "",
        p_city: input.city ?? "",
        p_zipcode: input.zipcode ?? "",
        p_password: input.password,
      })
      if (logged.error) throw new Error(logged.error.message)

      const { data, error } = await client.auth.signUp({
        email: input.email,
        password: input.password,
        options: {
          data: {
            full_name: input.name,
            company: input.company ?? "",
            phone,
            gstin: input.gstin ?? "",
            state: input.state ?? "",
            city: input.city ?? "",
            zipcode: input.zipcode ?? "",
          },
        },
      })
      if (error && !/already|registered|exists/i.test(error.message)) {
        throw new Error(error.message)
      }
      if (data.user) {
        await client.from("profiles").upsert({
          id: data.user.id,
          full_name: input.name,
          company: input.company ?? "",
          phone,
          gstin: input.gstin ?? "",
          state: input.state ?? "",
          city: input.city ?? "",
          zipcode: input.zipcode ?? "",
          status: "pending",
          role: "buyer",
        })
      }
      if (data.session) await client.auth.signOut()
      return "Request received. Keep this tab, or wait for Email / WhatsApp when access is approved, then log in with this email and password."
    },
    [],
  )

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut()
    window.location.hash = "home"
  }, [])

  const askLogin = useCallback((message?: string) => {
    setLoginPrompt(
      message ?? "Request access or log in to open this set.",
    )
  }, [])

  const closeLoginPrompt = useCallback(() => setLoginPrompt(null), [])

  const isAdmin = Boolean(session?.user && profile?.role === "admin")
  const approved = Boolean(
    session?.user && (isAdmin || profile?.status === "approved"),
  )

  const value = useMemo(
    () => ({
      ready,
      user: session?.user ?? null,
      profile,
      approved,
      isAdmin,
      signIn,
      signUp,
      signOut,
      refreshProfile,
      loginPrompt,
      askLogin,
      closeLoginPrompt,
    }),
    [
      askLogin,
      approved,
      closeLoginPrompt,
      isAdmin,
      loginPrompt,
      profile,
      ready,
      refreshProfile,
      session?.user,
      signIn,
      signOut,
      signUp,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error("useAuth must be used within AuthProvider")
  return value
}
