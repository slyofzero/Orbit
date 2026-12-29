// Maps validation error strings from lib/manage.ts checkForm to the editor's field slots,
// so each message shows right beside the field it belongs to.

export interface QuestionFieldErrors {
  type?: string;
  difficulty?: string;
  marks?: string;
  negativeMarks?: string;
  text?: string;
  options?: string;
  answer?: string;
  tolerance?: string;
  match?: string;
  explanation?: string;
  tags?: string;
  starter?: string;
  other: string[];
}

export const EMPTY_FIELD_ERRORS: QuestionFieldErrors = { other: [] };

export function splitFieldErrors(errors: string[]): QuestionFieldErrors {
  const out: QuestionFieldErrors = { other: [] };
  const put = (key: Exclude<keyof QuestionFieldErrors, "other">, msg: string) => {
    out[key] = out[key] ? `${out[key]} ${msg}` : msg;
  };
  for (const err of errors) {
    if (/^Write the question\.|^The question\b/i.test(err)) put("text", err);
    else if (/^The options\b|^An option\b|^Option [A-Z]\b|^Two options\b/i.test(err)) put("options", err);
    else if (/^The right answer\b|^Tick\b|^Write at least one accepted/i.test(err)) put("answer", err);
    else if (/^Marks\b/i.test(err)) put("marks", err);
    else if (/^Negative marks\b/i.test(err)) put("negativeMarks", err);
    else if (/^The allowed error\b/i.test(err)) put("tolerance", err);
    else if (/^How it is compared\b|^Case matters\b/i.test(err)) put("match", err);
    else if (/^The explanation\b/i.test(err)) put("explanation", err);
    else if (/^Tags\b|^Use at most \d+ tags/i.test(err)) put("tags", err);
    else if (/^The starter code\b/i.test(err)) put("starter", err);
    else if (/^Difficulty\b|^Pick a difficulty\b/i.test(err)) put("difficulty", err);
    else if (/^The type\b/i.test(err)) put("type", err);
    else out.other.push(err);
  }
  return out;
}
