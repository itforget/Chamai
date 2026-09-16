import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  exchangeCodeForSession: vi.fn(),
  verifyOtp: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({ auth })),
}));

import { GET } from "@/app/auth/callback/route";

describe("GET /auth/callback", () => {
  beforeEach(() => {
    auth.exchangeCodeForSession.mockReset();
    auth.verifyOtp.mockReset();
  });

  it("confirma o e-mail com token_hash e cria a sessão", async () => {
    auth.verifyOtp.mockResolvedValue({ error: null });

    const response = await GET(
      new Request(
        "https://chamaibr.com.br/auth/callback?token_hash=hash&type=email&next=%2F%3Fprofessional%3D1",
      ),
    );

    expect(auth.verifyOtp).toHaveBeenCalledWith({
      token_hash: "hash",
      type: "email",
    });
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
    expect(response.headers.get("location")).toBe(
      "https://chamaibr.com.br/?professional=1",
    );
  });

  it("mantém o callback PKCE usado pelo Google", async () => {
    auth.exchangeCodeForSession.mockResolvedValue({ error: null });

    const response = await GET(
      new Request("https://chamaibr.com.br/auth/callback?code=pkce-code"),
    );

    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith("pkce-code");
    expect(auth.verifyOtp).not.toHaveBeenCalled();
    expect(response.headers.get("location")).toBe("https://chamaibr.com.br/");
  });

  it("bloqueia redirecionamento externo", async () => {
    auth.verifyOtp.mockResolvedValue({ error: null });

    const response = await GET(
      new Request(
        "https://chamaibr.com.br/auth/callback?token_hash=hash&type=email&next=https%3A%2F%2Fexample.com",
      ),
    );

    expect(response.headers.get("location")).toBe("https://chamaibr.com.br/");
  });

  it("redireciona tokens inválidos para a página de erro", async () => {
    auth.verifyOtp.mockResolvedValue({ error: new Error("invalid token") });

    const response = await GET(
      new Request(
        "https://chamaibr.com.br/auth/callback?token_hash=expired&type=email",
      ),
    );

    expect(response.headers.get("location")).toBe(
      "https://chamaibr.com.br/auth/erro",
    );
  });
});
