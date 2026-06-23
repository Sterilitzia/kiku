import type { Metadata } from "next";
import { JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Shell } from "@/components/Shell";
import { LibraryStats } from "@/components/LibraryStats";
import { Notifications } from "@/components/Notifications";
import { PlayerProvider } from "@/lib/player-context";
import { ThemeProvider, themeBootScript } from "@/lib/theme-context";
import { NotificationProvider } from "@/lib/notifications-context";

const jbMono = JetBrains_Mono({
  variable: "--font-jb-mono",
  subsets: ["latin"],
  weight: ["400", "500", "700", "800"],
});

export const metadata: Metadata = {
  title: "kiku",
  description: "Personal music player",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${jbMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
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
