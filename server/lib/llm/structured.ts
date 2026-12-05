import "server-only";
import { z } from "zod";
import {
  complete,
  extractJson,
  LLMError,
  resolveProvider,
  type LLMMessage,
  type ModelKind,
  type ResponseFormat,
} from "./client.ts";

/** JSON Schema for strict mode: no `$schema`, and every object closed. */
function closeObjects(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(closeObjects);
  if (node && typeof node === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node)) {
      if (k === "$schema") continue;
      out[k] = closeObjects(v);
    }
    if (out.type === "object") out.additionalProperties = false;
    return out;
  }
  return node;
}

export function jsonSchemaOf(schema: z.ZodType): Record<string, unknown> {
  return closeObjects(z.toJSONSchema(schema)) as Record<string, unknown>;
}

/** Provider and kind combinations that rejected json_schema once; they go straight to json_object. */
const noJsonSchema = new Set<string>();

type Checked<T> = { ok: true; data: T } | { ok: false; error: string };

function check<T>(text: string, schema: z.ZodType<T>): Checked<T> {
  let json: unknown;
  try {
    json = extractJson(text);
  } catch {
    return { ok: false, error: "No JSON object" };
  }
  const parsed = schema.safeParse(json);
  if (parsed.success) return { ok: true, data: parsed.data };
  const where = parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(".") || "root"}: ${i.message}`);
  return { ok: false, error: where.join("; ") };
}

/**
 * Asks for JSON that matches `schema`: strict json_schema first, plain JSON mode when the provider
 * rejects it (the prompt must then mention JSON). An answer that does not validate gets one repair
 * attempt; after that the call fails rather than passing on unchecked data.
 */
export async function completeStructured<T>(opts: {
  name: string;
  schema: z.ZodType<T>;
  messages: LLMMessage[];
  kind?: ModelKind;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<{ data: T; model: string }> {
  const kind = opts.kind ?? "text";
  const base = { kind, temperature: 0.1, maxTokens: opts.maxTokens ?? 800, timeoutMs: opts.timeoutMs ?? 45_000 };
  const strict: ResponseFormat = {
    type: "json_schema",
    json_schema: { name: opts.name, strict: true, schema: jsonSchemaOf(opts.schema) },
  };
  const key = `${resolveProvider(kind).name}:${kind}`;

  const ask = async (messages: LLMMessage[]) => {
    if (noJsonSchema.has(key)) return complete({ ...base, messages, responseFormat: { type: "json_object" } });
    try {
      return await complete({ ...base, messages, responseFormat: strict });
    } catch (err) {
      if (err instanceof LLMError && err.code === "UPSTREAM" && (err.status === 400 || err.status === 422)) {
        console.warn(`[llm] json_schema rejected (${err.message}); using json_object`);
        noJsonSchema.add(key);
        return complete({ ...base, messages, responseFormat: { type: "json_object" } });
      }
      throw err;
    }
  };

  const first = await ask(opts.messages);
  const checked = check(first.text, opts.schema);
  if (checked.ok) return { data: checked.data, model: first.model };

  console.warn(`[llm] ${opts.name} did not match the schema (${checked.error}); asking once more`);
  const second = await ask([
    ...opts.messages,
    { role: "assistant", content: first.text },
    {
      role: "user",
      content: `Your previous output did not match the schema (${checked.error}). Give the same content again ONLY as a valid JSON object that matches the schema.`,
    },
  ]);
  const rechecked = check(second.text, opts.schema);
  if (rechecked.ok) return { data: rechecked.data, model: second.model };
  throw new LLMError(`${opts.name} did not match the schema twice: ${rechecked.error}`, "BAD_OUTPUT");
}
