export type Card = {
  id: string;
  term: string;
  definition: string;
  /** Optional topic/category, used to find weak areas (e.g. "Capitals", "Fractions"). */
  category?: string;
};

export type CardSet = {
  id: string;
  /** The student this set belongs to. */
  ownerId?: string;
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
  /** "mc" = multiple choice (Learn mode); undefined = written/spoken. */
  format?: "mc" | "written";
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

export type Direction = "definition" | "term" | "both";

export type Session = {
  id: string;
  studentId?: string;
  setId: string;
  setTitle: string;
  studentName: string;
  mode?: "study" | "learn";
  answerWith: Direction;
  requiredCorrect: number;
  cardCount: number;
  startedAt: number;
  finishedAt?: number;
  attempts: Attempt[];
};

export type PartnerRole = "Parent" | "Teacher" | "Tutor" | "Coach" | "Other" | "Linked account";

export type Partner = {
  id: string;
  name: string;
  email: string;
  role: PartnerRole;
  /** Send automatically when a study session finishes. */
  autoSend: boolean;
};

export type AppUser = {
  id: string;
  email: string;
  name: string;
  role: "student" | "guardian";
  linkCode: string | null;
};

export type LinkedPerson = { id: string; name: string; email: string };

export type Profile = {
  studentName: string;
  /** Extra people (beyond linked parent/teacher accounts) who can be emailed reports. */
  partners: Partner[];
  requiredCorrect: number;
  strictness: "lenient" | "strict";
  speechLang: string;
  autoSubmitSpeech: boolean;
  readAloud: boolean;
};
