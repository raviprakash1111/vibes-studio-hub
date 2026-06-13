import { createFileRoute, Link } from "@tanstack/react-router";
import { StudentForm } from "@/components/StudentForm";
import { ChevronLeft } from "lucide-react";

export const Route = createFileRoute("/students/new")({
  component: NewStudent,
  validateSearch: (s: Record<string, unknown>) => ({
    name: (s.name as string) || "",
    phone: (s.phone as string) || "",
    notes: (s.notes as string) || "",
  }),
  head: () => ({ meta: [{ title: "Add Student — VIBES STUDIO" }] }),
});

function NewStudent() {
  const { name, phone, notes } = Route.useSearch();
  return (
    <div className="space-y-4 max-w-3xl">
      <Link to="/students" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="w-4 h-4" /> Back to students
      </Link>
      <h1 className="text-2xl font-bold">Add New Student</h1>
      <StudentForm initial={{ name, phone, notes }} />
    </div>
  );
}