import Image from "next/image";
import { LoginCard } from "@/components/login-card";

export default function LoginPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-8 bg-gradient-to-b from-amber-50 to-white dark:from-amber-950/20 dark:to-background">
      <div className="max-w-md mx-auto w-full space-y-8">
        <div className="text-center space-y-4">
          <Image
            src="/img/logo.png"
            alt="Firefly logo"
            width={80}
            height={80}
            priority
            className="mx-auto h-20 w-20 object-contain"
          />
          <h1 className="text-4xl font-bold bg-gradient-to-r from-amber-500 to-orange-600 bg-clip-text text-transparent">
            PWAF: Authentication
          </h1>
          <p className="text-lg text-muted-foreground">
            Sign in to Firefly
          </p>
        </div>

        <LoginCard />
      </div>
    </div>
  );
}
