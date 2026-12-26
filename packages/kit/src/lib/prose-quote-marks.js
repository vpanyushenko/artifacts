// A Tailwind plugin that keeps @tailwindcss/typography from drawing curly marks around a quote block:
// Tailwind writes no rule for a null. Drawn marks aren't text, so a selection or a copy left them
// out, and the left bar already says it's a quote. Left unwritten rather than overridden: a rule on
// `p:first-of-type` or `p:last-of-type`, whatever it draws, restyles every paragraph of a reply as
// each new one streams in.
export default {
  handler() {},
  config: {
    theme: {
      extend: {
        typography: {
          DEFAULT: {
            css: {
              "blockquote p:first-of-type::before": null,
              "blockquote p:last-of-type::after": null
            }
          }
        }
      }
    }
  }
};
