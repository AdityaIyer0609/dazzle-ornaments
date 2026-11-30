import { useAuth } from "../auth/AuthContext"
import { AppLink } from "./AppLink"
import { Icon } from "./Icon"

export function LoginPrompt() {
  const { loginPrompt, closeLoginPrompt } = useAuth()
  if (!loginPrompt) return null

  return (
    <div className="login-prompt" role="dialog" aria-modal="true" aria-labelledby="login-prompt-title">
      <button
        type="button"
        className="login-prompt-scrim"
        aria-label="Close"
        onClick={closeLoginPrompt}
      />
      <div className="login-prompt-card">
        <p className="eyebrow">Members only</p>
        <h2 id="login-prompt-title">{loginPrompt}</h2>
        <p>Request access, then log in once we approve your desk.</p>
        <div className="login-prompt-actions">
          <AppLink
            page="account"
            slug="request"
            className="button dark-button"
            onNavigate={closeLoginPrompt}
          >
            Request access
          </AppLink>
          <AppLink page="account" className="chip-button" onNavigate={closeLoginPrompt}>
            <Icon name="user" />
            Log in
          </AppLink>
        </div>
      </div>
    </div>
  )
}
