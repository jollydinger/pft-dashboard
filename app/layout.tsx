import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Post Fiat Network Momentum Dashboard',
  description: 'Track daily active wallets and transaction volume for Post Fiat blockchain',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
