import { createIcon } from "../create-icon"

/** Máy tính bảng */
export const TabletIcon = createIcon("TabletIcon", () => (
  <>
    <rect x="5" y="3" width="14" height="18" rx="2.5" fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--ic-line, currentColor)", strokeOpacity: "var(--ic-line-opacity, 1)" }} />
    <path d="M10.5 18h3" fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--ic-line, currentColor)", strokeOpacity: "var(--ic-line-opacity, 1)" }} />
  </>
))

export default TabletIcon
