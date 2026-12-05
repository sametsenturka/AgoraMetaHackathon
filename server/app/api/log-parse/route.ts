import { z } from "zod";
import { LLM_LIMIT, parseBody, preflight, route } from "@/lib/http";
import { LOG_SYSTEM_PROMPT } from "@/lib/llm/prompts";
import { completeStructured } from "@/lib/llm/structured";
import { LogModelSchema, normalizeLog } from "@/lib/log/normalize";
import { redact } from "@/lib/privacy/redact";

const Body = z.object({
  text: z.string().trim().min(1).max(1000),
  /** The person tracks tobacco: ask about cigarettes when the note does not mention them. */
  tracksTobacco: z.boolean().optional(),
});

/**
 * Free-text daily note → sleep, activity, water, tobacco and alcohol, plus questions for what is
 * missing or implausible. Identifiers are removed before the text goes to the model; nothing is
 * stored here, the app saves the entry after the user confirms it.
 */
export const POST = route(
  async ({ req }) => {
    const { text, tracksTobacco = false } = await parseBody(req, Body, 20_000);
    const { data, model } = await completeStructured({
      name: "daily_log",
      schema: LogModelSchema,
      maxTokens: 300,
      messages: [
        { role: "system", content: LOG_SYSTEM_PROMPT },
        { role: "user", content: `Daily note:\n"""\n${redact(text).replace(/"""/g, '"')}\n"""` },
      ],
    });
    return Response.json({ ...normalizeLog(data, { tracksTobacco }), model });
  },
  { limit: LLM_LIMIT },
);

export const OPTIONS = preflight;
