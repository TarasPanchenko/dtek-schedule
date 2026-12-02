import { chromium } from "playwright"
import { GROUP, PowerState } from "./constants.js"

export async function renderDtekOneRowImage({ todayData, dateLabel }) {
  console.log("🌀 Rendering DTEK-style 1-row schedule...")

  const boltSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#5A636B" stroke-width="2"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`

  let ths = ""
  let tds = ""

  for (let h = 0; h < 24; h++) {
    const label = `${String(h).padStart(2, "0")}-${String(h + 1).padStart(2, "0")}`
    ths += `<th>${label}</th>`

    const st = todayData[h + 1]
    if (st === PowerState.OFF) {
      tds += `<td class="off">${boltSvg}</td>`
    } else if (st === PowerState.HALF_ON) {
      tds += `<td class="half"><div class="on"></div><div class="off">${boltSvg}</div></td>`
    } else if (st === PowerState.HALF_OFF) {
      tds += `<td class="half"><div class="off">${boltSvg}</div><div class="on"></div></td>`
    } else {
      tds += `<td class="on"></td>`
    }
  }

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>
    body{margin:0;background:#fff;font-family:Arial,sans-serif}
    #w{display:inline-block;padding:18px 22px}
    .top{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}
    .t{font-size:17px;font-weight:700;color:#1e252b}
    .b{background:#f3f5f7;border:1px solid #d8dee4;border-radius:6px;padding:4px 10px;font-size:13px;font-weight:600}
    table{border-collapse:collapse}
    th,td{border:1px solid #cfd6dd;text-align:center}
    th{background:#f5f7f9;font-size:11px;color:#49525a;padding:6px 4px;min-width:36px}
    td{height:44px;padding:0}
    .on{background:#fff}
    .off{background:#e2e6ea}
    .half{width:44px}
    .half div{display:inline-flex;align-items:center;justify-content:center;width:50%;height:44px;vertical-align:top}
    .half svg{width:12px;height:12px}
    .leg{display:flex;gap:18px;margin-top:12px;font-size:13px;color:#49525a}
    .li{display:flex;align-items:center;gap:6px}
    .lb{width:20px;height:20px;border:1px solid #cfd6dd;border-radius:4px;display:flex;align-items:center;justify-content:center}
  </style></head><body><div id="w">
    <div class="top"><div class="t">Графік відключень на сьогодні (${dateLabel})</div><div class="b">Черга ${GROUP}</div></div>
    <table><tr>${ths}</tr><tr>${tds}</tr></table>
    <div class="leg">
      <div class="li"><span class="lb"></span>Світло є</div>
      <div class="li"><span class="lb off">${boltSvg}</span>Світла немає</div>
      <div class="li"><span class="lb" style="background:linear-gradient(90deg,#fff 50%,#e2e6ea 50%)"></span>30 хв</div>
    </div>
  </div></body></html>`

  const browser = await chromium.launch({ headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 350 }, deviceScaleFactor: 2 })
    await page.setContent(html)
    return await page.locator("#w").screenshot({ type: "png" })
  } finally {
    await browser.close()
  }
}
