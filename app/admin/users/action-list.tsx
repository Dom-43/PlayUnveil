import Link from "next/link";
import type { listAdminActions } from "@/lib/admin/user-lookup";
import { adminTime, BAN_REASONS } from "./labels";

const ACTIONS = { ban: "suspended", unban: "lifted the suspension of", delete: "deleted" } as const;

export function ActionList({ actions }: { actions: Awaited<ReturnType<typeof listAdminActions>> }) {
  if (actions.length === 0) {
    return <p className="mt-4 text-sm text-muted">Nothing yet.</p>;
  }
  return (
    <ul className="mt-4 space-y-2 text-sm">
      {actions.map((a) => (
        <li key={a.id} className="border-t border-line pt-2">
          <span className="font-semibold">{a.admin ?? "A deleted admin"}</span> {ACTIONS[a.action]}{" "}
          {a.targetId ? (
            <Link href={`/admin/users/${a.targetId}`} prefetch={false} className="underline">
              {a.target}
            </Link>
          ) : (
            a.action === "delete" ? "an account" : "an account that no longer exists"
          )}
          {a.reason && <span className="text-muted"> · {BAN_REASONS[a.reason]}</span>}
          <span className="block text-xs text-muted">{adminTime(a.createdAt)} UTC</span>
        </li>
      ))}
    </ul>
  );
}
