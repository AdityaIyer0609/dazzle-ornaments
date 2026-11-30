export function Icon({
  name,
}: {
  name:
    | "search"
    | "menu"
    | "close"
    | "arrow"
    | "bag"
    | "plus"
    | "minus"
    | "upload"
    | "zoom"
    | "user"
    | "eye"
    | "eyeOff"
    | "check"
    | "refresh"
    | "logOut"
    | "shield"
    | "home"
    | "chat"
}) {
  const paths = {
    search: (
      <>
        <circle cx="11" cy="11" r="6.5" />
        <path d="m16 16 4 4" />
      </>
    ),
    menu: <path d="M3 7h18M3 17h18" />,
    close: <path d="m5 5 14 14M19 5 5 19" />,
    arrow: <path d="M4 12h16m-5-5 5 5-5 5" />,
    bag: (
      <>
        <path d="M6 8h12l-.7 12.2a1 1 0 0 1-1 .8H7.7a1 1 0 0 1-1-.8L6 8Z" />
        <path d="M9 8V7a3 3 0 0 1 6 0v1" />
      </>
    ),
    plus: <path d="M12 6v12M6 12h12" />,
    minus: <path d="M6 12h12" />,
    upload: (
      <>
        <path d="M12 16V6m0 0 4 4M12 6 8 10" />
        <path d="M5 18h14" />
      </>
    ),
    zoom: (
      <>
        <circle cx="10.5" cy="10.5" r="6" />
        <path d="m15.2 15.2 5.3 5.3" />
        <path d="M10.5 8v5M8 10.5h5" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="3.2" />
        <path d="M5 19c1.4-3.2 3.8-5 7-5s5.6 1.8 7 5" />
      </>
    ),
    eye: (
      <>
        <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" />
        <circle cx="12" cy="12" r="2.6" />
      </>
    ),
    eyeOff: (
      <>
        <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" />
        <circle cx="12" cy="12" r="2.6" />
        <path d="m5 19 14-14" />
      </>
    ),
    check: <path d="M5 12.5 9.5 17 19 7" />,
    refresh: (
      <>
        <path d="M20 12a8 8 0 1 1-2.2-5.5" />
        <path d="M20 5v5h-5" />
      </>
    ),
    logOut: (
      <>
        <path d="M10 7V5.5A1.5 1.5 0 0 1 11.5 4h7A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 10 18.5V17" />
        <path d="M4 12h11M12 9l3 3-3 3" />
      </>
    ),
    shield: (
      <>
        <path d="M12 3.5 19 6.5v5.2c0 4.4-2.9 7.4-7 8.8-4.1-1.4-7-4.4-7-8.8V6.5Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    home: (
      <>
        <path d="m4 11 8-7 8 7" />
        <path d="M6 10.5V20h12v-9.5" />
      </>
    ),
    chat: (
      <>
        <path d="M5 18.5 4 21l3.2-1.2A9 9 0 1 0 5 18.5Z" />
      </>
    ),
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="icon">
      {paths[name]}
    </svg>
  )
}
