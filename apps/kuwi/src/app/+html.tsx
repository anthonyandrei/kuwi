import {
  ScrollViewStyleReset,
  useServerDocumentContext,
} from "expo-router/html";
import type { PropsWithChildren } from "react";
/** Render the exported web document with install metadata and system appearance tokens.
 * @param children - Expo Router's rendered application tree.
 * @returns The document shell with viewport, install, theme, and focus styles.
 */
export default function Html({ children }: PropsWithChildren) {
  const { headNodes, bodyNodes, htmlAttributes, bodyAttributes } =
    useServerDocumentContext();
  return (
    <html lang="en" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover"
        />
        <meta name="theme-color" content="#f9f5ec" />
        <meta name="theme-color" content="#241d1a" media="(prefers-color-scheme: dark)" />
        <style>{`
          @font-face {
            font-family: Inter;
            src: url('/fonts/Inter-variable.ttf') format('truetype');
            font-style: normal;
            font-weight: 100 900;
            font-display: swap;
          }
          @font-face {
            font-family: Figtree;
            src: url('/fonts/Figtree-variable.ttf') format('truetype');
            font-style: normal;
            font-weight: 100 900;
            font-display: swap;
          }
          :root {
            color-scheme: light dark;
            --kuwi-page: #f9f5ec;
            --kuwi-summary: #f0e4d4;
            --kuwi-ink: #30231d;
            --kuwi-accent-button: #843e28;
            --kuwi-accent-on: #ffffff;
            --kuwi-accent-text: #843e28;
            --kuwi-secondary-text: #665448;
            --kuwi-border: #c8b4a3;
            --kuwi-input-border: #9a806c;
            --kuwi-surface: #fffdf9;
            --kuwi-selected: #eddfcf;
            --kuwi-divider: #dfd0c1;
            --kuwi-soft: #f4ecdf;
            --kuwi-error-bg: #f8e5df;
            --kuwi-error-fg: #752e1a;
            --kuwi-warning-bg: #f5e8ce;
            --kuwi-warning-fg: #59391e;
            --kuwi-success-fg: #405a3b;
            --kuwi-danger-border: #d7a08c;
            --kuwi-danger-surface: #fff8f2;
          }
          @media (prefers-color-scheme: dark) {
            :root {
              --kuwi-page: #241d1a;
              --kuwi-summary: #3e2b24;
              --kuwi-ink: #fff0e6;
              --kuwi-accent-button: #ffb49a;
              --kuwi-accent-on: #381e15;
              --kuwi-accent-text: #ffb49a;
              --kuwi-secondary-text: #d7bdb0;
              --kuwi-border: #765647;
              --kuwi-input-border: #a78870;
              --kuwi-surface: #30241f;
              --kuwi-selected: #4a332a;
              --kuwi-divider: #594137;
              --kuwi-soft: #352821;
              --kuwi-error-bg: #542c2a;
              --kuwi-error-fg: #ffd5cd;
              --kuwi-warning-bg: #51402a;
              --kuwi-warning-fg: #f6d9a6;
              --kuwi-success-fg: #bce3c0;
              --kuwi-danger-border: #a9695b;
              --kuwi-danger-surface: #372421;
            }
          }
          html, body, #root { min-height: 100%; background: var(--kuwi-page); color: var(--kuwi-ink); }
          body { margin: 0; font-family: Inter, system-ui, sans-serif; }
          :focus-visible { outline: 3px solid #a3512d; outline-offset: 3px; }
          @media (prefers-color-scheme: dark) { :focus-visible { outline-color: #f0b58c; } }
          [aria-invalid="true"] { border-color: var(--kuwi-error-fg) !important; }
          [role="button"], [role="radio"], [role="checkbox"] {
            cursor: pointer;
            transition: filter 120ms ease, transform 120ms ease;
          }
          [role="button"]:hover:not([disabled]):not([aria-disabled="true"]),
          [role="radio"]:hover:not([disabled]):not([aria-disabled="true"]),
          [role="checkbox"]:hover:not([disabled]):not([aria-disabled="true"]) {
            filter: brightness(0.94);
          }
          [role="button"]:active:not([disabled]):not([aria-disabled="true"]),
          [role="radio"]:active:not([disabled]):not([aria-disabled="true"]),
          [role="checkbox"]:active:not([disabled]):not([aria-disabled="true"]) {
            transform: translateY(1px);
          }
          [role="button"][disabled], [role="button"][aria-disabled="true"] { cursor: not-allowed; }
          @media (prefers-reduced-motion: reduce) {
            [role="button"], [role="radio"], [role="checkbox"] { transition: none; }
          }
        `}</style>
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <ScrollViewStyleReset />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
