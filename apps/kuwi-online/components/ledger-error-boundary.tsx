"use client";

import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

type Props = { children: ReactNode };
type State = { failed: boolean };

export class LedgerErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="rounded-3xl border border-destructive/30 bg-white p-6" role="alert">
        <h2 className="text-lg font-semibold">Kuwi could not load your ledger</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Check your connection and try again. Kuwi will show the saved ledger after Convex confirms it.
        </p>
        <Button className="mt-5" onClick={() => this.setState({ failed: false })}>Try again</Button>
      </section>
    );
  }
}
