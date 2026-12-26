import type {Metadata, Viewport} from 'next'
import './globals.css'

export const metadata: Metadata = {
    title: 'Novel Studio · 长篇小说创作工作台',
    description: '本地优先的长篇小说创作、设定管理与剧情记忆工作台。',
}

export const viewport: Viewport = {themeColor: '#0b0c0e', colorScheme: 'dark'}

export default function RootLayout({children}: Readonly<{ children: React.ReactNode }>) {
    return <html lang="zh-CN" suppressHydrationWarning>
    <body>{children}</body>
    </html>
}
