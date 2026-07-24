interface MessageProps {
  kind: 'success' | 'error'
  text: string
  onClose: () => void
}

/**
 * Hláška nad obsahem. Zelená pro potvrzení, červená pro chybu — v jinak
 * monochromatickém rozhraní je barva jediné, co rozliší „povedlo se" od
 * „nepovedlo se". Jde zavřít křížkem.
 */
export default function Message({ kind, text, onClose }: MessageProps) {
  return (
    <div className={`message ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <span>{text}</span>
      <button type="button" className="close" onClick={onClose} aria-label="Zavřít hlášku">
        ×
      </button>
    </div>
  )
}
