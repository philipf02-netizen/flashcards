import type { Profile } from "./types";

export const defaultProfile: Profile = {
  studentName: "",
  partners: [],
  requiredCorrect: 3,
  strictness: "lenient",
  speechLang: "en-US",
  autoSubmitSpeech: true,
  readAloud: false,
};

export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
