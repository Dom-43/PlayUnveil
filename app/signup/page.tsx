import Link from "next/link";
import { SignupForm } from "./signup-form";

export default function SignupPage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-16">
      <Link href="/" className="back-link">
        ← Back
      </Link>
      <h1 className="display mt-6 text-4xl reveal">Create an account</h1>
      <p className="mt-2 text-muted">Save your scores and the hints you&apos;ve bought.</p>
      <SignupForm />
      <p className="mt-6 text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="underline">
          Log in
        </Link>
      </p>
    </main>
  );

}


