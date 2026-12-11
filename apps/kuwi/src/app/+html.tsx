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
        <title>Kuwi</title>
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover"
        />
        <meta name="theme-color" content="#f5f7f0" />
        <meta name="theme-color" content="#182218" media="(prefers-color-scheme: dark)" />
        <style>{`
          :root {
            color-scheme: light dark;
            --kuwi-page: #f5f7f0;
            --kuwi-summary: #e7f1df;
            --kuwi-ink: #163300;
            --kuwi-accent-button: #9fe870;
            --kuwi-accent-on: #163300;
            --kuwi-accent-text: #35651f;
            --kuwi-secondary-text: #52634b;
            --kuwi-border: #d5e0cf;
            --kuwi-input-border: #82977a;
            --kuwi-field-boundary: #687d5f;
            --kuwi-surface: #ffffff;
            --kuwi-selected: #e3efd9;
            --kuwi-divider: #dce5d6;
            --kuwi-soft: #edf3e8;
            --kuwi-error-bg: #f8e3df;
            --kuwi-error-fg: #812f25;
            --kuwi-warning-bg: #f5edcf;
            --kuwi-warning-fg: #5e4b17;
            --kuwi-success-fg: #356c35;
            --kuwi-danger-border: #d99a8e;
            --kuwi-danger-surface: #fff8f5;
            --kuwi-mark-bg: #dbe9d1;
            --kuwi-mark-fg: #24451a;
            --kuwi-shadow: #dce8d4;
            --kuwi-chart-1: #35651f;
            --kuwi-chart-2: #709c4d;
            --kuwi-chart-3: #bc8d38;
            --kuwi-chart-4: #56798b;
            --kuwi-chart-5: #917253;
            --kuwi-chart-6: #43806d;
          }
          @media (prefers-color-scheme: dark) {
            :root {
              --kuwi-page: #182218;
              --kuwi-summary: #273727;
              --kuwi-ink: #f0f5eb;
              --kuwi-accent-button: #9fe870;
              --kuwi-accent-on: #163300;
              --kuwi-accent-text: #b4e992;
              --kuwi-secondary-text: #c0ceb7;
              --kuwi-border: #3b4a38;
              --kuwi-input-border: #71846b;
              --kuwi-field-boundary: #82977a;
              --kuwi-surface: #222e21;
              --kuwi-selected: #30422e;
              --kuwi-divider: #364435;
              --kuwi-soft: #273527;
              --kuwi-error-bg: #4d2926;
              --kuwi-error-fg: #ffd1c9;
              --kuwi-warning-bg: #463b21;
              --kuwi-warning-fg: #f5dda1;
              --kuwi-success-fg: #b7e5b2;
              --kuwi-danger-border: #946359;
              --kuwi-danger-surface: #302321;
              --kuwi-mark-bg: #344733;
              --kuwi-mark-fg: #d9f3c9;
              --kuwi-shadow: #111a12;
              --kuwi-chart-1: #a7da82;
              --kuwi-chart-2: #7fb766;
              --kuwi-chart-3: #edc76d;
              --kuwi-chart-4: #8bb8c8;
              --kuwi-chart-5: #d0a77a;
              --kuwi-chart-6: #7dc5a7;
            }
          }
          html, body, #root { min-height: 100%; background: var(--kuwi-page); color: var(--kuwi-ink); }
          body { margin: 0; font-family: system-ui, -apple-system, BlinkMacSystemFont, sans-serif; }
          :focus-visible { outline: 3px solid #528237; outline-offset: 3px; }
          #route-heading:focus { outline: none; }
          @media (prefers-color-scheme: dark) { :focus-visible { outline-color: #9fe870; } }
          #koala-wave-arm {
            transform-box: view-box;
            transform-origin: 107px 125px;
            animation: kuwi-koala-wave 1.85s cubic-bezier(.2, .8, .2, 1) both;
          }
          @keyframes kuwi-koala-wave {
            0% { transform: rotate(58deg); }
            20% { transform: rotate(2deg); }
            32% { transform: rotate(-18deg); }
            44% { transform: rotate(12deg); }
            56% { transform: rotate(-16deg); }
            68% { transform: rotate(9deg); }
            80% { transform: rotate(0deg); }
            100% { transform: rotate(56deg); }
          }
          #koala-wallet-peek, #koala-budget-peek {
            animation: kuwi-koala-peek 560ms cubic-bezier(.16, 1, .3, 1) both;
          }
          @keyframes kuwi-koala-peek {
            0% { transform: translateY(13px); }
            68% { transform: translateY(-2px); }
            100% { transform: translateY(0); }
          }
          #welcome-mark {
            transform-origin: 50% 50%;
            animation: kuwi-welcome-focus 620ms cubic-bezier(.16, 1, .3, 1) both;
          }
          @keyframes kuwi-welcome-focus {
            0% { transform: scale(.88); filter: blur(2px); }
            72% { transform: scale(1.025); filter: blur(0); }
            100% { transform: scale(1); filter: none; }
          }
          @media (prefers-reduced-motion: reduce) {
            #koala-wave-arm, #koala-wallet-peek, #koala-budget-peek, #welcome-mark { animation: none; }
          }
          #main-navigation-pill { backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px); }
          @media (prefers-reduced-transparency: reduce) { #main-navigation-pill { background: var(--kuwi-surface); } }
          #quick-entry-app-frame {
            position: fixed;
            inset: var(--kuwi-form-top, 0px) 0 auto;
            min-height: 0;
            height: var(--kuwi-form-height, 100dvh);
            overflow: hidden;
          }
          /* Leave clear space for the fixed Save action outside the scrolling form. */
          #quick-entry-app-frame > #main-scroll {
            flex: 0 1 auto !important;
            height: calc(var(--kuwi-form-height, 100dvh) - 96px - env(safe-area-inset-bottom, 0px)) !important;
            max-height: calc(var(--kuwi-form-height, 100dvh) - 96px - env(safe-area-inset-bottom, 0px)) !important;
            margin-bottom: 0 !important;
            transform: none !important;
          }
          #quick-entry-save {
            position: fixed;
            z-index: 10;
            left: max(20px, env(safe-area-inset-left, 0px));
            right: max(20px, env(safe-area-inset-right, 0px));
            top: calc(var(--kuwi-form-top, 0px) + var(--kuwi-form-height, 100dvh) - 66px - env(safe-area-inset-bottom, 0px));
            max-width: 440px;
            margin-left: auto;
            margin-right: auto;
            box-shadow: 0 8px 22px color-mix(in srgb, var(--kuwi-ink) 20%, transparent);
          }
          #entry-keyboard-shortcut { display: none; }
          @media (min-width: 768px) {
            #transfer-accounts { flex-direction: row; }
            #entry-keyboard-shortcut { display: block; }
          }
          @media (min-width: 1040px) {
            #home-workspace {
              display: grid;
              grid-template-columns: minmax(0, 0.86fr) minmax(0, 1.14fr);
              grid-template-rows: auto auto 1fr auto;
              align-items: start;
              gap: 24px 32px;
            }
            #home-overview { display: contents; }
            #home-heading { grid-column: 1 / -1; }
            #home-net-worth { grid-column: 1; grid-row: 2; }
            #home-spending { grid-column: 1; grid-row: 3; }
            #home-recent { grid-column: 2; grid-row: 2 / 4; }
            #home-spending-details { grid-column: 1 / -1; }
            [id^="wallet-group-"] { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
            #budget-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
          }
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
