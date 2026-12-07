import dns from "node:dns"
dns.setDefaultResultOrder("ipv4first")

import { chromium } from "playwright"
import { renderDtekOneRowImage } from "./render.js"
import {
  checkIsNight,
  createPeriod,
  getCurrentTime,
  getNextDay,
  loadLastMessage,
  saveLastMessage,
  deleteLastMessage,
  useSchedule,
} from "./helpers.js"
import {
  DayTitle,
  GROUP,
  hours,
  PowerState,
  SHUTDOWNS_DATA_MATCHER,
  SHUTDOWNS_PAGE,
  TELEGRAM_BOT_TOKEN,
  TELEGRAM_CHAT_ID,
  RETRIES_TIMEOUT,
  RETRIES_MAX_COUNT,
} from "./constants.js"

const getShutdownsData = async ({ attempt = 0 } = {}) => {
  console.log("🌀 Getting shutdowns data...")
  const browser = await chromium.launch({ headless: true })
  try {
    const browserPage = await browser.newPage()
    await browserPage.goto(SHUTDOWNS_PAGE, { waitUntil: "load" })
    const html = await browserPage.content()
    const match = html.match(SHUTDOWNS_DATA_MATCHER)
    if (!match) throw new Error("not found")
    console.log("✅ Getting shutdowns data finished.")
    return JSON.parse(match[1])
  } catch (error) {
    console.error(`❌ Getting shutdowns data failed: ${error.message}.`)
  } finally {
    await browser.close()
  }

  if (attempt < RETRIES_MAX_COUNT) {
    await new Promise((r) => setTimeout(r, RETRIES_TIMEOUT))
    return await getShutdownsData({ attempt: attempt + 1 })
  }
  throw Error(`❌ Failed after ${RETRIES_MAX_COUNT} retries.`)
}

function generateSchedule({ data }) {
  if (!data) return null
  const [schedule, setSchedule] = useSchedule([])

  hours.forEach((hour) => {
    const state = data[hour + 1]
    if (state === PowerState.ON) setSchedule(createPeriod({ hour, power: true }))
    if (state === PowerState.OFF) setSchedule(createPeriod({ hour, power: false }))
    if (state === PowerState.HALF_ON) {
      setSchedule(createPeriod({ hour, endMin: 30, power: true }))
      setSchedule(createPeriod({ hour, startMin: 30, power: false }))
    }
    if (state === PowerState.HALF_OFF) {
      setSchedule(createPeriod({ hour, endMin: 30, power: false }))
      setSchedule(createPeriod({ hour, startMin: 30, power: true }))
    }
  })
  return schedule
}

function generateScheduleText({ title, schedule }) {
  if (!schedule) return null
  const isOff = schedule.some(({ power }) => !power)
  const periods = isOff
    ? schedule.filter(({ power }) => !power).map(({ begin, end }) => `🪫 <code>${begin} — ${end}</code>`)
    : schedule.map(({ begin, end }) => `🔋 <code>${begin} — ${end}</code>`)

  return [`<b>${title}:</b>`, ...periods].join("\n")
}

async function sendNotification({ body, footer, imageBuffer, attempt = 0 }) {
  const token = TELEGRAM_BOT_TOKEN?.trim()
  const chatId = TELEGRAM_CHAT_ID?.trim()
  const caption = [body, footer].join("\n\n")

  const lastMessage = loadLastMessage() || {}
  const isManualRun = process.env.GITHUB_EVENT_NAME === "workflow_dispatch"
  const isBodyChanged = lastMessage.body !== body || isManualRun
  const isEdit = Boolean(lastMessage.message_id) && !isBodyChanged
  const isReply = Boolean(lastMessage.message_id) && isBodyChanged

  try {
    let response
    if (isEdit) {
      const url = ["https://", "api.telegram.org/bot", token, "/editMessageCaption"].join("")
      response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          message_id: lastMessage.message_id,
          caption,
          parse_mode: "HTML",
        }),
      })
    } else {
      const url = ["https://", "api.telegram.org/bot", token, "/sendPhoto"].join("")
      const form = new FormData()
      form.append("chat_id", chatId)
      form.append("caption", caption)
      form.append("parse_mode", "HTML")
      form.append("disable_notification", String(checkIsNight()))
      form.append("photo", new Blob([imageBuffer], { type: "image/png" }), "schedule.png")
      if (isReply) {
        form.append("reply_parameters", JSON.stringify({ message_id: lastMessage.message_id, allow_sending_without_reply: true }))
      }
      response = await fetch(url, { method: "POST", body: form })
    }

    const data = await response.json()
    if (data.description?.includes("not modified")) return
    if (!data.ok) {
      deleteLastMessage()
      throw Error(data.description)
    }
    saveLastMessage({ ...data.result, body })
    console.log("🟢 Notification sent.")
  } catch (error) {
    console.error(`❌ Sending failed: ${error.message}`)
    if (attempt < RETRIES_MAX_COUNT) {
      await new Promise((r) => setTimeout(r, RETRIES_TIMEOUT))
      return await sendNotification({ body, footer, imageBuffer, attempt: attempt + 1 })
    }
    throw error
  }
}

async function run() {
  const data = await getShutdownsData()
  const { today } = data
  const tomorrow = getNextDay({ data, day: today })

  const kyivHour = Number(
    new Date().toLocaleString("en-US", { timeZone: "Europe/Kyiv", hour: "numeric", hour12: false })
  )

  const isAfter23 = kyivHour >= 23
  const targetTimestamp = isAfter23 ? tomorrow : today
  const targetData = data.data?.[targetTimestamp]?.[GROUP]
  const targetSchedule = generateSchedule({ data: targetData })

  if (!targetSchedule) {
    console.log(isAfter23 ? "⏳ Графіка на завтра ще немає." : "🔋 Графіка на сьогодні немає.")
    return
  }

  const dateLabel = new Date(Number(targetTimestamp) * 1000).toLocaleDateString("uk-UA", {
    timeZone: "Europe/Kyiv",
  })
  const title = isAfter23 ? DayTitle.TOMORROW : DayTitle.TODAY
  const cardHeading = isAfter23 ? "Графік відключень на завтра" : "Графік відключень на сьогодні"

  const body = generateScheduleText({ title, schedule: targetSchedule })
  const timeOnly = getCurrentTime().split(" ")[1]
  const footer = `<i>Оновлено ${timeOnly}</i>`
  const imageBuffer = await renderDtekOneRowImage({
    todayData: targetData,
    dateLabel,
    cardHeading,
  })

  await sendNotification({ body, footer, imageBuffer })
}

run().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
