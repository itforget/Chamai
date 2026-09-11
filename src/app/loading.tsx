import Image from "next/image";

export default function Loading() {
  return (
    <main
      className="grid min-h-screen place-content-center justify-items-center bg-cream text-forest"
      aria-busy="true"
    >
      <Image
        src="/chamai_logo_color_vectorized.svg"
        alt="Chamaí"
        width={2172}
        height={724}
        priority
        className="h-10 w-auto"
      />
      <p className="text-muted">Preparando seu próximo cuidado…</p>
    </main>
  );
}
