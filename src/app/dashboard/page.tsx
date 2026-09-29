import { redirect } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { getServerSession } from "@/lib/session";
import { getTenantSales, NoTenantError } from "@/lib/databricks/tenant-sales-flow";
import { SalesPanel } from "@/components/sales-panel";
import { SignOutButton } from "@/components/sign-out-button";

// Node.js runtime: this page reads the DB-backed session and drives the
// Databricks SDK + Lakebase, none of which run on Edge.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await getServerSession();
  if (!session) redirect("/login");

  const email = session.user.email;

  let content: React.ReactNode;
  try {
    const sales = await getTenantSales(email);
    content = <SalesPanel tenantName={sales.tenantName} sumSales={sales.sumSales} />;
  } catch (e) {
    // Log the underlying cause server-side; the user only sees a generic message.
    if (!(e instanceof NoTenantError)) {
      console.error(`getTenantSales failed for ${email}:`, e);
    }
    const message =
      e instanceof NoTenantError
        ? `No tenant is associated with ${email}. Ask an admin to map your account.`
        : "We couldn't load your sales data right now. Please try again later.";
    content = (
      <div className="flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
        <AlertCircle className="size-5 shrink-0 text-destructive" />
        <span>{message}</span>
      </div>
    );
  }

  return (
    <main className="min-h-screen p-8 bg-gradient-to-b from-amber-50 to-white dark:from-amber-950/20 dark:to-background">
      <div className="max-w-lg mx-auto w-full space-y-6 pt-10">
        <header className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-3xl font-bold">Welcome</h1>
            <p className="text-muted-foreground">{email}</p>
          </div>
          <SignOutButton />
        </header>
        {content}
      </div>
    </main>
  );
}
