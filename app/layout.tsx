import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Battery Charge Transfer',
  description: 'Simple battery charge transfer UI',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
