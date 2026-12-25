import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto grid max-w-md gap-4 p-6">
      <h1 className="text-3xl font-bold">यह पेज नहीं मिला / Page not found</h1>
      <Link href="/" className="btn-primary">Bolti Diary</Link>
    </main>
  );
}
