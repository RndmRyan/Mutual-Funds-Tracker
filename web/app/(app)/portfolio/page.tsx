import { BrowserImport } from "@/components/browser-import";
import { LocalPortfolio } from "@/components/local-portfolio";
import { PortfolioView } from "@/components/portfolio-view";
import { loadPortfolio } from "@/lib/portfolio";
import { getFunds, getHealth } from "@/lib/queries";
import { getUser } from "@/lib/session";

export const metadata = { title: "My portfolio" };

export default async function PortfolioPage() {
  const [user, all, health] = await Promise.all([getUser(), getFunds(), getHealth()]);
  const funds = all.map((f) => ({ fundKey: f.fundKey, fundName: f.fundName, category: f.category }));
  const today = new Date().toISOString().slice(0, 10);
  if (!user) return <LocalPortfolio funds={funds} today={today} health={health} />;
  return <PortfolioView data={await loadPortfolio(user.id)} funds={funds} today={today} mode="account" health={health} banner={<BrowserImport />} />;
}
