import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { SmoothScroll } from "@/components/ui/SmoothScroll";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { FeedbackWidget } from "@/components/feedback/FeedbackWidget";
import { GlobalNav } from "@/components/ui/GlobalNav";
import { MobileBottomNav } from "@/components/ui/MobileBottomNav";

export const metadata: Metadata = {
  title: "Uniting the People",
  description: "Vote on priority issues, track federal, state, county, and city legislation, read independent news, and verify every ballot on-chain.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Providers>
          <SmoothScroll>
            <GlobalNav />
            {children}
          </SmoothScroll>
          <FeedbackWidget />
          <MobileBottomNav />
        </Providers>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
