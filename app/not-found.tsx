import Link from "next/link";

export default function NotFound() {
  return (
    <section className="flex min-h-64 flex-col items-center justify-center gap-3 text-center">
      <p className="text-sm font-semibold text-brand-700">404</p>
      <p className="text-stone-600">Cette page n&apos;existe pas.</p>
      <Link href="/" className="text-sm font-medium text-brand-700 hover:text-brand-800 hover:underline">
        Retour au tableau de bord
      </Link>
    </section>
  );
}
