// A stand-in for the Anthropic Messages API, used only by the E2E tests, so
// they never need a real key or spend money. It answers POST /v1/messages
// with a canned quick-add reply chosen from the note in the prompt.
import { createServer } from "node:http"

const PORT = Number(process.env.FAKE_ANTHROPIC_PORT ?? 3998)

const EMPTY = {
  kind: "unclear",
  title: null,
  date: null,
  amount: null,
  currency: null,
  category: null,
  minutes: null,
  workout_kind: null,
  language: null,
  activity: null,
  question: null,
}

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

/** Quick add: canned replies, by a word in the note. */
function quickAddReply(note) {
  const text = note.toLowerCase()
  if (text.includes("bank")) {
    return { ...EMPTY, kind: "task", title: "Call the bank" }
  }
  if (text.includes("walk")) {
    return { ...EMPTY, kind: "workout", workout_kind: "walk", minutes: 25 }
  }
  return { ...EMPTY, question: "Is that a task, a payment or a workout?" }
}

function message(reply) {
  return {
    id: "msg_fake",
    type: "message",
    role: "assistant",
    model: "claude-opus-5-5",
    content: [{ type: "text", text: JSON.stringify(reply) }],
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
  }
}

createServer((req, res) => {
  if (req.method === "GET") {
    res.writeHead(200).end("ok") // readiness check for Playwright
    return
  }
  let body = ""
  req.on("data", (chunk) => (body += chunk))
  req.on("end", () => {
    try {
      const { system, messages } = JSON.parse(body)
      const prompt = String(messages?.[0]?.content ?? "")
      const tagged = (tag) =>
        prompt.match(new RegExp(`<${tag}>([\\s\\S]*)</${tag}>`))?.[1] ?? ""
      const kind = String(system)
      const reply = kind.includes("language tutor")
        ? coachReply(tagged("entry"))
        : kind.includes("order the tasks")
          ? planReply(tagged("tasks"))
          : kind.includes("reflection on one month")
            ? reflectionReply(tagged("facts"))
            : quickAddReply(tagged("note"))
      res
        .writeHead(200, {
          "content-type": "application/json",
          "request-id": "req_fake",
        })
        .end(JSON.stringify(message(reply)))
    } catch {
      res.writeHead(400).end()
    }
  })
}).listen(PORT)
