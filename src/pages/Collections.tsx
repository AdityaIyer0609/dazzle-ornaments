import { useMemo, useState } from "react"
import { motion, useReducedMotion } from "motion/react"
import { useAuth } from "../auth/AuthContext"
import { AuthPage } from "./AuthPage"
import {
  catalog,
  coversWeight,
  families,
  familyCount,
  familyCover,
  familyName,
  intendedSetKey,
  type FamilyId,
} from "../data/catalog"
import { Page } from "../components/Page"
import { ProductCard } from "../components/ProductCard"
import { revealProps } from "../components/motion"
import { AppLink } from "../components/AppLink"
import { Icon } from "../components/Icon"

export function Collections({ familySlug }: { familySlug?: string }) {
  const { approved } = useAuth()
  const setId = families.some((item) => item.id === familySlug)
    ? (familySlug as FamilyId)
    : null
  const [mode, setMode] = useState<"design" | "weight">("design")
  const [grams, setGrams] = useState(2.4)
  const reduce = useReducedMotion()

  const visible = useMemo(() => {
    if (!setId) return []
    const rows = catalog.filter((item) => {
      const familyOk = item.family === setId
      const weightOk = mode === "design" || coversWeight(item, grams)
      return familyOk && weightOk
    })
    if (mode === "weight") {
      return [...rows].sort((a, b) => a.weight - b.weight)
    }
    return [...rows].sort((a, b) => {
      const name = a.name.localeCompare(b.name)
      return name !== 0 ? name : a.weight - b.weight
    })
  }, [grams, mode, setId])

  function openSet(id: FamilyId) {
    if (approved) {
      window.location.hash = `collections/${id}`
      return
    }
    sessionStorage.setItem(intendedSetKey(), id)
    window.location.hash = "account/request"
  }

  if (setId && !approved) {
    return <AuthPage tab="request" />
  }

  if (!setId) {
    return (
      <Page className="page-main">
        <section className="catalog-hero">
          <motion.p className="eyebrow" {...revealProps(reduce)}>
            Wholesale catalogue
          </motion.p>
          <motion.h1 {...revealProps(reduce, 0.05)}>
            Sets,
            <br />
            then <em>designs.</em>
          </motion.h1>
          <motion.p {...revealProps(reduce, 0.1)}>
            {approved
              ? "Open a set to see every design and weight in that line."
              : "Choose a set to request access. Full weights, MOQ and enquiry stay behind approval."}
          </motion.p>
        </section>
        <section className="catalog wrap">
          <div className="catalog-sets">
            {families.map((item) => {
              const count = familyCount(item.id)
              return (
                <button
                  key={item.id}
                  type="button"
                  className="collection-tile catalog-set"
                  onClick={() => openSet(item.id)}
                >
                  <img src={familyCover(item.id)} alt={item.name} />
                  <span>
                    <small>
                      {count} {count === 1 ? "design" : "designs"}
                    </small>
                    {item.name}
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      </Page>
    )
  }

  return (
    <Page className="page-main">
      <section className="catalog-hero">
        <motion.p className="eyebrow" {...revealProps(reduce)}>
          {familyName(setId)}
        </motion.p>
        <motion.h1 {...revealProps(reduce, 0.05)}>
          Same design,
          <br />
          different <em>weights.</em>
        </motion.h1>
        <motion.p {...revealProps(reduce, 0.1)}>
          Each card is one gram in this set. Pick the photo, then the piece count.
        </motion.p>
        <AppLink page="collections" className="chip-button">
          All sets <Icon name="arrow" />
        </AppLink>
      </section>
      <section className="catalog wrap">
        <div className="browse-switch" role="tablist" aria-label="Browse mode">
          <button
            type="button"
            className={mode === "design" ? "selected" : ""}
            onClick={() => setMode("design")}
          >
            Design-wise weight
          </button>
          <button
            type="button"
            className={mode === "weight" ? "selected" : ""}
            onClick={() => setMode("weight")}
          >
            Weight-wise design
          </button>
        </div>
        {mode === "weight" && (
          <div className="weight-seek">
            <div>
              <p className="eyebrow">Around this gram</p>
              <strong className="num">{grams.toFixed(1)} g</strong>
            </div>
            <input
              type="range"
              min={0.6}
              max={12}
              step={0.1}
              value={grams}
              onChange={(event) => setGrams(Number(event.target.value))}
              aria-label="Target weight in grams"
            />
            <span>Designs whose photo sits near this weight.</span>
          </div>
        )}
        <div className="filters">
          <span>{visible.length} weights</span>
        </div>
        {visible.length ? (
          <div className="product-grid catalog-grid">
            {visible.map((item, index) => (
              <ProductCard key={item.id} item={item} index={index} />
            ))}
          </div>
        ) : (
          <div className="empty">
            <span>DO</span>
            <h2>No designs in this window.</h2>
            <p>Ease the target weight, or switch back to design-wise browsing.</p>
          </div>
        )}
      </section>
    </Page>
  )
}
