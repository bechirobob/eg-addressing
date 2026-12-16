import Link from "next/link";

/** A location code set in mono with its parts spaced, linked to its record. */
export function CodeLink({ code, className = "" }: { code: string; className?: string }) {
  return (
    <Link href={`/addresses/${code}`} className={`font-mono text-[13px] font-medium tracking-[0.02em] text-ink underline-offset-4 hover:underline ${className}`}>
      {code}
    </Link>
  );
}

/** A reference such as a request or release number, in mono. */
export function RefLink({ href, children, className = "" }: { href: string; children: string; className?: string }) {
  return (
    <Link href={href} className={`font-mono text-[13px] tracking-[0.01em] text-ink underline-offset-4 hover:underline ${className}`}>
      {children}
    </Link>
  );
}
