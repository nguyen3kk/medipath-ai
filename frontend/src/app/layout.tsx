import "./globals.css";
export const metadata = { title: "MediPath | Phòng thử nghiệm" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
