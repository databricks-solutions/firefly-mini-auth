import { TrendingUp } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export function SalesPanel({
  tenantName,
  sumSales,
}: {
  tenantName: string;
  sumSales: number;
}) {
  return (
    <Card className="border-2 border-amber-100 dark:border-amber-900">
      <CardHeader>
        <CardDescription>Tenant</CardDescription>
        <CardTitle className="text-2xl">{tenantName}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-amber-100 dark:bg-amber-900/30 p-3">
            <TrendingUp className="size-6 text-orange-600 dark:text-amber-400" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Total Sales</p>
            <p className="text-3xl font-bold tabular-nums">
              {currency.format(sumSales)}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
