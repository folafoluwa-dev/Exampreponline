/* Paste the approved legal text here. Pages show a "not yet published" notice while sections are empty. */
export type LegalDoc = { effectiveDate: string; sections: { heading: string; paragraphs: string[] }[] };
export const PRIVACY: LegalDoc = { effectiveDate: '', sections: [] };
export const TERMS: LegalDoc = { effectiveDate: '', sections: [] };
