import type { MetadataRoute } from "next";

const baseUrl = "https://chamaibr.com.br";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: baseUrl, changeFrequency: "daily", priority: 1 },
    {
      url: `${baseUrl}/profissionais`,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    { url: `${baseUrl}/termos`, changeFrequency: "monthly", priority: 0.3 },
    {
      url: `${baseUrl}/privacidade`,
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${baseUrl}/exclusao-de-dados`,
      changeFrequency: "monthly",
      priority: 0.2,
    },
  ];
}
