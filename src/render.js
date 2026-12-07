import { chromium } from "playwright"
import { GROUP, PowerState } from "./constants.js"

export async function renderDtekOneRowImage({
  todayData,
  dateLabel,
  cardHeading = "Графік відключень на сьогодні",
}) {
  console.log("🌀 Rendering 2-row schedule image...")

  const queueLabel = String(GROUP).replace(/^GPV/i, "")

  const buildRowTable = (startHour) => {
    let ths = ""
    let tds = ""

    for (let h = startHour; h < startHour + 12; h++) {
      const label = `${String(h).padStart(2, "0")}-${String(h + 1).padStart(2, "0")}`
      ths += `<th>${label}</th>`

      const st = todayData[h + 1]
      if (st === PowerState.OFF) {
        tds += `<td class="off"></td>`
      } else if (st === PowerState.HALF_ON) {
        tds += `<td class="half-on"></td>`
      } else if (st === PowerState.HALF_OFF) {
        tds += `<td class="half-off"></td>`
      } else {
        tds += `<td class="on"></td>`
      }
    }

    return `<table><tr>${ths}</tr><tr>${tds}</tr></table>`
  }

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>
    body {
      margin: 0;
      background: #ffffff;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
    }
    #w {
      display: inline-block;
      padding: 20px 24px;
    }
    .top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 14px;
      gap: 20px;
    }
    .t {
      font-size: 18px;
      font-weight: 700;
      color: #1e252b;
    }
    .b {
      background: #f3f5f7;
      border: 1px solid #d8dee4;
      border-radius: 6px;
      padding: 4px 12px;
      font-size: 14px;
      font-weight: 600;
      color: #1e252b;
    }
    table {
      border-collapse: collapse;
      margin-bottom: 12px;
    }
    th, td {
      border: 1px solid #cfd6dd;
      text-align: center;
      width: 48px;
    }
    th {
      background: #f5f7f9;
      font-size: 12px;
      font-weight: 600;
      color: #49525a;
      padding: 6px 2px;
    }
    td {
      height: 40px;
      padding: 0;
    }
    .on {
      background: #ffffff;
    }
    .off {
      background: #455a64;
    }
    .half-on {
      background: linear-gradient(90deg, #ffffff 50%, #455a64 50%);
    }
    .half-off {
      background: linear-gradient(90deg, #455a64 50%, #ffffff 50%);
    }
    .leg {
      display: flex;
      gap: 20px;
      margin-top: 4px;
      font-size: 13px;
      color: #49525a;
    }
    .li {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .lb {
      width: 20px;
      height: 20px;
      border: 1px solid #cfd6dd;
      border-radius: 4px;
      display: inline-block;
    }
  </style></head><body><div id="w">
    <div class="top">
      <div class="t">${cardHeading} (${dateLabel})</div>
      <div class="b">Черга ${queueLabel}</div>
    </div>
    ${buildRowTable(0)}
    ${buildRowTable(12)}
    <div class="leg">
      <div class="li"><span class="lb on"></span>Світло є</div>
      <div class="li"><span class="lb off"></span>Світла немає</div>
      <div class="li"><span class="lb half-on"></span>30 хв без світла</div>
    </div>
  </div></body></html>`

  const browser = await chromium.launch({ headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 450 }, deviceScaleFactor: 2 })
    await page.setContent(html)
    return await page.locator("#w").screenshot({ type: "png" })
  } finally {
    await browser.close()
  }
}
