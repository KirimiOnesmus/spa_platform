import { initials, formatDate } from '../../lib/owner'

export default function StaffIdPreview({ card, name, className = '' }) {
  const primary = card.primaryColor || '#4c1d95'
  const accent = card.secondaryColor || '#c9a227'
  const displayName = card.staffName || name || 'Staff'
  const duty = card.jobTitle || 'Staff'
  const photo = card.photoUrl
  const tenant = card.tenantName || 'STAFF'
  const cardNumber = card.card_number || card.cardNumber
  const joined = formatDate(card.joinedAt)
  const branch = card.branch_name || card.branchName || '—'
  const qr = card.qrCode

  return (
    <div className={`id-print-sheet ${className}`}>
      <article className="id-card">
        <p className="id-face-label">Front</p>
        <div className="id-card-body">
          <div className="id-hole" style={{ borderColor: accent }} />
          <header className="id-front-head" style={{ background: primary, color: accent, borderBottomColor: accent }}>
            {card.logoPath
              ? <img className="id-logo" src={card.logoPath} alt="" />
              : (
                <div className="id-logo-mark" style={{ background: accent, color: primary }}>
                  {tenant[0]}
                </div>
              )}
            <p className="id-tenant">{tenant}</p>
            <p className="id-tag">Staff identity</p>
          </header>
          <div
            className="id-portrait"
            style={{ background: primary, borderColor: accent }}
          >
            {photo
              ? <img src={photo} alt="" />
              : <span>{initials(displayName)}</span>}
          </div>
          <div className="id-who" style={{ color: primary }}>
            <h2>{displayName}</h2>
            <p>{duty}</p>
          </div>
          <div className="id-meta">
            <div>
              <span style={{ color: primary }}>Staff ID</span>
              <strong>{cardNumber}</strong>
            </div>
            <div>
              <span style={{ color: primary }}>Joined</span>
              <strong>{joined}</strong>
            </div>
          </div>
          <footer className="id-front-foot" style={{ background: primary }}>
            We care. We create. You shine.
          </footer>
        </div>
      </article>

      <article className="id-card">
        <p className="id-face-label">Back</p>
        <div className="id-card-body">
          <div className="id-hole" style={{ borderColor: accent }} />
          <div className="id-back">
            <span className="id-pill" style={{ background: primary }}>Staff identity</span>
            <div className="id-rows">
              <div><span style={{ color: primary }}>Staff ID</span><strong>{cardNumber}</strong></div>
              <div><span style={{ color: primary }}>Full name</span><strong>{displayName}</strong></div>
              <div><span style={{ color: primary }}>Position</span><strong>{duty}</strong></div>
              <div><span style={{ color: primary }}>Branch</span><strong>{branch}</strong></div>
              <div><span style={{ color: primary }}>Tenant</span><strong>{tenant}</strong></div>
            </div>
            <div className="id-rule" style={{ background: accent }} />
            {qr
              ? <img className="id-qr" src={qr} alt="Attendance QR" />
              : <p className="id-qr-missing">QR is printed when the card is issued.</p>}
            <p className="id-scan">Scan to record attendance.</p>
            <p className="id-property" style={{ color: primary }}>
              This card is the property of {tenant}. If found, please return to the nearest branch.
            </p>
          </div>
          <footer className="id-back-foot" style={{ background: primary }}>
            <span>Do not bend</span>
            <span>Keep dry</span>
            <span>Not transferable</span>
            <span>Report if lost</span>
          </footer>
        </div>
      </article>
    </div>
  )
}
