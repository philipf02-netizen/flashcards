"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/* Minimal typings for the Web Speech API (not in TS's DOM lib). */
type SRAlt = { transcript: string; confidence: number };
type SRResult = { isFinal: boolean; length: number; [i: number]: SRAlt };
type SREvent = { resultIndex: number; results: { length: number; [i: number]: SRResult } };
type SR = {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

function getCtor(): (new () => SR) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useSpeech(lang: string) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const rec = useRef<SR | null>(null);

  useEffect(() => setSupported(!!getCtor()), []);
  useEffect(() => () => rec.current?.abort(), []);

  const start = useCallback(
    (onFinal: (alternatives: string[]) => void) => {
      const Ctor = getCtor();
      if (!Ctor) return;
      rec.current?.abort();
      const r = new Ctor();
      r.lang = lang;
      r.continuous = false;
      r.interimResults = true;
      r.maxAlternatives = 5;
      let done = false;
      r.onresult = (e) => {
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i];
          if (res.isFinal && !done) {
            done = true;
            const alts: string[] = [];
            for (let j = 0; j < res.length; j++) alts.push(res[j].transcript.trim());
            setInterim(alts[0] ?? "");
            onFinal(alts.filter(Boolean));
          } else {
            setInterim(res[0].transcript);
          }
        }
      };
      r.onerror = (e) => {
        setError(
          e.error === "not-allowed" || e.error === "service-not-allowed"
            ? "Microphone permission was blocked. Allow the microphone for this site in your browser settings."
            : e.error === "no-speech"
              ? "Didn’t hear anything — try again."
              : `Speech error: ${e.error}`
        );
      };
      r.onend = () => setListening(false);
      rec.current = r;
      setError("");
      setInterim("");
      setListening(true);
      try {
        r.start();
      } catch {
        setListening(false);
      }
    },
    [lang]
  );

  const stop = useCallback(() => rec.current?.stop(), []);

  return { supported, listening, interim, error, start, stop };
}

export function speak(text: string, lang: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  window.speechSynthesis.speak(u);
}
