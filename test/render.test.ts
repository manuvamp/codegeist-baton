import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { adfToText } from '../src/core/adf';
import { buildRecap } from '../src/core/recap';
import {
  briefingLine, coverReason, coverStateOfPlay, esc, formatDate, formatRange, handoverPageTitle, issueHandoverComment, pageHandoverComment,
  renderHandoverPage, returnedStatusHtml, thanksComment,
} from '../src/core/render';
import type { Handover, Signal } from '../src/core/types';
import {
  SITE, approvals, item, lee, manu, mentionedUnanswered, newlyAssigned, priya, scenarioCurrent, scenarioHandover, scenarioLedger,
} from './fixtures/recap/scenario';

/** Minimal well-formedness check: balanced tags, legal entities, no stray '<' or '&', quoted attributes. */
function assertWellFormed(xml: string): void {
  const stack: string[] = [];
  const re = /<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+="[^"<&]*(?:&(?:amp|lt|gt|quot|#39|#\d+);[^"<&]*)*")*)\s*(\/?)>/g;
  let last = 0;
  let m: RegExpExecArray | null;
  const checkText = (s: string): void => {
    if (s.includes('<') || s.includes('>')) throw new Error(`Stray angle bracket in text: ${s.slice(0, 80)}`);
    const bad = s.match(/&(?!(?:amp|lt|gt|quot|#39|#\d+);)/);
    if (bad) throw new Error(`Bare ampersand in text: ${s.slice(0, 80)}`);
  };
  while ((m = re.exec(xml))) {
    checkText(xml.slice(last, m.index));
    last = re.lastIndex;
    const [, close, name, , selfClose] = m;
    if (selfClose) continue;
    if (close) {
      const open = stack.pop();
      if (open !== name) throw new Error(`Closing </${name}> but open <${open}>`);
    } else stack.push(name);
  }
  checkText(xml.slice(last));
  if (stack.length) throw new Error(`Unclosed: ${stack.join(', ')}`);
}

const TODAY = '2026-12-20';

describe('dates', () => {
  it('formats dates in English, UTC, with the year only when far from today', () => {
    expect(formatDate('2026-12-23')).toBe('Dec 23');
    expect(formatDate('2026-12-23', '2026-11-28')).toBe('Dec 23');
    expect(formatDate('2027-01-04', '2026-12-20')).toBe('Jan 4'); // across New Year, 15 days away
    expect(formatDate('2027-08-01', '2026-12-20')).toBe('Aug 1, 2027');
    expect(formatDate('2026-12-31T23:30:00.000Z', '2026-12-01')).toBe('Dec 31');
    expect(formatDate('2027-01-01T00:30:00+05:30', '2026-12-01')).toBe('Dec 31');
    expect(formatDate('not a date')).toBe('not a date');
  });

  it('formats ranges and titles', () => {
    expect(formatRange('2026-12-23', '2027-01-04', '2027-01-02')).toBe('Dec 23 to Jan 4');
    expect(formatRange('2026-12-23', undefined)).toBe('from Dec 23');
    expect(handoverPageTitle(scenarioHandover())).toBe('Handover: Manu Parasuraman, Dec 23 to Jan 4');
    expect(handoverPageTitle({ ...scenarioHandover(), end: undefined, reason: 'leaving' })).toBe('Handover: Manu Parasuraman, from Dec 23');
  });
});

describe('briefingLine', () => {
  const h = scenarioHandover();
  it('counts per cover and what needs them this week', () => {
    // Priya: PAY-12 (high), PAY-15 (due Dec 29 > Dec 30? no: within 7 days of Dec 23), PAY-18, PAY-24, PAY-27, page.
    expect(briefingLine(h, TODAY, priya.accountId)).toBe('You are covering 6 things for Manu until Jan 4. 2 need you this week.');
    expect(briefingLine(h, TODAY, lee.accountId)).toBe('You are covering 2 things for Manu until Jan 4. 1 needs you this week.');
    expect(briefingLine(h, '2027-01-01', lee.accountId)).toBe('You are covering 2 things for Manu until Jan 4. 1 needs you this week.');
  });

  it('counts everything when no cover is given, and handles other reasons', () => {
    expect(briefingLine(h, TODAY)).toBe('You are covering 8 things for Manu until Jan 4. 3 need you this week.');
    expect(briefingLine({ ...h, reason: 'role_change' }, TODAY, 'nobody')).toBe('You are taking over 0 things from Manu.');
    const one: Handover = { ...h, reason: 'leaving', end: undefined, items: [item({ key: 'X-1', title: 'x', cover: priya })] };
    expect(briefingLine(one, TODAY, priya.accountId)).toBe('You are taking over 1 thing from Manu. None need you this week.');
    expect(briefingLine({ ...one, reason: 'leave' }, TODAY, priya.accountId)).toBe('You are covering 1 thing for Manu from Dec 23. None need you this week.');
  });
});

describe('esc', () => {
  it('escapes the five XML characters and drops illegal control characters', () => {
    expect(esc(`a & b < c > d " e ' f`)).toBe('a &amp; b &lt; c &gt; d &quot; e &#39; f');
    expect(esc('bell\u0007tab\tok')).toBe('belltab\tok');
    expect(esc(undefined)).toBe('');
  });
});

describe('renderHandoverPage', () => {
  const h = scenarioHandover();
  const { title, storageHtml: html } = renderHandoverPage(h, { today: TODAY, siteUrl: SITE });

  it('is well-formed XML', () => {
    expect(() => assertWellFormed(html)).not.toThrow();
    expect(() => assertWellFormed('<p>a<b>b</p></b>')).toThrow();
    expect(() => assertWellFormed('<p>a & b</p>')).toThrow();
  });

  it('mentions each cover exactly once, in the briefing panel at the top', () => {
    expect(title).toBe('Handover: Manu Parasuraman, Dec 23 to Jan 4');
    expect(html.startsWith('<ac:structured-macro ac:name="info"')).toBe(true);
    expect(html.match(/ri:account-id="u-priya"/g)).toHaveLength(1);
    expect(html.match(/ri:account-id="u-lee"/g)).toHaveLength(1);
    expect(html).toContain('<ac:link><ri:user ri:account-id="u-priya" /></ac:link>, you are covering 6 things for Manu until Jan 4. 2 need you this week.');
    expect(html).toContain('Manu Parasuraman is on leave from Dec 23 to Jan 4.');
  });

  it('lays out note, urgent items, a table per cover, approvals, pages and footer in order', () => {
    const order = [
      'A note from Manu',
      'Needs attention this week',
      'Covered by Priya Sharma (5)',
      'Covered by Lee Chen (2)',
      'Approvals Manu decides before leaving',
      '<h2>Pages</h2>',
      'Made with Baton on Dec 20. Nothing here was sent outside Atlassian.',
    ].map((s) => html.indexOf(s));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('escapes user text everywhere', () => {
    expect(html).toContain('Priya decides on refunds &amp; &lt;anything&gt; urgent.');
    expect(html).toContain('Reachable on phone for P1 only.<br/>Priya decides');
    expect(html).toContain('Webhook signature docs &lt;draft&gt; &amp; &quot;examples&quot;');
    expect(html).toContain('Arjun&#39;s question about retry limits');
  });

  it('renders risk lozenges, the three labelled lines, links and modes', () => {
    expect(html).toContain('<ac:parameter ac:name="colour">Red</ac:parameter><ac:parameter ac:name="title">High</ac:parameter>');
    expect(html).toContain('<ac:parameter ac:name="colour">Yellow</ac:parameter>');
    expect(html).toContain('<ac:parameter ac:name="colour">Grey</ac:parameter>');
    expect(html).toContain('<p><strong>Where it stands:</strong> In progress. Last update 2 days ago by Arjun. Due Dec 27, during the handover.</p>');
    expect(html).toContain('<strong>Waiting on:</strong>');
    expect(html).toContain('<strong>Next step:</strong>');
    expect(html).toContain(`<a href="${SITE}/browse/PAY-12">PAY-12</a> Payment retries fail for EU cards`);
    expect(html).toContain('Assigned to Priya');
    expect(html).toContain('Priya is watching');
    expect(html).toContain('For reference only');
    expect(html).toContain('<p>Customers in the EU see failed payments until this ships.</p>');
    expect(html).toContain(`<a href="${SITE}/browse/PAY-7">PAY-7</a> Access request: production database: Change approval`);
    expect(html).toContain(`<a href="${SITE}/wiki/spaces/PAY/pages/98765">Payments on-call runbook</a>`);
    expect(html).toContain(`PAY-12</a> Payment retries fail for EU cards (Priya): Arjun asked Manu something on Dec 18; Due Dec 27, during the handover.`);
    expect(html).not.toContain('PAY-33');
  });

  it('copes with no covers, no note, nothing urgent and no approvals', () => {
    const bare: Handover = { ...h, note: undefined, items: [item({ key: 'X-1', title: 'Small thing' })] };
    const out = renderHandoverPage(bare, { today: TODAY, siteUrl: SITE }).storageHtml;
    assertWellFormed(out);
    expect(out).toContain('Manu is handing over 1 thing. No cover was chosen: everything stays with Manu, and Baton only records it.');
    expect(out).toContain('Nothing is urgent this week.');
    expect(out).toContain('No cover chosen (1)');
    expect(out).not.toContain('A note from');
    expect(out).not.toContain('Approvals Manu decides before leaving');
    expect(out).not.toContain('<h2>Pages</h2>');
  });

  it('writes the samples for the orchestrator', () => {
    const dir = join(__dirname, '..', 'docs', 'samples');
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, 'handover-page.html'),
      `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>` +
        `<style>body{font-family:system-ui,sans-serif;max-width:960px;margin:2rem auto;padding:0 16px;line-height:1.5}` +
        `table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px;vertical-align:top;text-align:left}` +
        `ac\\:structured-macro[ac\\:name=info]{display:block;background:#e9f2ff;padding:8px 16px;border-radius:4px}</style></head>` +
        `<body><h1>${esc(title)}</h1>\n${html}\n</body></html>\n`,
    );
    const recap = buildRecap({
      handover: h,
      ledger: scenarioLedger(),
      current: scenarioCurrent(),
      newlyAssigned: newlyAssigned(),
      mentionedUnanswered: mentionedUnanswered(),
      approvals: approvals(),
      today: '2027-01-04',
      now: '2027-01-04T08:00:00.000Z',
      siteUrl: SITE,
    });
    writeFileSync(join(dir, 'recap.json'), JSON.stringify(recap, null, 2) + '\n');
  });
});

/** Page text with tags removed, quoted comment excerpts removed and the briefing sentences ("Priya, you are covering ...") removed. */
function addressedToOwner(html: string): string[] {
  const text = html
    .replace(/<ac:link>[\s\S]*?<\/ac:link>, you are [^<]*/g, '')
    .replace(/&quot;[\s\S]*?&quot;/g, '')
    .replace(/<[^>]+>/g, ' ');
  return text.match(/\b(you|your|yours|you're|you've)\b/gi) ?? [];
}

describe('written for the cover, not the owner', () => {
  const h = scenarioHandover();
  const html = renderHandoverPage(h, { today: TODAY, siteUrl: SITE }).storageHtml;
  const pay12 = h.items[0];
  const sigOf = (type: Signal['type']): Signal => pay12.signals.find((x) => x.type === type)!;
  const arjunQ = { by: { accountId: 'u-arjun', displayName: 'Arjun Rao' }, at: '2026-12-18T10:00:00.000Z', excerpt: 'Can you confirm the limit?' };
  const realPay12 = {
    ...pay12,
    facts: { ...pay12.facts, lastQuestion: arjunQ },
    stateOfPlay: {
      ...pay12.stateOfPlay,
      stands: 'In progress. Last update 2 days ago by Arjun. Due Dec 27, while you are away.',
      waitingOn: 'Arjun Rao asked you on Dec 18: "Can you confirm the limit?"',
      next: "Answer Arjun Rao's question, or ask Lee to.",
    },
  };

  it('rewrites each signal in the third person from its type and facts', () => {
    expect(coverReason(sigOf('waiting_on_you'), pay12, h, TODAY)).toBe('Arjun asked Manu something on Dec 18');
    expect(coverReason(sigOf('due_while_away'), pay12, h, TODAY)).toBe('Due Dec 27, during the handover');
    const noEnd = { ...h, end: undefined, reason: 'leaving' as const };
    expect(coverReason(sigOf('due_while_away'), pay12, noEnd, TODAY)).toBe('Due Dec 27, after Manu leaves');
    const soon: Signal = { type: 'due_soon', points: 15, reason: 'Due Dec 24, before you go', at: '2026-12-24' };
    expect(coverReason(soon, pay12, h, TODAY)).toBe('Due Dec 24, just before the handover');
    const appr: Signal = { type: 'approval_pending', points: 25, reason: 'Your approval is pending' };
    expect(coverReason(appr, pay12, h, TODAY)).toBe("Waiting on Manu's approval");
    const pg: Signal = { type: 'page_open_comments', points: 10, reason: '3 open comments on your page' };
    expect(coverReason(pg, pay12, h, TODAY)).toBe("3 open comments on Manu's page");
    expect(coverReason({ ...pg, reason: '1 open comment on your page' }, pay12, h, TODAY)).toBe("1 open comment on Manu's page");
    // Types that are not owner-addressed, and reasons it cannot parse, keep the original text.
    expect(coverReason({ type: 'high_priority', points: 10, reason: 'High priority' }, pay12, h, TODAY)).toBe('High priority');
    expect(coverReason({ type: 'due_while_away', points: 25, reason: 'Something odd' }, pay12, h, TODAY)).toBe('Something odd');
    expect(coverReason({ type: 'waiting_on_you', points: 30, reason: 'Odd' }, pay12, h, TODAY)).toBe('Odd');
  });

  it('uses the third person in the needs-attention list', () => {
    expect(html).toContain('Arjun asked Manu something on Dec 18; Due Dec 27, during the handover.');
    expect(html).not.toContain('asked you something');
  });

  it("rewrites an older 'Answer A colleague (demo)'s question' line for the cover", () => {
    const old = { ...realPay12, stateOfPlay: { ...realPay12.stateOfPlay, next: "Answer A colleague (demo)'s question." } };
    expect(coverStateOfPlay(old, h, TODAY).next).toBe('Answer the question from a colleague (demo).');
  });

  it('rewords the template lines that address the owner, and leaves the rest alone', () => {
    expect(coverStateOfPlay(realPay12, h, TODAY)).toEqual({
      stands: 'In progress. Last update 2 days ago by Arjun. Due Dec 27, during the handover.',
      waitingOn: 'Arjun Rao asked Manu on Dec 18: "Can you confirm the limit?"',
      next: "Answer Arjun Rao's question, or ask Lee to.",
    });
    const sop = h.items[9].stateOfPlay;
    const approval = {
      ...h.items[9],
      stateOfPlay: {
        ...sop,
        stands: 'Waiting for approval. Your approval is pending. Last update yesterday.',
        waitingOn: 'Your approval is pending. Baton cannot hand approvals over.',
        next: 'Approve or decline it in Jira before you go.',
      },
    };
    expect(coverStateOfPlay(approval, h, TODAY)).toEqual({
      stands: "Waiting for approval. Waiting on Manu's approval. Last update yesterday.",
      waitingOn: "Waiting on Manu's approval. Baton cannot hand approvals over.",
      next: 'Approve or decline it in Jira before Manu goes.',
    });
    const dueSoon = { ...h.items[3], stateOfPlay: { ...h.items[3].stateOfPlay, stands: 'In review. Due Dec 24, before you go.' } };
    expect(coverStateOfPlay(dueSoon, h, TODAY).stands).toBe('In review. Due Dec 24, just before the handover.');
  });

  it('the richest page has no "you" or "your" outside quoted excerpts and the briefing sentences', () => {
    expect(addressedToOwner(html)).toEqual([]);
    // The helper does see a leak when there is one.
    expect(addressedToOwner('<p>Arjun asked you something</p>')).toEqual(['you']);
    expect(addressedToOwner('<p>He said &quot;ask you&quot;</p>')).toEqual([]);
    expect(addressedToOwner('<p><ac:link><ri:user ri:account-id="x" /></ac:link>, you are covering 2 things</p>')).toEqual([]);
  });

  it('a page built from real template lines (question, approval, due soon) has no owner-addressed text either', () => {
    const real: Handover = {
      ...h,
      items: [
        realPay12,
        { ...h.items[3], stateOfPlay: { ...h.items[3].stateOfPlay, stands: 'In review. Due Dec 24, before you go.' } },
        { ...h.items[8], stateOfPlay: { ...h.items[8].stateOfPlay, stands: 'Page in the PAY space.' } },
        { ...h.items[9], stateOfPlay: { ...h.items[9].stateOfPlay, stands: 'Your approval is pending.', next: 'Approve or decline it in Jira before you go.' } },
      ],
    };
    const out = renderHandoverPage(real, { today: TODAY, siteUrl: SITE }).storageHtml;
    assertWellFormed(out);
    expect(addressedToOwner(out)).toEqual([]);
    expect(out).toContain('Arjun Rao asked Manu on Dec 18: &quot;Can you confirm the limit?&quot;');
    const c = adfToText(issueHandoverComment(real.items[0], real, real.page!.url));
    expect(c).not.toMatch(/asked you|you are away/);
    expect(c).toContain('Arjun Rao asked Manu on Dec 18');
  });
});

describe('comments', () => {
  const h = scenarioHandover();
  const pay12 = h.items[0];

  it('issue comment: bold line with dates and cover, three labelled bullets, page link, no mention', () => {
    const d = issueHandoverComment(pay12, h, h.page!.url);
    expect(d.type).toBe('doc');
    expect(d.content[0].content![0]).toEqual({ type: 'text', text: 'Handed over by Baton.', marks: [{ type: 'strong' }] });
    expect(adfToText(d).replace(/\n+/g, '\n')).toBe(
      [
        'Handed over by Baton. Manu is away Dec 23 to Jan 4, and Priya Sharma is covering it.',
        'Where it stands: In progress. Last update 2 days ago by Arjun. Due Dec 27, during the handover.',
        "Waiting on: Arjun's question about retry limits for 3-D Secure cards.",
        'Next step: Answer Arjun on the retry limit, or ask Lee, who wrote the original retry code.',
        'Full handover: Handover: Manu Parasuraman, Dec 23 to Jan 4',
      ].join('\n'),
    );
    expect(JSON.stringify(d)).not.toContain('"mention"');
    expect(d.content[1].type).toBe('bulletList');
    expect(JSON.stringify(d.content[2])).toContain(`"href":"${h.page!.url}"`);
  });

  it('issue comment without page, watch mode, and no cover', () => {
    const watch = issueHandoverComment(h.items[5], h);
    expect(adfToText(watch).split('\n')[0]).toBe('Handed over by Baton. Manu is away Dec 23 to Jan 4, and Priya Sharma is watching it.');
    expect(watch.content).toHaveLength(2);
    const none = issueHandoverComment({ ...pay12, cover: undefined }, { ...h, reason: 'role_change' });
    expect(adfToText(none).split('\n')[0]).toBe('Handed over by Baton. Manu moves to a new role on Dec 23. No cover was chosen: it stays with Manu, and Baton only records it.');
  });

  it('page comment is escaped storage HTML', () => {
    const page = { ...h.items[8], stateOfPlay: { ...h.items[8].stateOfPlay, next: 'Fix <table> & "notes"' } };
    const html = pageHandoverComment(page, h, h.page!.url);
    assertWellFormed(html);
    expect(html).toContain('<p><strong>Handed over by Baton.</strong> Manu is away Dec 23 to Jan 4, and Priya Sharma is covering it.</p>');
    expect(html).toContain('Fix &lt;table&gt; &amp; &quot;notes&quot;');
    expect(html).toContain(`<a href="${h.page!.url}">`);
  });

  it('thanks comment and returned status', () => {
    expect(adfToText(thanksComment(h, pay12))).toBe('Back from leave and taking this back. Thanks, Priya, for covering.');
    expect(adfToText(thanksComment({ ...h, reason: 'role_change' }, { ...pay12, cover: undefined }))).toBe('Taking this back.');
    const s = returnedStatusHtml(h, '2027-01-04');
    assertWellFormed(s);
    expect(s).toContain('<ac:parameter ac:name="title">Returned</ac:parameter>');
    expect(s).toContain('Returned on Jan 4. Manu has taken the work back.');
    expect(manu.displayName).toBe('Manu Parasuraman');
  });
});
