"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { LogOut } from "lucide-react";

export function SignOutButton() {
  const [loading, setLoading] = useState(false);

  async function handleSignOut() {
    setLoading(true);
    try {
      const { data } = await authClient.signOut();
      // When Okta RP-initiated logout is available, Better-Auth returns its
      // end_session URL and the client's built-in redirect plugin already sent
      // the browser there (Okta then returns the user to postLogoutRedirectURI,
      // i.e. "/login"). If no provider-logout URL came back, navigate ourselves.
      const providerLogoutUrl = (data as { url?: string } | null)?.url;
      if (!providerLogoutUrl) window.location.href = "/login";
    } catch {
      setLoading(false);
    }
  }

  return (
    <Button variant="outline" size="sm" onClick={handleSignOut} disabled={loading}>
      <LogOut className="size-4" />
      {loading ? "Signing out…" : "Sign out"}
    </Button>
  );
}
