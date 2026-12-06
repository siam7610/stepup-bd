import Link from "next/link";

export function Logo({ href = "/", className = "" }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={`font-display text-xl font-extrabold tracking-tight text-white sm:text-2xl ${className}`}>
      Step<span className="text-brand-500">Up</span> <span className="text-gray-300">BD</span>
    </Link>
  );
}
