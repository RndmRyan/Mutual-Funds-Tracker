import { redirect } from "next/navigation";
import { auth, devLoginEnabled, signIn } from "@/auth";

export default async function Landing() {
  const session = await auth();
  if (session?.user?.id) redirect("/portfolio");

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-6 py-16">
      <p className="text-sm font-medium text-accent">FundLens</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">
        See what your mutual fund investments are actually worth.
      </h1>
      <p className="mt-4 text-lg text-ink-2">
        Enter what you invested and when. FundLens keeps a validated daily price history for every fund and
        shows how your money has grown, how funds compare, and which ones moved unusually.
      </p>

      <div className="mt-8 flex flex-wrap gap-3">
        <form
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: "/portfolio" });
          }}
        >
          <button className="btn">Sign in with Google</button>
        </form>
        {devLoginEnabled && (
          <form
            action={async () => {
              "use server";
              await signIn("dev", { redirectTo: "/portfolio" });
            }}
          >
            <button className="btn btn-quiet">Local dev login</button>
          </form>
        )}
      </div>

      <ul className="mt-10 grid gap-4 text-sm text-ink-2 sm:grid-cols-3">
        <li className="card"><strong className="text-ink">Your portfolio.</strong> Value over time, gain, and money-weighted return.</li>
        <li className="card"><strong className="text-ink">Fund analytics.</strong> Returns, volatility, drawdown, leaderboard and side-by-side comparison.</li>
        <li className="card"><strong className="text-ink">Honest data.</strong> Every price sheet is checked before it is shown, and the app says when data is stale.</li>
      </ul>

      <p className="notice mt-10">
        <strong>Educational project. Not financial advice.</strong> FundLens reports publicly disclosed fund
        prices and simple statistics. Returns shown are price returns and may exclude dividends. Nothing here is
        a recommendation to buy or sell.
      </p>
    </main>
  );
}
