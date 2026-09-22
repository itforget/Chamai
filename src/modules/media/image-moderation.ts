import { z } from "zod";

const probability = z.number().min(0).max(1);

const moderationResponse = z.object({
  status: z.literal("success"),
  nudity: z.object({
    sexual_activity: probability,
    sexual_display: probability,
    erotica: probability,
    very_suggestive: probability,
    suggestive: probability,
    mildly_suggestive: probability,
    none: probability,
    suggestive_classes: z.object({ sextoy: probability }),
  }),
});

export const maximumProfessionalImageBytes = 5 * 1024 * 1024;

export type SupportedImage = {
  extension: "jpg" | "png" | "webp";
  mimeType: "image/jpeg" | "image/png" | "image/webp";
};

export type NudityScores = z.infer<typeof moderationResponse>["nudity"];

export class ImageModerationError extends Error {
  constructor(readonly code: "configuration" | "invalid_image" | "provider") {
    super(code);
  }
}

export function detectSupportedImage(bytes: Uint8Array): SupportedImage | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return { extension: "jpg", mimeType: "image/jpeg" };
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { extension: "png", mimeType: "image/png" };
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return { extension: "webp", mimeType: "image/webp" };
  }
  return null;
}

export function isExplicitSightengineResult(result: NudityScores) {
  const blockedIntensity = Math.max(
    result.sexual_activity,
    result.sexual_display,
    result.erotica,
    result.very_suggestive,
  );
  const allowedIntensity = Math.max(
    result.suggestive,
    result.mildly_suggestive,
    result.none,
  );
  return (
    blockedIntensity >= allowedIntensity ||
    result.suggestive_classes.sextoy >= 0.5
  );
}

export async function imageContainsExplicitContent(
  bytes: Uint8Array,
  mimeType: SupportedImage["mimeType"],
  options: {
    apiUser?: string;
    apiSecret?: string;
    fetcher?: typeof fetch;
  } = {},
) {
  const apiUser = options.apiUser ?? process.env.SIGHTENGINE_API_USER;
  const apiSecret = options.apiSecret ?? process.env.SIGHTENGINE_API_SECRET;
  if (!apiUser?.trim() || !apiSecret?.trim())
    throw new ImageModerationError("configuration");

  const extension =
    mimeType === "image/jpeg"
      ? "jpg"
      : mimeType === "image/png"
        ? "png"
        : "webp";
  const form = new FormData();
  form.set(
    "media",
    new Blob([Buffer.from(bytes)], { type: mimeType }),
    `upload.${extension}`,
  );
  form.set("models", "nudity-2.1");
  form.set("api_user", apiUser);
  form.set("api_secret", apiSecret);

  const fetcher = options.fetcher ?? fetch;
  let response: Response;
  try {
    response = await fetcher("https://api.sightengine.com/1.0/check.json", {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ImageModerationError("provider");
  }

  if (!response.ok) {
    throw new ImageModerationError(
      response.status === 400 || response.status === 415
        ? "invalid_image"
        : "provider",
    );
  }

  let parsed: z.infer<typeof moderationResponse>;
  try {
    parsed = moderationResponse.parse(await response.json());
  } catch {
    throw new ImageModerationError("provider");
  }

  return isExplicitSightengineResult(parsed.nudity);
}
