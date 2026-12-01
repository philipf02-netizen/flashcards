export type Card = {
  id: string;
  term: string;
  definition: string;
  /** Optional topic/category, used to find weak areas (e.g. "Capitals", "Fractions"). */
  category?: string;
};

export type CardSet = {
  id: string;
  title: string;
  description?: string;
  cards: Card[];
  createdAt: number;
  updatedAt: number;
};

export type AnswerMethod = "typed" | "spoken";
export type GradeResult = "correct" | "close" | "wrong";
export type GradeKind = "exact" | "spelling" | "keywords" | "partial" | "blank" | "other";

export type Attempt = {
  cardId: string;
  prompt: string;
  expected: string;
  given: string;
  method: AnswerMethod;
  result: GradeResult;
  kind: GradeKind;
  similarity: number;
  overridden?: boolean;
  /** Was this card in its retest phase (missed earlier this session)? */
  retest: boolean;
  ms: number;
  category?: string;
  at: number;
};

export type Session = {
  id: string;
  setId: string;
  setTitle: string;
  studentName: string;
  answerWith: "definition" | "term";
  requiredCorrect: number;
  cardCount: number;
  startedAt: number;
  finishedAt?: number;
  attempts: Attempt[];
};

export type PartnerRole = "Parent" | "Teacher" | "Tutor" | "Coach" | "Other";

export type Partner = {
  id: string;
  name: string;
  email: string;
  role: PartnerRole;
  /** Send automatically when a study session finishes. */
  autoSend: boolean;
};

export type Profile = {
  studentName: string;
  partners: Partner[];
  requiredCorrect: number;
  strictness: "lenient" | "strict";
  speechLang: string;
  autoSubmitSpeech: boolean;
  readAloud: boolean;
};
