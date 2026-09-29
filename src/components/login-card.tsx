"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { AlertCircle, LogIn } from "lucide-react";

export function LoginCard() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSignIn() {
    setLoading(true);
    setError(null);
    try {
      await authClient.signIn.social({
        provider: "okta",
        callbackURL: "/dashboard",
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setLoading(false);
    }
  }

  return (
    <div className="p-8 border-2 border-amber-200 dark:border-amber-900 rounded-2xl bg-card shadow-2xl">
      <div className="space-y-6">
        <Button
          onClick={handleSignIn}
          disabled={loading}
          size="lg"
          className="w-full bg-gradient-to-r from-amber-400 to-orange-600 text-white hover:from-amber-500 hover:to-orange-700"
        >
          <LogIn className="size-4" />
          {loading ? "Redirecting to Okta…" : "Sign in with Okta"}
        </Button>

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
            <AlertCircle className="size-4 shrink-0 mt-0.5 text-destructive" />
            <span className="font-mono">{error}</span>
          </div>
        )}

        <div className="space-y-1 text-center text-xs text-muted-foreground text-balance">
          <p>
            The user authenticates with your identity provider. Your application calls
            Databricks using <strong>Workload Identity Federation</strong> for a Service Principal.
          </p>
          <p>The user never signs in to Databricks.</p>
        </div>
      </div>
    </div>
  );
}
