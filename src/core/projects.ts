// Which project the demo data should go to by default. Pure.

export interface ProjectChoice {
  key: string;
  name: string;
  projectTypeKey?: string; // Jira: software | business | service_desk
}

/** Jira's own sample/template projects: "(Example) Billing System Dev (SAM1)", "Sample ...", "... template". */
export function isSampleProject(p: ProjectChoice): boolean {
  return /^\s*\((example|sample|template)\)/i.test(p.name) || /\b(sample|template)\b/i.test(p.name) || /^(SAM|TEMP|DEMO)\d*$/i.test(p.key);
}

/**
 * How a Confluence space reads in a picker: its name, never the raw key. A personal space (key "~<account id>")
 * reads "<Name> (personal space)".
 */
export function spaceLabel(s: { key: string; name: string; type?: string }): string {
  const name = (s.name ?? '').trim();
  const readable = name && !name.startsWith('~') ? name : '';
  if (s.key?.startsWith('~') || s.type === 'personal') return readable ? `${readable} (personal space)` : 'Personal space';
  return readable || s.key;
}

/** First software project that is not a sample, else the first non-sample project, else the first project. */
export function pickDefaultProject<T extends ProjectChoice>(projects: T[]): T | undefined {
  const real = projects.filter((p) => !isSampleProject(p));
  return real.find((p) => p.projectTypeKey === 'software') ?? real[0] ?? projects.find((p) => p.projectTypeKey === 'software') ?? projects[0];
}
