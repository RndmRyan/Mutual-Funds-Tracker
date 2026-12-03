"use client";

import Script from "next/script";
import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { submitSuggestion, type SuggestState } from "@/lib/suggestions";

declare global {
  interface Window {
    grecaptcha?: {
      ready: (cb: () => void) => void;
      render?: (el: HTMLElement, o: { sitekey: string }) => number;
      reset: (id?: number) => void;
    };
  }
}

const initial: SuggestState = { ok: false, message: null };

export function SuggestionBox({ siteKey }: { siteKey: string | null }) {
  const [state, action, pending] = useActionState(submitSuggestion, initial);
  const form = useRef<HTMLFormElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const widget = useRef<number | null>(null);

  // api.js arrives before render() exists; ready() waits for the rest of the library.
  const renderWidget = () => window.grecaptcha?.ready?.(() => {
    if (siteKey && slot.current && window.grecaptcha?.render && widget.current === null) {
      widget.current = window.grecaptcha.render(slot.current, { sitekey: siteKey });
    }
  });
  useEffect(renderWidget); // also covers arriving here by client navigation, after the script loaded

  useEffect(() => {
    if (!state.message) return;
    if (state.ok) {
      toast.success(state.message);
      form.current?.reset();
    }
    if (widget.current !== null) window.grecaptcha?.reset(widget.current);
  }, [state]);

  return (
    <section id="suggest" aria-labelledby="suggest-head" className="well grid gap-8 p-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:p-8">
      <div>
        <h2 id="suggest-head" className="text-2xl">What should I add next?</h2>
        <p className="mt-2 text-ink-2">
          A feature, a fund house, a chart you wish was here. I read every one.
        </p>
      </div>
      {siteKey ? (
        <form ref={form} action={action} className="grid gap-4 sm:grid-cols-2">
          <Script src="https://www.google.com/recaptcha/api.js?render=explicit" strategy="lazyOnload" onReady={renderWidget} />
          <div className="grid gap-1.5">
            <Label htmlFor="s-name">Your name</Label>
            <Input id="s-name" name="name" required maxLength={60} placeholder="Chris" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="s-from">From (optional)</Label>
            <Input id="s-from" name="from" maxLength={80} placeholder="Company, city or site" />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="s-msg">The idea</Label>
            <Textarea id="s-msg" name="message" required minLength={3} maxLength={1000} rows={3}
              placeholder="Make it dark themed" />
          </div>
          {/* honeypot, hidden from people and screen readers */}
          <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
          <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
            <div ref={slot} />
            <Button type="submit" disabled={pending} className="ml-auto">{pending ? "Sending…" : "Send suggestion"}</Button>
          </div>
          {state.message && !state.ok && <p role="alert" className="text-sm text-down sm:col-span-2">{state.message}</p>}
        </form>
      ) : (
        <p className="self-center text-sm text-ink-2">
          The suggestion box opens once its reCAPTCHA keys are set.
        </p>
      )}
    </section>
  );
}
