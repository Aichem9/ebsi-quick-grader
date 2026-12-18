import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "EBSi 기출 문항 바로채점",
  description: "보강 시간 모의평가: 답안을 입력하면 바로 채점된다.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <header className="topbar">
          <Link href="/" className="brand">📝 EBSi 바로채점</Link>
          <nav>
            <Link href="/">학생 응시</Link>
            <Link href="/teacher">교사 관리</Link>
          </nav>
        </header>
        <main className="container">{children}</main>
      </body>
    </html>
  );
}
