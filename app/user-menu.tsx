import Link from "next/link";
import { logout } from "@/lib/auth/actions";
import { getCurrentUser } from "@/lib/auth/session";
import { COMMUNITY_OPEN } from "@/lib/site";

export async function UserMenu() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <nav className="flex gap-3 whitespace-nowrap text-sm text-paper/80 sm:gap-5">
        <Link href="/leaderboard" className="transition hover:text-paper">
          Leaderboard
        </Link>
        <Link href="/login" className="transition hover:text-paper">
          Log in
        </Link>
        <Link href="/signup" className="transition hover:text-paper">
          Sign up
        </Link>
      </nav>
    );
  }


  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 whitespace-nowrap text-sm text-paper/80 sm:gap-x-5">
      <Link href="/leaderboard" className="transition hover:text-paper">
        Leaderboard
      </Link>
      {COMMUNITY_OPEN && (
        <>
          <Link href="/community" className="transition hover:text-paper">
            Community
          </Link>
          <Link href="/create" className="transition hover:text-paper">
            Create
          </Link>
        </>
      )}
      {user.role === "admin" && (
        // No background preloading: every real visit is written to the audit log, preloads would add noise.
        <Link href="/admin" prefetch={false} className="transition hover:text-paper">
          Admin
        </Link>
      )}
      <Link href="/profile" className="transition hover:text-paper">
        Profile <span className="hidden font-semibold text-paper sm:inline">({user.username})</span>
      </Link>
      <form action={logout}>
        <button type="submit" className="transition hover:text-paper">
          Log out
        </button>
      </form>
    </div>
  );
}

