import { Calculator } from "@/components/Calculator";

/** Home page. A server component: it renders the headline, then hands off to the interactive calculator. */
export default function HomePage() {
  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Split the bills that aren&apos;t 50/50.
        </h1>
        <p className="max-w-2xl text-lg text-slate-600">
          Unequal rooms, bulk grocery runs, shared subscriptions. Enter it once, get a fair answer,
          and send everyone a link. No account, no app, no spreadsheet.
        </p>
      </div>
      <Calculator />
    </div>
  );
}
