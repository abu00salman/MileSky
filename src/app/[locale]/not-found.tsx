import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-24 text-center">
      <p className="text-6xl font-bold text-sky-ink dark:text-sky">404</p>
      <h1 className="mt-4 text-2xl font-semibold">الصفحة غير موجودة · Page not found</h1>
      <Link href="/ar" className="btn btn-primary mt-8">
        الرئيسية · Home
      </Link>
    </div>
  );
}
