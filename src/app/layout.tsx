import type { Metadata } from 'next';
import { DM_Sans, Manrope } from 'next/font/google';
import './globals.css';
import { Analytics } from '@vercel/analytics/next';
import Script from 'next/script';
const dmSans = DM_Sans({
  subsets: ['latin'],
  variable: '--font-dm-sans',
});

const manrope = Manrope({
  subsets: ['latin'],
  variable: '--font-manrope',
});

export const metadata: Metadata = {
  title: 'Chamaí — Sua casa em boas mãos',
  description:
    'Encontre serviços domiciliares ou divulgue seu trabalho no Chamaí. Veja disponibilidade, organize sua agenda e conecte-se em Brasília–DF.',
  applicationName: 'Chamaí',
  openGraph: {
    title: 'Chamaí — Serviços e profissionais em Brasília',
    description:
      'Encontre serviços domiciliares ou divulgue seu trabalho no Chamaí.',
    type: 'website',
    locale: 'pt_BR',
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" className={`${dmSans.variable} ${manrope.variable}`}>
      <body className="min-w-80 bg-cream pb-16 font-sans leading-6 text-ink md:pb-0">
        <a
          className="fixed -top-20 left-3 z-1000 rounded-lg bg-forest px-4 py-2.5 text-white focus:top-3"
          href="#main-content"
        >
          Pular para o conteúdo
        </a>
        <Analytics />
        {children}
      </body>
      <Script
        defer
        src="https://umami.devitalo.online/script.js"
        data-website-id="2d3e26e1-31bb-4e53-8418-e3adda529cb8"
        strategy="afterInteractive"
      />
    </html>
  );
}
