import type { Metadata } from "next";
// Self-hosted JetBrains Mono Variable — no Google Fonts dependency at
// build or runtime. Covers all weights (400–800) via the single variable file.
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { Shell } from "@/components/Shell";
import { LibraryStats } from "@/components/LibraryStats";
import { Notifications } from "@/components/Notifications";
import { PlayerProvider } from "@/lib/player-context";
import { ThemeProvider, themeBootScript } from "@/lib/theme-context";
import { NotificationProvider } from "@/lib/notifications-context";

export const metadata: Metadata = {
  title: "kiku",
  description: "Personal music player",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body className="min-h-full h-screen overflow-hidden">
        <ThemeProvider>
          <NotificationProvider>
            <PlayerProvider>
              <Shell sidebarStats={<LibraryStats />}>{children}</Shell>
              <Notifications />
            </PlayerProvider>
          </NotificationProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
