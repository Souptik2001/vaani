import "./style.css";
export const metadata = {
  title: "Vaani · Voice commerce",
  description: "Voice shopping developer console",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
