import { z } from "zod";
import { buildMealEstimate, MealModelSchema } from "@/lib/foods/meal";
import { ApiError, LLM_LIMIT, parseBody, preflight, route } from "@/lib/http";
import { MEAL_SYSTEM_PROMPT } from "@/lib/llm/prompts";
import { completeStructured } from "@/lib/llm/structured";
import { isJpeg, stripJpegMetadata } from "@/lib/media/jpeg";

const Body = z.object({
  /** Base64 JPEG, optionally as a data URI. The app resizes photos to under ~300 KB first. */
  image: z.string().min(100).max(600_000),
  mimeType: z.literal("image/jpeg"),
});

/**
 * Meal photo → foods and portions. The model only recognizes; every value comes from the food table.
 * Metadata (location, device, time) is stripped before the photo leaves the server, and the photo is
 * not stored.
 */
export const POST = route(
  async ({ req }) => {
    const { image } = await parseBody(req, Body, 700_000);
    const base64 = image.replace(/^data:image\/jpeg;base64,/, "").replace(/\s+/g, "");
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw new ApiError(400, "BAD_IMAGE", "The photo is not base64.");
    const bytes = Buffer.from(base64, "base64");
    if (!isJpeg(bytes)) throw new ApiError(400, "BAD_IMAGE", "Only JPEG photos are accepted.");

    let clean: Uint8Array;
    try {
      clean = stripJpegMetadata(bytes);
    } catch {
      throw new ApiError(400, "BAD_IMAGE", "Could not read the photo.");
    }

    const { data, model } = await completeStructured({
      name: "meal_estimate",
      schema: MealModelSchema,
      kind: "vision",
      maxTokens: 700,
      messages: [
        { role: "system", content: MEAL_SYSTEM_PROMPT },
        {
          role: "user",
          content: [
            { type: "text", text: "Pick the foods and drinks in the photo from the list and estimate their portions." },
            { type: "image_url", image_url: { url: `data:image/jpeg;base64,${Buffer.from(clean).toString("base64")}` } },
          ],
        },
      ],
    });
    return Response.json(buildMealEstimate(data, model));
  },
  { limit: LLM_LIMIT },
);

export const OPTIONS = preflight;
