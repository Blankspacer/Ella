import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, DM_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-dm-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'ELLA — AI Workplace & Onboarding Assistant',
  description:
    'AI-powered employee onboarding and workplace assistant with a protected Super Admin Control Center, PostgreSQL persistence, and SSO/OIDC authentication.',
  icons: {
    icon: '/assets/aistudio/Ella__AI_Workplace_Assistant_avatar_c93986df.png',
    apple: '/assets/aistudio/Ella__AI_Workplace_Assistant_avatar_c93986df.png',
  },
  openGraph: {
    title: 'ELLA — AI Workplace & Onboarding Assistant',
    description:
      'AI-powered employee onboarding and workplace assistant with a protected Super Admin Control Center, PostgreSQL persistence, and SSO/OIDC authentication.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ELLA — AI Workplace & Onboarding Assistant',
    description:
      'AI-powered employee onboarding and workplace assistant with a protected Super Admin Control Center, PostgreSQL persistence, and SSO/OIDC authentication.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-white text-[#0B1736] antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
