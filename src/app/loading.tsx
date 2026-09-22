import Image from "next/image";

export default function Loading() {
  return (
    <main
      id="main-content"
      className="grid min-h-dvh place-content-center justify-items-center gap-6 bg-cream px-5 text-center text-forest"
      aria-busy="true"
    >
      <Image
        src="/chamai_logo_color_vectorized.svg"
        alt="Chamaí"
        width={2172}
        height={724}
        preload
        className="h-10 w-auto"
      />
      <div
        className="h-1 w-44 overflow-hidden rounded-full bg-mint"
        aria-hidden="true"
      >
        <div className="route-loading-progress h-full w-2/5 rounded-full bg-forest-3" />
      </div>
      <p className="text-base text-copy" role="status">
        Preparando seu próximo cuidado…
      </p>
    </main>
  );
}
