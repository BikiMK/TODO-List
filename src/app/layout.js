import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";
import ServiceWorkerRegistrar from "@/components/ui/ServiceWorkerRegistrar";
import AndroidSplashOverlay from "@/components/ui/AndroidSplashOverlay";

export const metadata = {
  title: "FocusFlow — To-Do List & Study Planner",
  description:
    "Cross-platform personal productivity and study planner with real-time cloud synchronization.",
  applicationName: "FocusFlow",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "FocusFlow",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/icon-192x192.png", sizes: "192x192" }],
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
    { media: "(prefers-color-scheme: dark)", color: "#111318" },
  ],
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-[#f8fafc] font-sans text-slate-900 antialiased dark:bg-[#0f1115] dark:text-slate-100">
        <ThemeProvider>
          <AuthProvider>
            <AndroidSplashOverlay />
            {children}
            <ServiceWorkerRegistrar />
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
