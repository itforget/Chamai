import { describe, expect, it, vi } from "vitest";
import {
  detectSupportedImage,
  imageContainsExplicitContent,
  ImageModerationError,
  isExplicitSightengineResult,
  type NudityScores,
} from "@/modules/media/image-moderation";

const safeScores: NudityScores = {
  sexual_activity: 0.01,
  sexual_display: 0.01,
  erotica: 0.01,
  very_suggestive: 0.01,
  suggestive: 0.02,
  mildly_suggestive: 0.03,
  none: 0.99,
  suggestive_classes: { sextoy: 0.01 },
};

function sightengineResponse(scores: NudityScores = safeScores) {
  return new Response(JSON.stringify({ status: "success", nudity: scores }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

describe("moderação de imagens profissionais", () => {
  it("reconhece o conteúdo real de JPG, PNG e WebP", () => {
    expect(detectSupportedImage(Uint8Array.from([0xff, 0xd8, 0xff]))).toEqual({
      extension: "jpg",
      mimeType: "image/jpeg",
    });
    expect(
      detectSupportedImage(
        Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      ),
    ).toEqual({ extension: "png", mimeType: "image/png" });
    expect(
      detectSupportedImage(
        Uint8Array.from([
          0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
        ]),
      ),
    ).toEqual({ extension: "webp", mimeType: "image/webp" });
    expect(
      detectSupportedImage(new TextEncoder().encode("<script>")),
    ).toBeNull();
  });

  it("recusa quando uma classe explícita vence as classes permitidas", () => {
    expect(
      isExplicitSightengineResult({
        ...safeScores,
        sexual_display: 0.91,
        none: 0.02,
      }),
    ).toBe(true);
    expect(
      isExplicitSightengineResult({
        ...safeScores,
        very_suggestive: 0.31,
        suggestive: 0.82,
        none: 0.1,
      }),
    ).toBe(false);
    expect(
      isExplicitSightengineResult({
        ...safeScores,
        suggestive_classes: { sextoy: 0.8 },
      }),
    ).toBe(true);
  });

  it("envia os bytes ao Sightengine e aceita uma imagem segura", async () => {
    const fetchMock = vi.fn(
      async (input: string | URL | Request, init?: RequestInit) => {
        void input;
        void init;
        return sightengineResponse();
      },
    );
    const fetcher = fetchMock as unknown as typeof fetch;

    await expect(
      imageContainsExplicitContent(
        Uint8Array.from([0x89, 0x50, 0x4e, 0x47]),
        "image/png",
        {
          apiUser: "test-user",
          apiSecret: "test-secret",
          fetcher,
        },
      ),
    ).resolves.toBe(false);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.sightengine.com/1.0/check.json");
    const form = init?.body as FormData;
    expect(form.get("models")).toBe("nudity-2.1");
    expect(form.get("api_user")).toBe("test-user");
    expect(form.get("api_secret")).toBe("test-secret");
    const media = form.get("media");
    expect(media).toBeInstanceOf(Blob);
    expect((media as File).name).toBe("upload.png");
  });

  it("não libera imagens quando a integração não está configurada", async () => {
    await expect(
      imageContainsExplicitContent(Uint8Array.from([1]), "image/jpeg", {
        apiUser: "",
        apiSecret: "",
      }),
    ).rejects.toMatchObject<Partial<ImageModerationError>>({
      code: "configuration",
    });
  });

  it("trata respostas inválidas do provedor como falha fechada", async () => {
    const fetcher = vi.fn(
      async () => new Response("{}", { status: 200 }),
    ) as unknown as typeof fetch;
    await expect(
      imageContainsExplicitContent(Uint8Array.from([1]), "image/jpeg", {
        apiUser: "test-user",
        apiSecret: "test-secret",
        fetcher,
      }),
    ).rejects.toMatchObject<Partial<ImageModerationError>>({
      code: "provider",
    });
  });
});
