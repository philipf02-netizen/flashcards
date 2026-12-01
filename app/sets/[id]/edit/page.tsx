"use client";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import SetEditor from "@/components/SetEditor";
import { getSet } from "@/lib/storage";
import type { CardSet } from "@/lib/types";

export default function EditSet() {
  const { id } = useParams<{ id: string }>();
  const [set, setSet] = useState<CardSet | null | undefined>(undefined);
  useEffect(() => setSet(getSet(id) ?? null), [id]);
  if (set === undefined) return <main className="wrap" />;
  if (set === null) return <main className="wrap">Set not found.</main>;
  return (
    <main className="wrap stack">
      <h1>Edit set</h1>
      <SetEditor initial={set} />
    </main>
  );
}
