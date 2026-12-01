"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import ClaudeAccess from "@/components/ClaudeAccess";
import { useMe } from "@/components/MeProvider";
import StudentOverview from "@/components/StudentOverview";

export default function StudentPage() {
  const { id } = useParams<{ id: string }>();
  const { me } = useMe();
  const student = me?.students?.find((s) => s.id === id);
  if (!student) return <main className="wrap">Student not found. <Link href="/">Back</Link></main>;
  return (
    <main className="wrap stack">
      <div>
        <Link href="/" className="small">← All students</Link>
        <h1>{student.name}</h1>
        <div className="muted small">{student.email}</div>
      </div>
      <StudentOverview studentId={student.id} studentName={student.name} isStudent={false} />
      <ClaudeAccess studentId={student.id} studentName={student.name} />
    </main>
  );
}
