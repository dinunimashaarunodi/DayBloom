// A stand-in for the Gemini API, used only by the E2E tests, so they never
// need a real key or use a quota. It answers any POST (generateContent) with
// a canned reply, chosen by the helper's system instruction and the prompt.
import { createServer } from "node:http"

const PORT = Number(process.env.FAKE_GEMINI_PORT ?? 3998)

/** Language coach: one fix and one word to learn. */
function coachReply(entry) {
  if (!/[áéíóúñ¿¡]|\b(estoy|soy|hoy)\b/i.test(entry)) {
    return {
      matches_language: false,
      corrected: entry,
      changes: [],
      words: [],
      encouragement: "Try writing a few sentences in Spanish!",
    }
  }
  return {
    matches_language: true,
    corrected: entry.replace("Yo soy cansado", "Estoy cansado"),
    changes: [
      {
        before: "Yo soy cansado",
        after: "Estoy cansado",
        why: "Use estar for how you feel right now.",
      },
    ],
    words: [{ term: "agotado", meaning: "exhausted" }],
    encouragement: "Nice, clear sentences.",
  }
}

/** Plan my day: the tasks in reverse, with a note on the first. */
function planReply(tasks) {
  const count = tasks.split("\n").filter((line) => /^\d+\. /.test(line)).length
  const order = Array.from({ length: count }, (_, i) => count - i)
  return {
    order,
    notes: [{ task: count, note: "Get this one out of the way first." }],
    summary: "A steady day with room to breathe.",
  }
}

/** Bloom report: a reflection that quotes the active days it was given. */
function reflectionReply(facts) {
  const days = facts.match(/Active days: (\d+)/)?.[1] ?? "?"
  return {
    reflection: `You showed up on ${days} days this month.`,
    suggestion: "Keep the small wins coming.",
  }
}

const NO_FIELDS = {
  title: null,
  date: null,
  amount: null,
  currency: null,
  category: null,
  minutes: null,
  workout_kind: null,
  language: null,
  activity: null,
  task: null,
  habit: null,
  text: null,
}

/** Assistant: canned actions, by words in the request. */
function assistantReply(request) {
  const text = request.toLowerCase()
  const actions = []
  if (text.includes("bank")) {
    actions.push({ ...NO_FIELDS, kind: "task", title: "Call the bank" })
  }
  if (text.includes("walk")) {
    actions.push({
      ...NO_FIELDS,
      kind: "workout",
      workout_kind: "walk",
      minutes: 25,
    })
  }
  if (text.includes("finished")) {
    actions.push({ ...NO_FIELDS, kind: "complete_task", task: 1 })
  }
  if (text.includes("plan")) actions.push({ ...NO_FIELDS, kind: "plan_day" })
  return {
    actions,
    question: actions.length ? null : "Is that a task, a payment or a workout?",
  }
}

/** A generateContent response whose text is the reply as JSON. */
function geminiResponse(reply) {
  return {
    candidates: [
      {
        content: { role: "model", parts: [{ text: JSON.stringify(reply) }] },
        finishReason: "STOP",
        index: 0,
      },
    ],
    usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1 },
    modelVersion: "fake",
  }
}

/** The text of a Content (or a plain string), as the SDK sends it. */
const textOf = (content) =>
  typeof content === "string"
    ? content
    : (content?.parts ?? []).map((part) => part.text ?? "").join("")

createServer((req, res) => {
  if (req.method === "GET") {
    res.writeHead(200).end("ok") // readiness check for Playwright
    return
  }
  let body = ""
  req.on("data", (chunk) => (body += chunk))
  req.on("end", () => {
    try {
      const { systemInstruction, contents } = JSON.parse(body)
      const system = textOf(systemInstruction)
      const prompt = textOf(Array.isArray(contents) ? contents[0] : contents)
      const tagged = (tag) =>
        prompt.match(new RegExp(`<${tag}>([\\s\\S]*)</${tag}>`))?.[1] ?? ""
      const kind = String(system)
      const reply = kind.includes("language tutor")
        ? coachReply(tagged("entry"))
        : kind.includes("order the tasks")
          ? planReply(tagged("tasks"))
          : kind.includes("reflection on one month")
            ? reflectionReply(tagged("facts"))
            : assistantReply(tagged("request"))
      res
        .writeHead(200, { "content-type": "application/json" })
        .end(JSON.stringify(geminiResponse(reply)))
    } catch {
      res.writeHead(400).end()
    }
  })
}).listen(PORT)
