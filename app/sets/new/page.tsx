"use client";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useMe } from "@/components/MeProvider";
import SetEditor from "@/components/SetEditor";

function Inner() {
  const student = useSearchParams().get("student") ?? undefined;
  const { me } = useMe();
  const name = me?.students?.find((s) => s.id === student)?.name;
  if (me?.user?.role === "guardian" && !name)
    return <main className="wrap">Choose a student first from the home page.</main>;
  return (
    <main className="wrap stack">
      <h1>Create a set{name ? ` for ${name}` : ""}</h1>
      <SetEditor studentId={student} />
    </main>
  );
}

export default function NewSet() {
  return (
    <Suspense fallback={<main className="wrap" />}>
      <Inner />
    </Suspense>
  );
}
