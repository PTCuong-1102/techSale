import Link from "next/link";
import { ThemeToggle } from "@/components/shared/theme-toggle";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <Link
        href="/"
        className="mb-6 flex items-center gap-2 text-2xl font-medium tracking-tight text-foreground"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-base font-medium text-white">
          tS
        </span>
        <span>
          tech<span className="text-blue-600 dark:text-blue-400">Sale</span>
        </span>
      </Link>
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
