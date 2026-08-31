import { initials, formatDate } from './owner'

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function printStaffIdCard({
  name,
  jobTitle,
  cardNumber,
  branchName,
  tenantName,
  joinedAt,
  photoUrl,
  qrCode,
  primaryColor = '#4c1d95',
  secondaryColor = '#c9a227',
  logoPath,
}) {
  const popup = window.open('', '_blank', 'width=820,height=640')
  if (!popup) return
  const primary = esc(primaryColor || '#4c1d95')
  const accent = esc(secondaryColor || '#c9a227')
  const initialsText = initials(name)
  const joined = formatDate(joinedAt)
  const photo = photoUrl
    ? `<img src="${esc(photoUrl)}" alt="" />`
    : `<span>${esc(initialsText)}</span>`
  const logo = logoPath
    ? `<img class="logo" src="${esc(logoPath)}" alt="" />`
    : `<div class="logo-mark">${esc((tenantName || 'S')[0])}</div>`
  const qr = qrCode ? `<img class="qr" src="${esc(qrCode)}" alt="Attendance QR" />` : '<div class="qr-missing">QR shown only at issue time</div>'

  popup.document.write(`<!doctype html>
<html><head><title>Staff ID — ${esc(name)}</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Georgia, "Times New Roman", serif; background: #ece7dc; color: #111; }
  .sheet { display: flex; gap: 28px; justify-content: center; align-items: flex-start; padding: 16px; page-break-inside: avoid; break-inside: avoid; }
  .card { width: 320px; height: 500px; background: #fff; border-radius: 22px; overflow: hidden; position: relative; box-shadow: 0 12px 40px rgba(0,0,0,.18); page-break-inside: avoid; }
  .face { text-align: center; font-family: Inter, sans-serif; font-size: 10px; letter-spacing: .16em; text-transform: uppercase; color: #6b5a4e; margin-bottom: 8px; }
  .hole { width: 18px; height: 18px; border-radius: 50%; background: #ece7dc; border: 2px solid ${accent}; position: absolute; top: 10px; left: 50%; transform: translateX(-50%); }
  .front-head { background: ${primary}; color: ${accent}; text-align: center; padding: 36px 16px 22px; border-bottom: 3px solid ${accent}; }
  .logo, .logo-mark { width: 52px; height: 52px; margin: 0 auto 8px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: ${accent}; color: ${primary}; font-weight: 700; }
  .logo { object-fit: cover; background: #fff; }
  .tenant { letter-spacing: .18em; font-size: 13px; font-weight: 700; }
  .tag { font-size: 9px; letter-spacing: .22em; margin-top: 4px; opacity: .9; }
  .portrait { width: 132px; height: 132px; border-radius: 50%; border: 3px solid ${accent}; margin: 22px auto 12px; overflow: hidden; display: flex; align-items: center; justify-content: center; background: ${primary}; color: #fff; font-size: 36px; font-family: Inter, sans-serif; }
  .portrait img { width: 100%; height: 100%; object-fit: cover; }
  .who { text-align: center; color: ${primary}; }
  .who h1 { margin: 0; font-size: 22px; }
  .who p { margin: 4px 0 0; font-size: 13px; }
  .meta { display: flex; justify-content: space-between; padding: 18px 28px; font-family: Inter, sans-serif; font-size: 11px; }
  .meta span { display: block; color: ${primary}; letter-spacing: .12em; }
  .meta strong { display: block; margin-top: 4px; color: #111; }
  .front-foot { position: absolute; left: 0; right: 0; bottom: 0; background: ${primary}; color: #fff; text-align: center; padding: 12px 16px; font-size: 10px; letter-spacing: .12em; }
  .back { padding: 36px 22px 64px; }
  .pill { display: inline-block; background: ${primary}; color: #fff; font-size: 10px; letter-spacing: .16em; padding: 6px 12px; border-radius: 999px; }
  .rows { margin: 18px 0; font-family: Inter, sans-serif; font-size: 12px; }
  .rows div { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; border-bottom: 1px solid #f1f5f9; }
  .rows span { color: ${primary}; letter-spacing: .08em; font-size: 10px; }
  .qr { width: 150px; height: 150px; display: block; margin: 16px auto 6px; }
  .qr-missing, .scan { text-align: center; font-size: 11px; color: #475569; }
  .rule { height: 2px; background: ${accent}; margin: 10px 0 4px; }
  .property { font-size: 10px; color: ${primary}; text-align: center; margin-top: 10px; }
  .back-foot { position: absolute; left: 0; right: 0; bottom: 0; background: ${primary}; color: #fff; display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; padding: 10px 8px; font-size: 8px; letter-spacing: .04em; text-align: center; font-family: Inter, sans-serif; }
  @media print {
    body { background: #fff; }
    .sheet { padding: 0; gap: 20mm; }
    .face { display: none; }
  }
</style></head>
<body>
  <div class="sheet">
    <div>
      <div class="face">Front</div>
      <article class="card">
      <div class="hole"></div>
      <header class="front-head">
        ${logo}
        <div class="tenant">${esc(tenantName || 'STAFF')}</div>
        <div class="tag">STAFF IDENTITY</div>
      </header>
      <div class="portrait">${photo}</div>
      <div class="who">
        <h1>${esc(name)}</h1>
        <p>${esc(jobTitle || 'Staff')}</p>
      </div>
      <div class="meta">
        <div><span>STAFF ID</span><strong>${esc(cardNumber)}</strong></div>
        <div><span>JOINED</span><strong>${esc(joined)}</strong></div>
      </div>
      <footer class="front-foot">WE CARE. WE CREATE. YOU SHINE.</footer>
    </article>
    </div>
    <div>
      <div class="face">Back</div>
      <article class="card">
      <div class="hole"></div>
      <div class="back">
        <span class="pill">STAFF IDENTITY</span>
        <div class="rows">
          <div><span>STAFF ID</span><strong>${esc(cardNumber)}</strong></div>
          <div><span>FULL NAME</span><strong>${esc(name)}</strong></div>
          <div><span>POSITION</span><strong>${esc(jobTitle || 'Staff')}</strong></div>
          <div><span>BRANCH</span><strong>${esc(branchName || '—')}</strong></div>
          <div><span>TENANT</span><strong>${esc(tenantName || '—')}</strong></div>
        </div>
        <div class="rule"></div>
        ${qr}
        <p class="scan">Scan to record attendance.</p>
        <p class="property">This card is the property of ${esc(tenantName || 'the salon')}. If found, please return to the nearest branch.</p>
      </div>
      <footer class="back-foot">
        <div>DO NOT BEND</div>
        <div>KEEP DRY</div>
        <div>NOT TRANSFERABLE</div>
        <div>REPORT IF LOST</div>
      </footer>
    </article>
    </div>
  </div>
  <script>window.onload = () => window.print()</script>
</body></html>`)
  popup.document.close()
}
