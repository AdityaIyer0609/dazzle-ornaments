import { useState } from "react"
import { nav } from "../data/site"
import type { Page } from "../data/site"
import { useAuth } from "../auth/AuthContext"
import { useCart } from "../cart/CartContext"
import { AppLink } from "./AppLink"
import { Icon } from "./Icon"

export function Header({ page }: { page: Page }) {
  const [open, setOpen] = useState(false)
  const { count, toast } = useCart()
  const { user, approved, isAdmin, profile, signOut } = useAuth()

  return (
    <>
      <div className="announcement">
        Wholesale desk · design-wise weight, MOQ and wastage · Rajkot
      </div>
      {user && profile?.status === "pending" && !approved && (
        <div className="access-banner">
          Your access request is pending approval. Keep this tab open for automatic
          unlock, or we will notify you via Email/WhatsApp once approved.
        </div>
      )}
      <header className="header">
        <button
          className="menu-trigger"
          type="button"
          aria-label="Open menu"
          onClick={() => setOpen(true)}
        >
          <Icon name="menu" />
        </button>
        <AppLink page="home" className="brand">
          <img src="/dazzle-logo.png" alt="Dazzle Ornaments Pvt. Ltd." />
        </AppLink>
        <nav className="desktop-nav">
          {nav.map(([href, label]) => (
            <AppLink
              key={href}
              page={href}
              className={page === href ? "active" : ""}
            >
              {label}
            </AppLink>
          ))}
        </nav>
        <div className="header-actions">
          {user && (
            <AppLink page="search" aria-label="Search">
              <Icon name="search" />
            </AppLink>
          )}
          {user && isAdmin && (
            <AppLink
              page="desk"
              className={page === "desk" ? "active" : ""}
              aria-label="Access desk"
            >
              <span className="account-label">Desk</span>
            </AppLink>
          )}
          {user ? (
            <AppLink
              page="account"
              className={page === "account" ? "active" : ""}
              aria-label="Account"
            >
              <Icon name="user" />
              <span className="account-label">Account</span>
            </AppLink>
          ) : (
            <>
              <AppLink
                page="account"
                className={page === "account" ? "active" : ""}
                aria-label="Log in"
              >
                <Icon name="user" />
                <span className="account-label">Log in</span>
              </AppLink>
              <AppLink
                page="account"
                slug="request"
                className="request-access-link"
                aria-label="Request access"
              >
                <span className="account-label">Request access</span>
              </AppLink>
            </>
          )}
          {user && (
            <AppLink
              page="cart"
              className={`cart-link ${page === "cart" ? "active" : ""}`}
              aria-label={count > 0 ? `Cart, ${count} designs` : "Cart"}
            >
              <Icon name="bag" />
              <span>Cart</span>
              {count > 0 && <b>{count}</b>}
            </AppLink>
          )}
        </div>
      </header>
      <div className={`mobile-menu ${open ? "open" : ""}`}>
        <button
          className="menu-close"
          type="button"
          aria-label="Close menu"
          onClick={() => setOpen(false)}
        >
          <Icon name="close" />
        </button>
        <img src="/dazzle-logo.png" alt="Dazzle Ornaments" />
        <div>
          {nav.map(([href, label], index) => (
            <AppLink
              key={href}
              page={href}
              onNavigate={() => setOpen(false)}
            >
              <span>0{index + 1}</span>
              {label}
            </AppLink>
          ))}
          {user ? (
            <AppLink page="account" onNavigate={() => setOpen(false)}>
              <span>06</span>
              Account
            </AppLink>
          ) : (
            <>
              <AppLink page="account" onNavigate={() => setOpen(false)}>
                <span>06</span>
                Log in
              </AppLink>
              <AppLink page="account" slug="request" onNavigate={() => setOpen(false)}>
                <span>07</span>
                Request access
              </AppLink>
            </>
          )}
          {user && isAdmin && (
            <AppLink page="desk" onNavigate={() => setOpen(false)}>
              <span>08</span>
              Desk
            </AppLink>
          )}
          {user && (
            <button
              type="button"
              className="guest-menu-link"
              onClick={() => {
                setOpen(false)
                void signOut()
              }}
            >
              <span>09</span>
              Log out
            </button>
          )}
        </div>
        <p>Rajkot · Gujarat · India</p>
      </div>
      {user && toast && (
        <AppLink page="cart" className="cart-toast">
          {toast} · Open cart <Icon name="arrow" />
        </AppLink>
      )}
    </>
  )
}
