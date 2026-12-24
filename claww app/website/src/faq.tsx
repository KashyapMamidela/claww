// Questions people actually ask before joining a waitlist. Native <details>, so it works
// with a keyboard and a screen reader and without JavaScript; one open at a time.

import { FAQ } from './faqData';

/** Turns [label](url) into a link. */
const withLinks = (a: string) =>
  a.split(/(\[[^\]]+\]\([^)]+\))/).map((part) => {
    const m = part.match(/^\[(.+)\]\((.+)\)$/);
    return m ? (
      <a key={part} href={m[2]}>
        {m[1]}
      </a>
    ) : (
      part
    );
  });

export function Faq() {
  return (
    <section className="w-block faq" id="faq" aria-labelledby="faq-h">
      <div className="w-copy">
        <h2 id="faq-h">Questions, answered.</h2>
        <p className="w-body">
          Anything else? Write to <a href="mailto:support@claww.me">support@claww.me</a> or message us on Instagram.
        </p>
      </div>
      <div className="faq-list">
        {FAQ.map(({ q, a }) => (
          <details key={q} name="faq" className="faq-item">
            <summary>
              <span>{q}</span>
              <span className="faq-icon" aria-hidden />
            </summary>
            <div className="faq-a">
              <p>{withLinks(a)}</p>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
