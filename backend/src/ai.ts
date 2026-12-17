import type { ImageType } from "../../shared/schema";
import type { AppEnv } from "./auth";

type Env = AppEnv["Bindings"];

export type ImageSize = "square" | "landscape" | "portrait";
export type GeneratedImage = { imageBase64: string; contentType: ImageType };

// A provider failure with a safe message and the HTTP status our API should return.
export class ProviderError extends Error {
  status: 422 | 429 | 502 | 504;
  constructor(status: 422 | 429 | 502 | 504, message: string) {
    super(message);
    this.status = status;
  }
}

export interface ImageProvider {
  id: string;
  label: string;
  models: { id: string; label: string }[];
  isConfigured(env: Env): boolean;
  generate(
    env: Env,
    prompt: string,
    model: string,
    size: ImageSize,
  ): Promise<GeneratedImage>;
}

const TIMEOUT_MS = 120_000;

// ---------- OpenAI ----------

const OPENAI_SIZES: Record<ImageSize, string> = {
  square: "1024x1024",
  landscape: "1536x1024",
  portrait: "1024x1536",
};

async function openaiError(res: Response): Promise<ProviderError> {
  const body = (await res.json().catch(() => null)) as {
    error?: { code?: string; message?: string };
  } | null;
  console.error(
    "OpenAI error",
    res.status,
    body?.error?.code,
    body?.error?.message,
  ); // logs only
  if (res.status === 429) {
    return new ProviderError(
      429,
      "The AI provider is limiting requests, or the account is out of credit. Try again later.",
    );
  }
  if (
    res.status === 400 &&
    (body?.error?.code === "moderation_blocked" ||
      body?.error?.code === "content_policy_violation")
  ) {
    return new ProviderError(
      422,
      "The AI provider declined this prompt. Try describing the image differently.",
    );
  }
  if (res.status === 401 || res.status === 403) {
    return new ProviderError(
      502,
      "The AI provider refused the request. Check the API key and that the OpenAI organization is verified for image models.",
    );
  }
  if (res.status === 404) {
    return new ProviderError(
      502,
      "The selected model is not available for this OpenAI account.",
    );
  }
  return new ProviderError(
    502,
    "The AI provider could not generate the image. Please try again.",
  );
}

export const openai: ImageProvider = {
  id: "openai",
  label: "OpenAI (GPT Image)",
  models: [
    { id: "gpt-image-2", label: "GPT Image 2" },
    { id: "gpt-image-1.5", label: "GPT Image 1.5" },
    { id: "gpt-image-1-mini", label: "GPT Image 1 Mini (lowest cost)" },
  ],
  isConfigured: (env) => Boolean(env.OPENAI_API_KEY),

  async generate(env, prompt, model, size) {
    let res: Response;
    try {
      res = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.OPENAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          prompt,
          n: 1,
          size: OPENAI_SIZES[size],
          quality: "medium",
          output_format: "webp",
          output_compression: 85,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      const timedOut = err instanceof Error && err.name === "TimeoutError";
      console.error(err);
      throw new ProviderError(
        timedOut ? 504 : 502,
        timedOut
          ? "The AI provider took too long. Please try again."
          : "Could not reach the AI provider. Please try again.",
      );
    }
    if (!res.ok) throw await openaiError(res);

    // GPT Image models always return base64 (data[0].b64_json).
    const data = (await res.json().catch(() => null)) as {
      data?: { b64_json?: string }[];
    } | null;
    const imageBase64 = data?.data?.[0]?.b64_json;
    if (!imageBase64)
      throw new ProviderError(
        502,
        "The AI provider returned no image. Please try again.",
      );
    return { imageBase64, contentType: "image/webp" };
  },
};

// ---------- Registry ----------
// To add a provider: write another object like `openai` above and add it here.
export const providers: ImageProvider[] = [openai];
