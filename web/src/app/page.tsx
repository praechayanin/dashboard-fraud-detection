import { FraudDashboard } from "@/components/FraudDashboard";
import type { ActiveTab } from "@/components/DashboardHeader";

const VALID_TABS: ActiveTab[] = [
  "EXECUTIVE",
  "QUEUE",
  "TRANSACTIONS",
  "NETWORK",
  "RULES",
  "REPORTS",
];

interface HomePageProps {
  searchParams: Promise<{ tab?: string }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;
  const rawTab = params?.tab?.toUpperCase() as ActiveTab | undefined;
  const initialTab: ActiveTab =
    rawTab && VALID_TABS.includes(rawTab) ? rawTab : "EXECUTIVE";

  return <FraudDashboard initialTab={initialTab} />;
}
